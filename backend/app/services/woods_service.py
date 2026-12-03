"""The woods between the clearings: today's shared seed, and how long walking between clearings takes.

Clients grow the day's woods (paths, stream, trees) from the seed, so the server never needs the map.
Clearings stay on the 3×3 grid, each jittered a little within its cell, so the shortest possible
walk between two of them has a floor; arrivals sooner than that are refused (the woods' hop limit).

Keep these numbers in step with the client: DEFAULTS in frontend/src/woods/map/generator.js,
RUN_SPEED in frontend/src/woods/controller.js and the glade edges in frontend/src/woods/travel.js.
frontend/src/woods/travel.test.js checks the floor against generated woods.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import math
import secrets
from datetime import datetime, timedelta, timezone

from app.core.config import settings
from app.redis_client.client import get_redis
from app.services.presence_service import get_occupancy
from app.services.world_service import ROOMS

GRID = 3
CELL = 110.0  # world units per grid cell
CLEARING_JITTER = 14.0  # each clearing's centre moves up to this far along each axis
CLEARING_MAX_RADIUS = 14.0
DEPART_MARGIN = 1.5  # you leave a glade this far past its edge
RUN_SPEED = 10.0  # world units per second
TRAVEL_SLACK = 0.85  # forgive clocks and latency
FRESH_TRAVEL_SECONDS = 8.0  # arriving from nowhere known (e.g. you started on the paths)

# The woods regrow at midnight, US Central standard time.
WOODS_DAY_OFFSET = timedelta(hours=-6)
RESUME_TTL_SECONDS = 120

_CELLS = {room["id"]: (i % GRID, i // GRID) for i, room in enumerate(ROOMS)}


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
    a = _CELLS.get(from_room_id) if from_room_id else None
    b = _CELLS.get(to_room_id)
    if a is None or b is None:
        return FRESH_TRAVEL_SECONDS
    dx = max(0.0, abs(a[0] - b[0]) * CELL - 2 * CLEARING_JITTER)
    dz = max(0.0, abs(a[1] - b[1]) * CELL - 2 * CLEARING_JITTER)
    walk = max(0.0, math.hypot(dx, dz) - 2 * CLEARING_MAX_RADIUS - DEPART_MARGIN)
    return walk / RUN_SPEED * TRAVEL_SLACK


async def occupancy() -> dict[str, int]:
    """How many shades are in each clearing (counts only: no names, no ids)."""
    return {room["id"]: await get_occupancy(room["id"]) for room in ROOMS}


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
) -> None:
    redis = await get_redis()
    record = {
        "account_id": str(account_id),
        "room_id": room_id,
        "trip_from": trip_from,
        "trip_at": trip_at.isoformat() if trip_at else None,
    }
    await redis.set(_resume_key(token), json.dumps(record), ex=RESUME_TTL_SECONDS)


async def take_resume(token: str, account_id: str) -> dict | None:
    """Use up a resume token. Returns {room_id, trip_from, trip_at} if it's this account's, else None."""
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
    }
