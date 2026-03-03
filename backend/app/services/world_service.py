"""World service: in-memory map graph, spawn, move validation."""
from typing import Any

# In-memory graph: 3×3 clearings, 2–4 exits each. No DB for map in MVP.
# Grid: clearing_1 clearing_2 clearing_3
#       clearing_4 clearing_5 clearing_6
#       clearing_7 clearing_8 clearing_9
# Structure: list of rooms, each with id, name, exits [(direction_or_label, to_room_id), ...], capacity
ROOMS: list[dict[str, Any]] = [
    {"id": "clearing_1", "name": "Mossy Clearing", "exits": [("east", "clearing_2"), ("south", "clearing_4")], "capacity": 20},
    {"id": "clearing_2", "name": "Fern Hollow", "exits": [("west", "clearing_1"), ("east", "clearing_3"), ("south", "clearing_5")], "capacity": 20},
    {"id": "clearing_3", "name": "Twilight Grove", "exits": [("west", "clearing_2"), ("south", "clearing_6")], "capacity": 20},
    {"id": "clearing_4", "name": "Stone Circle", "exits": [("north", "clearing_1"), ("east", "clearing_5"), ("south", "clearing_7")], "capacity": 20},
    {"id": "clearing_5", "name": "Deep Shade", "exits": [("north", "clearing_2"), ("west", "clearing_4"), ("east", "clearing_6"), ("south", "clearing_8")], "capacity": 20},
    {"id": "clearing_6", "name": "Bramble Edge", "exits": [("north", "clearing_3"), ("west", "clearing_5"), ("south", "clearing_9")], "capacity": 20},
    {"id": "clearing_7", "name": "Elder Boughhall", "exits": [("north", "clearing_4"), ("east", "clearing_8")], "capacity": 20},
    {"id": "clearing_8", "name": "Veilwood", "exits": [("north", "clearing_5"), ("west", "clearing_7"), ("east", "clearing_9")], "capacity": 20},
    {"id": "clearing_9", "name": "Dimwater Reach", "exits": [("north", "clearing_6"), ("west", "clearing_8")], "capacity": 20},
]
ROOM_BY_ID = {r["id"]: r for r in ROOMS}
INITIAL_ROOM_ID = "clearing_1"


def get_room(room_id: str) -> dict | None:
    """Return room by id or None."""
    return ROOM_BY_ID.get(room_id)


def get_initial_room() -> dict:
    """Return the spawn room (same for everyone in MVP)."""
    return ROOM_BY_ID[INITIAL_ROOM_ID]


def get_exits(room_id: str) -> list[tuple[str, str]]:
    """Return list of (direction_or_label, to_room_id) for room."""
    room = get_room(room_id)
    if room is None:
        return []
    return list(room.get("exits", []))


def validate_move(from_room_id: str, to_room_id: str) -> tuple[bool, str | None]:
    """
    Check if move from -> to is valid (adjacent). Capacity can be enforced later via Redis.
    Returns (ok, error_message). error_message is None if ok.
    """
    room = get_room(from_room_id)
    if room is None:
        return False, "Unknown room"
    exits = get_exits(from_room_id)
    allowed_ids = [e[1] for e in exits]
    if to_room_id not in allowed_ids:
        return False, "Not adjacent"
    if get_room(to_room_id) is None:
        return False, "Destination unknown"
    # TODO: capacity check from Redis occupancy
    # TODO: anti-targeting, fog clearings
    return True, None
