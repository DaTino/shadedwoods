"""What a night's play leaves behind in today's woods, anonymously, until the woods regrow.

Tallies are counts per game per place (gold leaves caught under the elder, fireflies jarred at the
pool, acorns in the well's bucket) that light things for everyone. Traces are small records: lines drawn in the sky (kept only
as how often each line was traced), ghost leaves on the stream (shown only once they're an hour
old, so they never give away who's about), cairns left standing (one per shade per place: your
tallest), and lanterns set on the lake. Nothing carries a name; a cairn's owner is kept only as a
one-way key, so a shade can replace their own. Milkweed shoots where seeds came down, acorns other
shades forgot, and ribbons tied on the wishing tree are kept as plain records.
"""
from __future__ import annotations

import hashlib
import json
import math
import time

from app.redis_client.client import get_redis
from app.services import woods_service
from app.services.games_service import valid_place

TTL_SECONDS = 36 * 3600
TALLY_GAMES = {"goldenfall": 400, "fireflyjar": 200, "wishingwell": 400}  # game -> most one round can add
TRACE_GAMES = {"stars", "leafboats", "cairn", "rowing", "milkweed", "cache", "ribbons"}
GHOST_AGE_SECONDS = 3600
MAX_TRACE_BYTES = 8_000
KEEP = {"leafboats": 20, "cairn": 12, "rowing": 60, "milkweed": 40, "cache": 12, "ribbons": 40}
GAP_SECONDS = 2


