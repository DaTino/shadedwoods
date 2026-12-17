"""The woods' small games: tonight's best at each place, kept anonymously until the woods regrow.

A best is just a number per game per place for today's woods: no name, no account, no time. It's
gone when the woods regrow. Scores come from clients, so each game has a ceiling on what's believable.
"""
from __future__ import annotations

import re

from redis.exceptions import WatchError

from app.redis_client.client import get_redis
from app.services import woods_service

# Games whose scores clients may report (Runebreak's, Toadstool Hop's and Foxfire's are kept by the
# server, which runs their rounds).
# (Mirrored as `cap` in the frontend's games/registry.js.)
CLIENT_SCORED = {
    "stars": 20_000,
    "skipping": 200,
    "leafboats": 5_000,
    "wisps": 50_000,
    "moth": 20_000,
    "bramble": 30_000,
    "goldenfall": 3_000,
    "darkness": 3_000,
    "rowing": 10_000,
    "cairn": 5_000,
    "twolights": 20_000,
    "woodpile": 100_000,
    "statues": 2_000,
    "fireflyjar": 2_000,
    "embervine": 2_000,
    "fishing": 600,  # the biggest fish, in tenths of an inch
    "fiddleheads": 30_000,
    "lamplighter": 30_000,
    "lastplanks": 20_000,
    "topofstone": 10_000,
    "windsand": 10_000,
    "wayout": 2_400,
    "upstream": 20_000,
    "northlight": 20_000,
    "letgo": 20_000,
    "whispers": 200,
    "echo": 10_000,
    "howl": 500,
    "rubbing": 10_000,
    "cache": 10_000,
    "candle": 50_000,
    "underlog": 10_000,
    "wishingwell": 10_000,
    "gate": 10_000,
    "paths": 10_000,
    "stillness": 3_000,
    "bellrope": 10_000,
    "ribbons": 600,
    "owlglide": 5_000,
    "scarecrow": 10_000,
    "birches": 200,
    "ringnight": 500,
    "steppingstones": 2_000,
}
SERVER_SCORED = {"runebreak", "toadstool", "foxfire"}  # played together; the server runs the rounds and keeps the scores
ALL_GAMES = set(CLIENT_SCORED) | SERVER_SCORED
PLACE_RE = re.compile(r"^[a-z0-9_:-]{1,40}$")
BEST_TTL_SECONDS = 36 * 3600  # outlives the day; the key changes when the woods regrow anyway
SUBMIT_GAP_SECONDS = 1


class ScoreRejected(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def _key() -> str:
    return f"bests:{woods_service.woods_day()}"


def valid_place(place: str) -> bool:
    return bool(PLACE_RE.match(place or ""))


async def get_best(game: str, place: str) -> int | None:
    redis = await get_redis()
    value = await redis.hget(_key(), f"{game}:{place}")
    return int(value) if value is not None else None


async def record(game: str, place: str, score: int) -> int:
    """Keep score if it beats tonight's best here. Returns tonight's best (after this score)."""
    redis = await get_redis()
    key = _key()
    field = f"{game}:{place}"
    # compare-and-set in a transaction, so two players finishing at once can't lose the higher score
    async with redis.pipeline(transaction=True) as pipe:
        while True:
            try:
                await pipe.watch(key)
                current = await pipe.hget(key, field)
                best = max(int(current) if current is not None else 0, score)
                pipe.multi()
                pipe.hset(key, field, best)
                pipe.expire(key, BEST_TTL_SECONDS)
                await pipe.execute()
                return best
            except WatchError:  # someone else wrote first; read again and retry
                continue


async def submit(account_id: str, game: str, place: str, score: int) -> int:
    """A client finished a round. Rejects unknown games, places, unbelievable scores and floods."""
    if game not in CLIENT_SCORED:
        raise ScoreRejected("unknown_game", "There's no such game here.")
    if not valid_place(place):
        raise ScoreRejected("unknown_place", "There's no such place.")
    if score < 0 or score > CLIENT_SCORED[game]:
        raise ScoreRejected("unbelievable", "The woods don't believe that score.")
    redis = await get_redis()
    if not await redis.set(f"score_gap:{account_id}", 1, ex=SUBMIT_GAP_SECONDS, nx=True):
        raise ScoreRejected("too_fast", "Slow down a little.")
    return await record(game, place, score)
