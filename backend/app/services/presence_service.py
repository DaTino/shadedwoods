"""Ephemeral presence in Redis: which shades are in which clearing.

Keys:
  room:{room_id}:shades  ZSET  member=shade_id, score=arrival sequence, so order is stable
  shade:{shade_id}       HASH  name, room_id; expires unless refreshed via touch()
  presence:seq           INT   monotonic arrival counter (clock-independent)

The WS gateway touches each connected shade periodically. If the server dies without
cleaning up, the shade hash expires and the shade is pruned from its room on next read.
"""
from __future__ import annotations

from app.redis_client.client import get_redis

PRESENCE_TTL_SECONDS = 90
_SEQ_KEY = "presence:seq"


def _room_key(room_id: str) -> str:
    return f"room:{room_id}:shades"


def _shade_key(shade_id: str) -> str:
    return f"shade:{shade_id}"


async def enter_room(shade_id: str, name: str, room_id: str) -> None:
    """Place shade in room (creating or refreshing its presence record)."""
    redis = await get_redis()
    seq = await redis.incr(_SEQ_KEY)
    async with redis.pipeline(transaction=True) as pipe:
        pipe.zadd(_room_key(room_id), {shade_id: seq})
        pipe.hset(_shade_key(shade_id), mapping={"name": name, "room_id": room_id})
        pipe.expire(_shade_key(shade_id), PRESENCE_TTL_SECONDS)
        await pipe.execute()


async def leave_room(shade_id: str, room_id: str) -> None:
    """Remove shade from a room's member set (shade record is kept)."""
    redis = await get_redis()
    await redis.zrem(_room_key(room_id), shade_id)


async def forget(shade_id: str, room_id: str | None) -> None:
    """Remove all presence state for a shade (on disconnect)."""
    redis = await get_redis()
    async with redis.pipeline(transaction=True) as pipe:
        if room_id:
            pipe.zrem(_room_key(room_id), shade_id)
        pipe.delete(_shade_key(shade_id))
        await pipe.execute()


async def touch(shade_id: str) -> None:
    """Refresh the shade's presence TTL."""
    redis = await get_redis()
    await redis.expire(_shade_key(shade_id), PRESENCE_TTL_SECONDS)


async def get_presence(room_id: str) -> list[dict[str, str]]:
    """Return [{shade_id, name}] in the order shades entered; prunes expired shades."""
    redis = await get_redis()
    shade_ids: list[str] = await redis.zrange(_room_key(room_id), 0, -1)
    if not shade_ids:
        return []
    async with redis.pipeline(transaction=False) as pipe:
        for sid in shade_ids:
            pipe.hmget(_shade_key(sid), "name", "room_id")
        rows = await pipe.execute()

    presence: list[dict[str, str]] = []
    stale: list[str] = []
    for sid, (name, current_room) in zip(shade_ids, rows):
        if name is None or current_room != room_id:
            stale.append(sid)
            continue
        presence.append({"shade_id": sid, "name": name})
    if stale:
        await redis.zrem(_room_key(room_id), *stale)
    return presence


async def reset_all() -> None:
    """Drop all presence state. Called on startup: the connection registry is in-process,
    so no shade survives a restart. TODO: scope per instance once the registry is Redis-backed."""
    redis = await get_redis()
    for pattern in ("room:*:shades", "shade:*"):
        keys = [key async for key in redis.scan_iter(match=pattern, count=500)]
        if keys:
            await redis.delete(*keys)


async def get_occupancy(room_id: str) -> int:
    """Number of live shades in room."""
    return len(await get_presence(room_id))
