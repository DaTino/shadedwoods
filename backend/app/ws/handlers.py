"""Handle incoming WebSocket messages: join, move, say."""
from datetime import datetime, timezone

from fastapi import WebSocket

from app.services.world_service import get_initial_room, get_room, get_exits, validate_move
from app.services.chat_service import send_message, get_recent_messages
from app.schemas.ws import room_snapshot, presence_update, message as msg_payload, error
from app.ws import state as ws_state

PRESENCE_TTL_SECONDS = 300
MOVE_COOLDOWN_SECONDS = 2
BURST_MAX = 5
BURST_WINDOW_SECONDS = 10


async def _redis_room_key(room_id: str) -> str:
    from app.redis_client.client import get_redis  # lazy import to avoid unused in tests
    return f"room:{room_id}:shades"


async def _add_shade_to_room(shade_id: str, room_id: str) -> None:
    from app.redis_client.client import get_redis  # lazy import
    redis = await get_redis()
    key = await _redis_room_key(room_id)
    await redis.sadd(key, shade_id)
    await redis.expire(key, PRESENCE_TTL_SECONDS)
    await redis.set(f"shade:{shade_id}:room", room_id, ex=PRESENCE_TTL_SECONDS)


async def _remove_shade_from_room(shade_id: str, room_id: str) -> None:
    from app.redis_client.client import get_redis  # lazy import
    redis = await get_redis()
    key = await _redis_room_key(room_id)
    await redis.srem(key, shade_id)


async def _get_presence(room_id: str) -> list[str]:
    from app.redis_client.client import get_redis  # lazy import
    redis = await get_redis()
    key = await _redis_room_key(room_id)
    members = await redis.smembers(key)
    return list(members) if members else []


def _exits_for_client(room_id: str) -> list[dict]:
    exits = get_exits(room_id)
    return [{"direction": d, "to_room_id": rid} for d, rid in exits]


async def handle_join(
    connection_id: str,
    shade_id: str,
    ws: WebSocket,
) -> None:
    """Assign initial room, update Redis and state, send room_snapshot."""
    room = get_initial_room()
    room_id = room["id"]
    room_name = room.get("name", room_id)
    await _add_shade_to_room(shade_id, room_id)
    ws_state.register(connection_id, shade_id, room_id, ws)
    presence = await _get_presence(room_id)
    exits = _exits_for_client(room_id)
    recent_messages = await get_recent_messages(room_id)
    await ws.send_json(room_snapshot(room_id, room_name, exits, presence, recent_messages, my_shade_id=shade_id))
    # Notify others in room of presence update
    for conn in ws_state.get_connections_in_room(room_id):
        if conn.get("connection_id") != connection_id and conn.get("ws"):
            try:
                await conn["ws"].send_json(presence_update(presence))
            except Exception:
                pass


async def handle_move(
    connection_id: str,
    shade_id: str,
    to_room_id: str,
    ws: WebSocket,
) -> None:
    """Validate move, update Redis and state, unsubscribe old room, subscribe new, send room_snapshot."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    from_room_id = conn["room_id"]
    # Mechanical limit: move cooldown. TODO: delegate to Moderation & Trust for hop rate by trust tier.
    now = datetime.now(timezone.utc)
    last = conn.get("last_move_at")
    if last and (now - last).total_seconds() < MOVE_COOLDOWN_SECONDS:
        await ws.send_json(error("Move too fast"))
        return
    ok, err = await validate_move(from_room_id, to_room_id)
    if not ok:
        await ws.send_json(error(err or "Cannot move"))
        return
    # Leave old room
    await _remove_shade_from_room(shade_id, from_room_id)
    # Join new room
    await _add_shade_to_room(shade_id, to_room_id)
    ws_state.set_room(connection_id, to_room_id)
    conn["last_move_at"] = now
    room = get_room(to_room_id)
    room_name = room.get("name", to_room_id) if room else to_room_id
    presence = await _get_presence(to_room_id)
    exits = _exits_for_client(to_room_id)
    recent_messages = await get_recent_messages(to_room_id)
    await ws.send_json(room_snapshot(to_room_id, room_name, exits, presence, recent_messages, my_shade_id=shade_id))
    # Notify both rooms of presence update
    for rid in (from_room_id, to_room_id):
        p = await _get_presence(rid)
        for c in ws_state.get_connections_in_room(rid):
            if c.get("ws"):
                try:
                    await c["ws"].send_json(presence_update(p))
                except Exception:
                    pass


async def handle_say(
    connection_id: str,
    shade_id: str,
    text: str,
    ws: WebSocket,
) -> None:
    """Burst limit, then chat_service.send_message and broadcast to all in room."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    room_id = conn["room_id"]
    now = datetime.now(timezone.utc)
    # Burst limit
    if conn.get("last_msg_reset_at") is None or (now - conn["last_msg_reset_at"]).total_seconds() > BURST_WINDOW_SECONDS:
        conn["msg_count"] = 0
        conn["last_msg_reset_at"] = now
    conn["msg_count"] += 1
    if conn["msg_count"] > BURST_MAX:
        await ws.send_json(error("Too many messages; slow down"))
        return
    success, err, normalized_text, ts = await send_message(shade_id, room_id, text)
    if not success:
        await ws.send_json(error(err or "Send failed"))
        return
    payload = msg_payload(shade_id, normalized_text, ts)
    for c in ws_state.get_connections_in_room(room_id):
        if c.get("ws"):
            try:
                await c["ws"].send_json(payload)
            except Exception:
                pass
