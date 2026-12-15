"""The woods between the clearings: today's shared seed, where visitors land, and how long walking takes.

Clients grow the day's woods (paths, stream, trees) from the seed, so the server never needs the map.
Clearings stay on the 3×3 grid, each jittered a little within its cell, so the shortest possible
walk between two of them has a floor; arrivals sooner than that are refused (the woods' hop limit).

The woods are an island. Visitors arrive by boat at a random bearing round it (the client finds the
beach along that bearing, frontend/src/woods/shore.js), and walking in from there takes time too.

Keep these numbers in step with the client: DEFAULTS in frontend/src/woods/map/generator.js,
RUN_SPEED in frontend/src/woods/controller.js, the glade edges in frontend/src/woods/travel.js and
the coast's reach in frontend/src/woods/shore.js. The client's tests check the floors against
generated woods.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import math
import random
import secrets
from datetime import datetime, timedelta, timezone

from app.core.config import settings
from app.redis_client.client import get_redis
from app.services.presence_service import get_occupancy
from app.services import world_service

GRID = world_service.GRID
CELL = 150.0  # world units per grid cell (mirrors cell in frontend/src/woods/map/generator.js)
CLEARING_JITTER = 14.0  # each clearing's centre moves up to this far along each axis
CLEARING_MAX_RADIUS = 14.0
DEPART_MARGIN = 1.5  # you leave a glade this far past its edge
RUN_SPEED = 10.0  # world units per second
TRAVEL_SLACK = 0.85  # forgive clocks and latency
FRESH_TRAVEL_SECONDS = 8.0  # arriving from nowhere known
# A boat lands on the beach along its bearing: never further into the map's square than the deepest
# bay reaches, nor further out than the longest point (shore.js keeps within these).
SHORE_INNER = 34.0
SHORE_OUTER = 46.0

# The woods regrow at midnight, US Central standard time.
WOODS_DAY_OFFSET = timedelta(hours=-6)
RESUME_TTL_SECONDS = 120

def _cells() -> dict[str, tuple[int, int]]:
    """Where each of today's clearings is on the grid: (column, row)."""
    return {room["id"]: (i % GRID, i // GRID) for i, room in enumerate(world_service.todays_rooms())}


def woods_day(now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    return (now + WOODS_DAY_OFFSET).date().isoformat()


def woods_seed(now: datetime | None = None) -> str:
    """Today's seed: readable date plus a keyed suffix, so future woods can't be grown in advance."""
    day = woods_day(now)
    digest = hmac.new(settings.secret_key.encode(), f"woods:{day}".encode(), hashlib.sha256).hexdigest()
    return f"{day}-{digest[:6]}"


def min_travel_seconds(from_room_id: str | None, to_room_id: str) -> float:
    """The least time anyone could take to walk from one clearing's edge to another's, running."""
    if from_room_id == to_room_id:
        return 0.0
    cells = _cells()
    a = cells.get(from_room_id) if from_room_id else None
    b = cells.get(to_room_id)
    if a is None or b is None:
        return FRESH_TRAVEL_SECONDS
    dx = max(0.0, abs(a[0] - b[0]) * CELL - 2 * CLEARING_JITTER)
    dz = max(0.0, abs(a[1] - b[1]) * CELL - 2 * CLEARING_JITTER)
    walk = max(0.0, math.hypot(dx, dz) - 2 * CLEARING_MAX_RADIUS - DEPART_MARGIN)
    return walk / RUN_SPEED * TRAVEL_SLACK


def pick_landing(taken: list[float], rng: random.Random | None = None) -> float:
    """A bearing (radians) round the island to land a boat at: random, but clear of the others."""
    rng = rng or random.SystemRandom()
    best: tuple[float, float] | None = None
    for _ in range(16):
        bearing = rng.uniform(0, 2 * math.pi)
        gap = min((abs(math.remainder(bearing - t, 2 * math.pi)) for t in taken), default=math.pi)
        if best is None or gap > best[0]:
            best = (gap, bearing)
    return best[1]


def min_travel_from_shore(bearing: float, to_room_id: str) -> float:
    """The least time to walk from a boat landed at this bearing into a clearing."""
    b = _cells().get(to_room_id)
    if b is None:
        return FRESH_TRAVEL_SECONDS
    size = GRID * CELL
    half = size / 2
    ux, uz = math.cos(bearing), math.sin(bearing)
    to_edge = half / max(abs(ux), abs(uz))
    # the boat is somewhere along this bearing, between the deepest bay and the furthest point
    t0 = max(0.0, to_edge - SHORE_INNER)
    t1 = to_edge + SHORE_OUTER * math.sqrt(2)
    bx = (b[0] + 0.5) * CELL
    bz = (b[1] + 0.5) * CELL
    nearest = math.inf
    t = t0
    while t <= t1:
        px = half + ux * t
        pz = half + uz * t
        dx = max(0.0, abs(px - bx) - CLEARING_JITTER)
        dz = max(0.0, abs(pz - bz) - CLEARING_JITTER)
        nearest = min(nearest, math.hypot(dx, dz))
        t += 1.0
    walk = max(0.0, nearest - CLEARING_MAX_RADIUS)
    return walk / RUN_SPEED * TRAVEL_SLACK


# A clearing grows anywhere within CLEARING_JITTER of its cell's centre, out to CLEARING_MAX_RADIUS.
GLADE_REACH = CLEARING_JITTER * math.sqrt(2) + CLEARING_MAX_RADIUS + DEPART_MARGIN


def distance_from_trip_start(trip_from: str | None, landing: float | None, x: float, z: float) -> float | None:
    """How far (x, z) lies from anywhere a walk could have begun: the glade it left (wherever in its
    cell the clearing grew today), or the beach along its boat's bearing. None if that isn't known."""
    if trip_from:
        cell = _cells().get(trip_from)
        if cell is None:
            return None
        cx, cz = (cell[0] + 0.5) * CELL, (cell[1] + 0.5) * CELL
        return max(0.0, math.hypot(x - cx, z - cz) - GLADE_REACH)
    if landing is not None:
        half = GRID * CELL / 2
        ux, uz = math.cos(landing), math.sin(landing)
        to_edge = half / max(abs(ux), abs(uz))
        t0 = max(0.0, to_edge - SHORE_INNER)
        t1 = to_edge + SHORE_OUTER * math.sqrt(2)
        t = min(t1, max(t0, (x - half) * ux + (z - half) * uz))
        return math.hypot(x - (half + ux * t), z - (half + uz * t))
    return None


async def occupancy() -> dict[str, int]:
    """How many shades are in each clearing (counts only: no names, no ids)."""
    return {room["id"]: await get_occupancy(room["id"]) for room in world_service.todays_rooms()}


# ---- picking up where you were after a dropped connection ----
# A random token per connection, handed to that client only. When the socket closes, where the shade
# was (one clearing, or the clearing it left and when) is kept for RESUME_TTL_SECONDS under the token,
# so a reconnect continues the walk instead of starting over. Nothing else is kept, and it expires.


def new_resume_token() -> str:
    return secrets.token_urlsafe(18)


def _resume_key(token: str) -> str:
    return f"resume:{token}"


async def save_resume(
    token: str,
    account_id: str,
    room_id: str | None,
    trip_from: str | None,
    trip_at: datetime | None,
    landing: float | None = None,
    lantern: bool = True,
) -> None:
    redis = await get_redis()
    record = {
        "account_id": str(account_id),
        "room_id": room_id,
        "trip_from": trip_from,
        "trip_at": trip_at.isoformat() if trip_at else None,
        "landing": landing,
        "lantern": lantern,
    }
    await redis.set(_resume_key(token), json.dumps(record), ex=RESUME_TTL_SECONDS)


async def take_resume(token: str, account_id: str) -> dict | None:
    """Use up a resume token. Returns {room_id, trip_from, trip_at, landing, lantern} if it's this account's, else None."""
    redis = await get_redis()
    async with redis.pipeline(transaction=True) as pipe:
        pipe.get(_resume_key(token))
        pipe.delete(_resume_key(token))
        raw, _ = await pipe.execute()
    if not raw:
        return None
    try:
        record = json.loads(raw)
    except ValueError:
        return None
    if record.get("account_id") != str(account_id):
        return None
    at = record.get("trip_at")
    return {
        "room_id": record.get("room_id"),
        "trip_from": record.get("trip_from"),
        "trip_at": datetime.fromisoformat(at) if at else None,
        "landing": record.get("landing"),
        "lantern": record.get("lantern", True) is not False,
    }