class TraceRejected(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def _day() -> str:
    return woods_service.woods_day()


def _num(v, lo: float, hi: float) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and lo <= v <= hi


def _int(v, lo: int, hi: int) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def _valid(game: str, data) -> bool:
    if not isinstance(data, dict):
        return False
    if game == "stars":
        lines = data.get("lines")
        return (
            isinstance(lines, list)
            and 0 < len(lines) <= 40
            and all(isinstance(l, list) and len(l) == 2 and all(_int(v, 0, 9999) for v in l) and l[0] != l[1] for l in lines)
        )
    if game == "leafboats":
        path = data.get("path")
        return (
            isinstance(path, list)
            and 2 <= len(path) <= 400
            and all(isinstance(p, list) and len(p) == 3 and all(_num(v, -10_000, 10_000) for v in p) for p in path)
            and _num(data.get("time"), 0, 900)
            and data.get("leaf") in ("oak", "maple")
        )
    if game == "cairn":
        stones = data.get("stones")
        return (
            isinstance(stones, list)
            and 1 <= len(stones) <= 40
            and all(
                isinstance(st, list) and len(st) == 4 and _num(st[0], 1, 60) and _num(st[1], 1, 30) and _num(st[2], -60, 60) and _int(st[3], 0, 10**9)
                for st in stones
            )
        )
    if game == "rowing":
        return _num(data.get("bearing"), -10, 10) and _num(data.get("out"), 0, 1)
    if game == "milkweed":
        # where a seed came down: how far from the pod
        return set(data) == {"d"} and _int(data.get("d"), 0, 3000)
    if game == "cache":
        # acorns dropped on the hollow oak's branches: where, and on which day's tree ([x, y, tree];
        # older ones, forgotten in the ground round it, are just [x, y])
        spots = data.get("spots")
        return (
            set(data) == {"spots"}
            and isinstance(spots, list)
            and 1 <= len(spots) <= 8
            and all(
                isinstance(p, list)
                and len(p) in (2, 3)
                and _num(p[0], 0, 160)
                and _num(p[1], 0, 120)
                and (len(p) == 2 or _int(p[2], 1, 9999))
                for p in spots
            )
        )
    if game == "ribbons":
        # a ribbon tied on the wishing tree: which branch, how far along it, what colour
        return set(data) == {"b", "u", "c"} and _int(data.get("b"), 0, 7) and _num(data.get("u"), 0, 1) and _int(data.get("c"), 0, 7)
    return False


async def _slow_down(account_id: str, what: str) -> None:
    redis = await get_redis()
    if not await redis.set(f"{what}_gap:{account_id}", 1, ex=GAP_SECONDS, nx=True):
        raise TraceRejected("too_fast", "Slow down a little.")


# ---------------------------------------------------------------- tallies


async def get_tally(game: str, place: str) -> int:
    if game not in TALLY_GAMES:
        raise TraceRejected("unknown_game", "There's no such game here.")
    if not valid_place(place):
        raise TraceRejected("unknown_place", "There's no such place.")
    redis = await get_redis()
    value = await redis.hget(f"tallies:{_day()}", f"{game}:{place}")
    return int(value) if value is not None else 0


async def add_tally(account_id: str, game: str, place: str, amount: int) -> int:
    if game not in TALLY_GAMES:
        raise TraceRejected("unknown_game", "There's no such game here.")
    if not valid_place(place):
        raise TraceRejected("unknown_place", "There's no such place.")
    if amount < 1 or amount > TALLY_GAMES[game]:
        raise TraceRejected("unbelievable", "The woods don't believe that.")
    await _slow_down(account_id, "tally")
    redis = await get_redis()
    key = f"tallies:{_day()}"
    count = await redis.hincrby(key, f"{game}:{place}", amount)
    await redis.expire(key, TTL_SECONDS)
    return int(count)


# ---------------------------------------------------------------- traces


def _owner(account_id: str, day: str) -> str:
    return hashlib.sha256(f"{account_id}:{day}:cairn".encode()).hexdigest()[:20]


async def leave(account_id: str, game: str, place: str, data) -> None:
    if game not in TRACE_GAMES:
        raise TraceRejected("unknown_game", "There's no such game here.")
    if not valid_place(place):
        raise TraceRejected("unknown_place", "There's no such place.")
    if len(json.dumps(data)) > MAX_TRACE_BYTES or not _valid(game, data):
        raise TraceRejected("unbelievable", "The woods don't believe that.")
    await _slow_down(account_id, "trace")
    redis = await get_redis()
    day = _day()
    key = f"trace:{game}:{day}:{place}"
    if game == "stars":
        # only how often each line was traced: the brighter, the more often
        async with redis.pipeline(transaction=True) as pipe:
            for a, b in {tuple(sorted(line)) for line in data["lines"]}:
                pipe.hincrby(key, f"{a}-{b}", 1)
            pipe.expire(key, TTL_SECONDS)
            await pipe.execute()
        return
    if game == "cairn":
        # your tallest cairn of the day stands; a shorter one doesn't replace it
        owner = _owner(account_id, day)
        current = await redis.hget(key, owner)
        if current is not None and len(json.loads(current)["stones"]) >= len(data["stones"]):
            return
        await redis.hset(key, owner, json.dumps({"stones": data["stones"], "at": time.time()}))
        if await redis.hlen(key) > KEEP["cairn"]:
            # the woods keep only so many: the oldest falls
            items = await redis.hgetall(key)
            oldest = min(items, key=lambda k: json.loads(items[k]).get("at", 0))
            await redis.hdel(key, oldest)
        await redis.expire(key, TTL_SECONDS)
        return
    record = {**data, "at": time.time()}
    async with redis.pipeline(transaction=True) as pipe:
        pipe.rpush(key, json.dumps(record))
        pipe.ltrim(key, -KEEP[game], -1)
        pipe.expire(key, TTL_SECONDS)
        await pipe.execute()


def _decode(value) -> str:
    return value.decode() if isinstance(value, bytes) else value


async def traces(account_id: str, game: str, place: str) -> list[dict]:
    """Tonight's traces at a place: [{data, mine}]. No names, no times (beyond what each needs)."""
    if game not in TRACE_GAMES:
        raise TraceRejected("unknown_game", "There's no such game here.")
    if not valid_place(place):
        raise TraceRejected("unknown_place", "There's no such place.")
    redis = await get_redis()
    day = _day()
    key = f"trace:{game}:{day}:{place}"
    if game == "stars":
        counts = await redis.hgetall(key)
        out = []
        for field, n in counts.items():
            a, b = (int(v) for v in _decode(field).split("-"))
            out.append({"data": {"line": [a, b], "count": int(n)}, "mine": False})
        return out
    if game == "cairn":
        mine = _owner(account_id, day)
        items = await redis.hgetall(key)
        return [{"data": {"stones": json.loads(v)["stones"]}, "mine": _decode(k) == mine} for k, v in items.items()]
    now = time.time()
    out = []
    for raw in await redis.lrange(key, 0, -1):
        record = json.loads(raw)
        at = record.pop("at", 0)
        if game == "leafboats" and now - at < GHOST_AGE_SECONDS:
            continue  # ghost leaves wait an hour, so they never give away who's about
        out.append({"data": record, "mine": False})
    return out
