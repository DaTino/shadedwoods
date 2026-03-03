"""Chat service: normalize message, apply moderation, and manage room buffer."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from app.redis_client.client import get_redis
from app.services.moderation_service import allow_message

MAX_MESSAGE_LENGTH = 2000
MAX_RECENT_MESSAGES = 50
RECENT_MESSAGE_TTL_SECONDS = 200  # safety net; UI + logic use 3min window


async def send_message(shade_id: str, room_id: str, body: str) -> tuple[bool, str | None, str | None, str | None]:
    """
    Normalize body, check allow_message, store in short room buffer, and return text + timestamp.

    Returns (success, error_message, text, ts_iso). error_message is None on success.
    """
    text = (body or "").strip()[:MAX_MESSAGE_LENGTH]
    if not text:
        return False, "Empty message", None, None
    allowed, err = allow_message(shade_id, text)
    if not allowed:
        return False, err or "Not allowed", None, None

    ts = datetime.now(timezone.utc).isoformat()
    payload = json.dumps({"shade_id": shade_id, "text": text, "ts": ts})

    redis = await get_redis()
    key = f"room:{room_id}:recent_messages"
    # push newest to head; keep only the most recent N entries
    await redis.lpush(key, payload)
    await redis.ltrim(key, 0, MAX_RECENT_MESSAGES - 1)
    # refresh TTL as a safety net
    await redis.expire(key, RECENT_MESSAGE_TTL_SECONDS)

    return True, None, text, ts


async def get_recent_messages(room_id: str, max_age_seconds: int = 180) -> list[dict[str, Any]]:
    """Return recent messages for room within max_age_seconds, oldest first."""
    redis = await get_redis()
    key = f"room:{room_id}:recent_messages"
    raw_items = await redis.lrange(key, 0, -1)  # newest first
    now = datetime.now(timezone.utc)

    messages: list[dict[str, Any]] = []
    for row in reversed(raw_items):  # oldest first for display
        try:
            data = json.loads(row)
        except (TypeError, ValueError):
            continue

        ts_str = data.get("ts")
        if not ts_str:
            continue
        try:
            ts = datetime.fromisoformat(ts_str)
        except Exception:
            continue

        age = (now - ts).total_seconds()
        if age <= max_age_seconds:
            messages.append(
                {
                    "shade_id": data.get("shade_id", ""),
                    "text": data.get("text", ""),
                    "ts": ts_str,
                }
            )

    return messages
