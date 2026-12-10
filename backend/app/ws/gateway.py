"""WebSocket endpoint: connect with token, create ephemeral shade, run message loop."""
import asyncio
import contextlib
import json
import logging
import uuid

import anyio
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from pydantic import ValidationError
from sqlalchemy import select

from app.core.security import decode_access_token
from app.db.session import AsyncSessionLocal
from app.models.account import Account
from app.schemas.ws import (
    CLIENT_MESSAGE_TYPES,
    ClientMessage,
    WsArrive,
    WsBlock,
    WsDepart,
    WsGame,
    WsJoin,
    WsMove,
    WsSay,
    WsUnblock,
    error,
)
from app.services import moderation_service, presence_service, woods_service
from app.services.persona_service import generate_shade_name
from app.ws import games
from app.ws.handlers import (
    handle_arrive,
    handle_block,
    handle_depart,
    handle_disconnect,
    handle_join,
    handle_move,
    handle_say,
    handle_unblock,
)

logger = logging.getLogger(__name__)

ws_router = APIRouter()

# Close code the client treats as "session is invalid; go back to login, don't reconnect".
WS_CLOSE_UNAUTHORIZED = 4401
KEEPALIVE_INTERVAL_SECONDS = presence_service.PRESENCE_TTL_SECONDS / 3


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


async def _keep_presence_alive(shade_id: str) -> None:
    """Refresh this shade's presence (and server-only account binding) TTL while the socket is open."""
    while True:
        await asyncio.sleep(KEEPALIVE_INTERVAL_SECONDS)
        try:
            await presence_service.touch(shade_id)
            await moderation_service.touch_shade(shade_id)
        except Exception:
            logger.warning("presence keepalive failed for shade %s", shade_id, exc_info=True)


@ws_router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: str | None = Query(None),
):
    """Accept WebSocket; require token in query (?token=JWT). Create shade, then message loop."""
    await websocket.accept()
    account = await _get_account_from_token(token) if token else None
    if not account:
        await websocket.send_json(error("Missing token" if not token else "Invalid token", code="unauthorized"))
        await websocket.close(code=WS_CLOSE_UNAUTHORIZED)
        return

    # Ephemeral persona for this session only; never stored durably or shown with the account.
    # The short-lived, server-only binding lets blocks and reports reach the person behind it.
    shade_id = uuid.uuid4().hex[:8]
    name = generate_shade_name()
    connection_id = uuid.uuid4().hex
    resume_token = woods_service.new_resume_token()  # only this client learns it (in its welcome)
    keepalive = asyncio.create_task(_keep_presence_alive(shade_id))

    try:
        await moderation_service.bind_shade(shade_id, account.id)
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json(error("Invalid JSON"))
                continue
            if not isinstance(data, dict) or data.get("type") not in CLIENT_MESSAGE_TYPES:
                # TODO: encounter message routing (Encounter Service)
                await websocket.send_json(error("Unknown message type"))
                continue
            try:
                msg = ClientMessage.validate_python(data)
            except ValidationError:
                await websocket.send_json(error("Malformed message"))
                continue
            try:
                if isinstance(msg, WsJoin):
                    await handle_join(
                        connection_id,
                        shade_id,
                        name,
                        account.id,
                        websocket,
                        woods=msg.woods,
                        resume=msg.resume,
                        resume_token=resume_token,
                    )
                elif isinstance(msg, WsDepart):
                    await handle_depart(connection_id, websocket)
                elif isinstance(msg, WsArrive):
                    await handle_arrive(connection_id, msg.room_id, websocket)
                elif isinstance(msg, WsGame):
                    await games.handle(connection_id, msg.game, msg.action, msg.angle, websocket)
                elif isinstance(msg, WsMove):
                    await handle_move(connection_id, msg.to_room_id, websocket)
                elif isinstance(msg, WsSay):
                    await handle_say(connection_id, msg.text, websocket)
                elif isinstance(msg, WsBlock):
                    await handle_block(connection_id, msg.shade_id, websocket)
                elif isinstance(msg, WsUnblock):
                    await handle_unblock(connection_id, msg.shade_id, websocket)
            except WebSocketDisconnect:
                raise
            except Exception:
                logger.exception("error handling %s for shade %s", msg.type, shade_id)
                await websocket.send_json(error("Something went wrong"))
    except WebSocketDisconnect:
        pass
    finally:
        # Shielded so presence cleanup still completes if this task is being cancelled.
        with anyio.CancelScope(shield=True):
            keepalive.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await keepalive
            await handle_disconnect(connection_id, shade_id)
            await moderation_service.release_shade(shade_id)
