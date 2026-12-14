"""Slows down guessing: passwords by email, and passwords or invite codes by visitor address.

Every try counts as it starts (so a burst sent all at once counts in full), and a successful one is
taken back. Counts live in Redis for a few minutes, under one-way keys: no email or address is kept.
"""
import hashlib

from app.redis_client.client import get_redis

WINDOW_SECONDS = 15 * 60
PER_EMAIL = 10
PER_ADDRESS = 40


class TooManyAttempts(Exception):
    def __init__(self, retry_after: int):
        super().__init__("too many attempts")
        self.retry_after = retry_after


def _key(kind: str, value: str) -> str:
    return f"attempts:{kind}:{hashlib.sha256(value.encode()).hexdigest()[:32]}"


async def begin(email: str, address: str) -> None:
    """Count a try. Raises TooManyAttempts once there have been too many lately."""
    redis = await get_redis()
    keys = [(_key("email", email), PER_EMAIL), (_key("address", address), PER_ADDRESS)]
    async with redis.pipeline(transaction=True) as pipe:
        for key, _ in keys:
            pipe.incr(key)
            pipe.expire(key, WINDOW_SECONDS, nx=True)  # the window starts at the first try
        counts = (await pipe.execute())[::2]
    for (key, most), count in zip(keys, counts):
        if count > most:
            raise TooManyAttempts(max(1, await redis.ttl(key)))


async def succeeded(email: str, address: str) -> None:
    """That try was good: forget the misses on this email, and don't hold it against the address."""
    redis = await get_redis()
    async with redis.pipeline(transaction=True) as pipe:
        pipe.delete(_key("email", email))
        pipe.decr(_key("address", address))
        await pipe.execute()
