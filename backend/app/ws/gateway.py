"""WebSocket endpoint: connect with token, create shade_id, run message loop."""
import json
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from sqlalchemy import select

from app.core.security import decode_access_token
from app.db.session import AsyncSessionLocal
from app.models.account import Account
from app.ws import state as ws_state
from app.ws.handlers import handle_join, handle_move, handle_say
from app.schemas.ws import error

ws_router = APIRouter()


async def _get_account_from_token(token: str) -> Account | None:
    """Validate JWT and return account or None."""
    payload = decode_access_token(token)
    if not payload:
        return None
    account_id = payload.get("sub")
    if not account_id:
        return None
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Account).where(Account.id == account_id))
        return result.scalar_one_or_none()


@ws_router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: str | None = Query(None),
):
    """Accept WebSocket; require token in query (?token=JWT). Create shade_id, then message loop."""
    await websocket.accept()
    if not token:
        await websocket.send_json(error("Missing token"))
        await websocket.close()
        return
    account = await _get_account_from_token(token)
    if not account:
        await websocket.send_json(error("Invalid token"))
        await websocket.close()
        return
    shade_id = str(uuid.uuid4())[:8]
    connection_id = ws_state.make_connection_id()
    joined = False

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json(error("Invalid JSON"))
                continue
            msg_type = data.get("type")
            if msg_type == "join":
                await handle_join(connection_id, shade_id, websocket)
                joined = True
                continue
            if not joined:
                await websocket.send_json(error("Send join first"))
                continue
            if msg_type == "move":
                to_room_id = data.get("to_room_id", "")
                await handle_move(connection_id, shade_id, to_room_id, websocket)
                continue
            if msg_type == "say":
                text = data.get("text", "")
                await handle_say(connection_id, shade_id, text, websocket)
                continue
            # TODO: encounter message routing (Encounter Service)
            await websocket.send_json(error("Unknown message type"))
    except WebSocketDisconnect:
        pass
    finally:
        conn = ws_state.get(connection_id)
        if conn:
            from app.ws.handlers import _remove_shade_from_room  # noqa: PLC0415
            await _remove_shade_from_room(shade_id, conn["room_id"])
        ws_state.unregister(connection_id)
