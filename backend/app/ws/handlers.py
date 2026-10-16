"""Handle incoming WebSocket messages: join, move, say, block, and disconnect cleanup."""
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket

from app.services import moderation_service, presence_service
from app.services.chat_service import get_recent_messages, send_message
from app.services.world_service import get_exits, get_room, spawn, validate_move
from app.schemas.ws import (
    blocked,
    error,
    message as msg_payload,
    presence_update,
    room_snapshot,
    unblocked,
)
from app.ws import state as ws_state

MOVE_COOLDOWN_SECONDS = 2
BURST_MAX = 5
BURST_WINDOW_SECONDS = 10


async def _broadcast(
    room_id: str,
    payload: dict[str, Any],
    exclude_connection_id: str | None = None,
    from_account_id: str | None = None,
) -> None:
    """Send payload to every connection in room (best effort), skipping any that blocked its sender."""
    for conn in ws_state.get_connections_in_room(room_id):
        if conn["connection_id"] == exclude_connection_id or not conn.get("ws"):
            continue
        if ws_state.blocks_account(conn, from_account_id):
            continue
        try:
            await conn["ws"].send_json(payload)
        except Exception:
            pass


def _exits_for_client(room_id: str) -> list[dict]:
    exits = []
    for direction, to_room_id in get_exits(room_id):
        dest = get_room(to_room_id)
        exits.append(
            {
                "direction": direction,
                "to_room_id": to_room_id,
                "to_room_name": dest["name"] if dest else to_room_id,
            }
        )
    return exits


async def _visible_messages(conn: ws_state.ConnState, messages: list[dict]) -> list[dict]:
    """Drop buffered messages written by anyone this connection has blocked."""
    if not conn["blocked"] or not messages:
        return messages
    owners = await moderation_service.get_shade_accounts(list({m["shade_id"] for m in messages}))
    return [
        m
        for m in messages
        if m["shade_id"] not in conn["blocked"] and not ws_state.blocks_account(conn, owners.get(m["shade_id"]))
    ]


async def _send_snapshot(ws: WebSocket, conn: ws_state.ConnState) -> list[dict]:
    """Send the full room_snapshot for conn's current room; returns presence."""
    room_id = conn["room_id"]
    room = get_room(room_id)
    presence = await presence_service.get_presence(room_id)
    await ws.send_json(
        room_snapshot(
            room_id,
            room["name"] if room else room_id,
            _exits_for_client(room_id),
            presence,
            await _visible_messages(conn, await get_recent_messages(room_id)),
            my_shade_id=conn["shade_id"],
            my_name=conn["name"],
            move_cooldown_seconds=MOVE_COOLDOWN_SECONDS,
        )
    )
    return presence


async def handle_join(connection_id: str, shade_id: str, name: str, account_id: str, ws: WebSocket) -> None:
    """Spawn shade into a room, send room_snapshot, notify others. Re-join just resends the snapshot."""
    conn = ws_state.get(connection_id)
    if conn:
        await _send_snapshot(ws, conn)
        return
    room = await spawn()
    if room is None:
        await ws.send_json(error("The woods are full right now. Try again soon.", code="woods_full"))
        return
    await presence_service.enter_room(shade_id, name, room["id"])
    conn = ws_state.register(connection_id, shade_id, name, account_id, room["id"], ws)
    presence = await _send_snapshot(ws, conn)
    await _broadcast(room["id"], presence_update(presence), exclude_connection_id=connection_id)


async def handle_move(connection_id: str, to_room_id: str, ws: WebSocket) -> None:
    """Validate move, update presence and state, send room_snapshot, notify both rooms."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    from_room_id = conn["room_id"]
    # Mechanical limit: move cooldown. TODO: delegate to Moderation & Trust for hop rate by trust tier.
    now = datetime.now(timezone.utc)
    last = conn.get("last_move_at")
    if last and (now - last).total_seconds() < MOVE_COOLDOWN_SECONDS:
        await ws.send_json(error("You're moving too fast. Catch your breath.", code="move_too_fast"))
        return
    ok, err = await validate_move(from_room_id, to_room_id)
    if not ok:
        await ws.send_json(error(err or "Cannot move", code="move_blocked"))
        return
    await presence_service.leave_room(conn["shade_id"], from_room_id)
    await presence_service.enter_room(conn["shade_id"], conn["name"], to_room_id)
    ws_state.set_room(connection_id, to_room_id)
    conn["last_move_at"] = now

    new_presence = await _send_snapshot(ws, conn)
    await _broadcast(to_room_id, presence_update(new_presence), exclude_connection_id=connection_id)
    await _broadcast(from_room_id, presence_update(await presence_service.get_presence(from_room_id)))


async def handle_say(connection_id: str, text: str, ws: WebSocket) -> None:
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
        await ws.send_json(error("Too many messages. Slow down a little.", code="rate_limited"))
        return
    msg, err = await send_message(conn["shade_id"], conn["name"], room_id, text)
    if msg is None:
        await ws.send_json(error(err or "Send failed", code="message_rejected"))
        return
    await _broadcast(room_id, msg_payload(msg), from_account_id=conn["account_id"])


async def handle_block(connection_id: str, shade_id: str, ws: WebSocket) -> None:
    """Stop shade_id's messages (and whoever is behind it, under any shade) reaching this connection."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    account_id, err = await moderation_service.resolve_block(conn["account_id"], shade_id)
    if account_id is None:
        await ws.send_json(error(err or "Can't block that shade", code="block_failed", shade_id=shade_id))
        return
    conn["blocked"][shade_id] = account_id
    await ws.send_json(blocked(shade_id))


async def handle_unblock(connection_id: str, shade_id: str, ws: WebSocket) -> None:
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    account_id = conn["blocked"].pop(shade_id, None)
    if account_id is not None:
        # The same person may have been blocked under an earlier shade too; lift all of it.
        conn["blocked"] = {sid: acc for sid, acc in conn["blocked"].items() if acc != account_id}
    await ws.send_json(unblocked(shade_id))


async def handle_disconnect(connection_id: str, shade_id: str) -> None:
    """Drop the shade's presence and tell the room it left."""
    conn = ws_state.get(connection_id)
    room_id = conn["room_id"] if conn else None
    ws_state.unregister(connection_id)
    await presence_service.forget(shade_id, room_id)
    if room_id:
        await _broadcast(room_id, presence_update(await presence_service.get_presence(room_id)))
