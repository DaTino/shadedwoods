"""World service: in-memory map graph, spawn, move validation."""
from __future__ import annotations

from typing import Any

from app.services.presence_service import get_occupancy

# The pool: every clearing the woods can grow. Each day's woods take nine of them, picked from the
# day's seed, and lay them on a 3×3 grid in row-major order (north-west first). Exits join grid
# neighbours. Mirrors CLEARING_POOL and clearingsFor() in frontend/src/woods/map/rooms.js.
POOL: list[dict[str, str]] = [
    {"id": "clearing_1", "name": "Mossy Clearing"},
    {"id": "clearing_2", "name": "Fern Hollow"},
    {"id": "clearing_3", "name": "Twilight Grove"},
    {"id": "clearing_4", "name": "Stone Circle"},
    {"id": "clearing_5", "name": "Deep Shade"},
    {"id": "clearing_6", "name": "Bramble Edge"},
    {"id": "clearing_7", "name": "Elder Boughhall"},
    {"id": "clearing_8", "name": "Veilwood"},
    {"id": "clearing_9", "name": "Dimwater Reach"},
    {"id": "clearing_10", "name": "Tamarack Fen"},
    {"id": "clearing_11", "name": "The Drowned Wood"},
    {"id": "clearing_12", "name": "The Carried Stone"},
    {"id": "clearing_13", "name": "Ghost Forest"},
    {"id": "clearing_14", "name": "Cedar Tangle"},
    {"id": "clearing_15", "name": "Hemlock Falls"},
    {"id": "clearing_16", "name": "Northlight Heath"},
    {"id": "clearing_17", "name": "Seedsilk Meadow"},
    {"id": "clearing_18", "name": "Whispering Beeches"},
    {"id": "clearing_19", "name": "Coldbreath Sink"},
    {"id": "clearing_20", "name": "The Old Burn"},
    {"id": "clearing_21", "name": "Foxfire Clearing"},
    {"id": "clearing_22", "name": "Howling Ridge"},
]
POOL_BY_ID = {r["id"]: r for r in POOL}
GRID = 3
CAPACITY = 20
CLASSIC_NINE = [r["id"] for r in POOL[: GRID * GRID]]  # the woods as they were before the pool

_M = 0xFFFFFFFF


def _imul(a: int, b: int) -> int:
    return (a * b) & _M


def _xmur3(text: str) -> int:
    """The client's string hash (map/rng.js), bit for bit."""
    h = (1779033703 ^ len(text)) & _M
    for ch in text:
        h = _imul(h ^ ord(ch), 3432918353)
        h = ((h << 13) & _M) | (h >> 19)
    h = _imul(h ^ (h >> 16), 2246822507)
    h = _imul(h ^ (h >> 13), 3266489909)
    return (h ^ (h >> 16)) & _M


def _mulberry32(seed: int):
    """The client's seeded generator (map/rng.js), bit for bit."""
    state = seed & _M

    def next_float() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & _M
        t = _imul(state ^ (state >> 15), 1 | state)
        t = ((t + _imul(t ^ (t >> 7), 61 | t)) & _M) ^ t
        return ((t ^ (t >> 14)) & _M) / 4294967296

    return next_float


def pick_clearings(seed: str) -> list[str]:
    """The day's nine clearing ids, in grid order: the same pick the client makes from the seed."""
    rand = _mulberry32(_xmur3(f"{seed}/clearings"))
    ids = [r["id"] for r in POOL]
    for i in range(len(ids) - 1, 0, -1):
        j = int(rand() * (i + 1))
        ids[i], ids[j] = ids[j], ids[i]
    return ids[: GRID * GRID]


def rooms_for(ids: list[str]) -> list[dict[str, Any]]:
    """Rooms laid out on the grid in the order given, each with exits to its grid neighbours."""
    rooms = []
    for i, room_id in enumerate(ids):
        col, row = i % GRID, i // GRID
        exits = []
        for direction, dc, dr in (("north", 0, -1), ("west", -1, 0), ("east", 1, 0), ("south", 0, 1)):
            c, r = col + dc, row + dr
            if 0 <= c < GRID and 0 <= r < GRID:
                exits.append((direction, ids[r * GRID + c]))
        rooms.append({**POOL_BY_ID[room_id], "exits": exits, "capacity": CAPACITY})
    return rooms


_pinned: list[str] | None = None
_cache: dict[str, list[dict[str, Any]]] = {}


def pin_clearings(ids: list[str] | None) -> None:
    """Always grow these clearings, whatever the day (tests; None goes back to the day's pick)."""
    global _pinned
    _pinned = list(ids) if ids else None
    _cache.clear()


def todays_rooms() -> list[dict[str, Any]]:
    """Today's nine clearings, in grid order."""
    from app.services import woods_service  # (woods_service imports this module)

    seed = woods_service.woods_seed()
    key = "pinned" if _pinned else seed
    if key not in _cache:
        _cache.clear()
        _cache[key] = rooms_for(_pinned or pick_clearings(seed))
    return _cache[key]


def get_room(room_id: str) -> dict | None:
    """A clearing by id: today's (with its exits), or any other in the pool (no exits today). A page
    left open past midnight still knows yesterday's woods, so their clearings stay known."""
    for room in todays_rooms():
        if room["id"] == room_id:
            return room
    room = POOL_BY_ID.get(room_id)
    return {**room, "exits": [], "capacity": CAPACITY} if room else None


def get_initial_room() -> dict:
    """Return the default spawn room: the first of today's clearings."""
    return todays_rooms()[0]


def get_exits(room_id: str) -> list[tuple[str, str]]:
    """Return list of (direction_or_label, to_room_id) for room."""
    room = get_room(room_id)
    if room is None:
        return []
    return list(room.get("exits", []))


async def spawn() -> dict | None:
    """Pick a room for a newly joined shade: the initial room, else the emptiest room with space.

    Returns None if every clearing is full.
    """
    initial = get_initial_room()
    if await get_occupancy(initial["id"]) < initial.get("capacity", 0):
        return initial
    best: tuple[int, dict] | None = None
    for room in todays_rooms():
        occupancy = await get_occupancy(room["id"])
        if occupancy < room.get("capacity", 0) and (best is None or occupancy < best[0]):
            best = (occupancy, room)
    # TODO: spawn balancing by trust tier, fog clearings
    return best[1] if best else None


async def validate_move(from_room_id: str, to_room_id: str) -> tuple[bool, str | None]:
    """
    Check if move from -> to is valid (adjacent and destination under capacity).
    Returns (ok, error_message). error_message is None if ok.
    """
    room = get_room(from_room_id)
    if room is None:
        return False, "Unknown room"
    exits = get_exits(from_room_id)
    allowed_ids = [e[1] for e in exits]
    if to_room_id not in allowed_ids:
        return False, "There's no path that way."
    dest_room = get_room(to_room_id)
    if dest_room is None:
        return False, "Destination unknown"
    capacity = dest_room.get("capacity", 0)
    occupancy = await get_occupancy(to_room_id)
    if occupancy >= capacity:
        return False, "That clearing is full."
    # TODO: anti-targeting, fog clearings
    return True, None
