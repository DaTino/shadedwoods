"""Chat service: normalize message, apply moderation, and manage room buffer."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.redis_client.client import get_redis
from app.services.moderation_service import allow_message

MAX_MESSAGE_LENGTH = 2000
MAX_RECENT_MESSAGES = 50
RECENT_MESSAGE_MAX_AGE_SECONDS = 180  # messages fade out client-side over this window
RECENT_MESSAGE_TTL_SECONDS = 200  # safety net for the Redis buffer


def _recent_key(room_id: str) -> str:
    return f"room:{room_id}:recent_messages"


async def send_message(
    shade_id: str, name: str, room_id: str, body: str
) -> tuple[dict[str, Any] | None, str | None]:
    """
    Normalize body, check allow_message, and store in the short room buffer.

    Returns (message, error_message). message is None if rejected.
    """
    text = (body or "").strip()[:MAX_MESSAGE_LENGTH]
    if not text:
        return None, "Empty message"
    allowed, err = allow_message(shade_id, text)
    if not allowed:
        return None, err or "Not allowed"

    message = {
        "id": uuid.uuid4().hex[:12],
        "shade_id": shade_id,
        "name": name,
        "text": text,
        "ts": datetime.now(timezone.utc).isoformat(),
    }

    redis = await get_redis()
    key = _recent_key(room_id)
    async with redis.pipeline(transaction=True) as pipe:
        # push newest to head; keep only the most recent N entries
        pipe.lpush(key, json.dumps(message))
        pipe.ltrim(key, 0, MAX_RECENT_MESSAGES - 1)
        pipe.expire(key, RECENT_MESSAGE_TTL_SECONDS)
        await pipe.execute()

    return message, None


async def get_recent_messages(
    room_id: str, max_age_seconds: int = RECENT_MESSAGE_MAX_AGE_SECONDS
) -> list[dict[str, Any]]:
    """Return recent messages for room within max_age_seconds, oldest first."""
    redis = await get_redis()
    raw_items = await redis.lrange(_recent_key(room_id), 0, -1)  # newest first
    now = datetime.now(timezone.utc)

    messages: list[dict[str, Any]] = []
    for row in reversed(raw_items):  # oldest first for display
        try:
            data = json.loads(row)
            ts = datetime.fromisoformat(data["ts"])
        except (TypeError, ValueError, KeyError):
            continue
        if (now - ts).total_seconds() <= max_age_seconds:
            messages.append(
                {
                    "id": data.get("id") or f"{data.get('shade_id', '')}-{data['ts']}",
                    "shade_id": data.get("shade_id", ""),
                    "name": data.get("name") or "A shade",
                    "text": data.get("text", ""),
                    "ts": data["ts"],
                }
            )

    return messages
