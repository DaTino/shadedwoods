"""WebSocket endpoint: authenticate, create ephemeral shade, run message loop."""
import asyncio
import contextlib
import json
import logging
import uuid

import anyio
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError
from sqlalchemy import select

from app.core.security import decode_access_token
from app.db.session import AsyncSessionLocal
from app.models.account import Account
from app.schemas.ws import (
    CLIENT_MESSAGE_TYPES,
    ClientMessage,
    WsArrive,
    WsAuth,
    WsBlock,
    WsDepart,
    WsGame,
    WsGreet,
    WsJoin,
    WsLantern,
    WsMove,
    WsSay,
    WsUnblock,
    WsWhere,
    error,
)
from app.services import moderation_service, presence_service, woods_service
from app.services.persona_service import generate_shade_name
from app.ws import games, road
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
# How long a new connection has to say who it is.
AUTH_TIMEOUT_SECONDS = 10
WS_CLOSE_TIMED_OUT = 4408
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


async def _authenticate(websocket: WebSocket) -> Account | None:
    """The account behind the connection's first message, or None (having closed the connection)."""
    try:
        async with asyncio.timeout(AUTH_TIMEOUT_SECONDS):
            raw = await websocket.receive_text()
    except TimeoutError:
        await websocket.close(code=WS_CLOSE_TIMED_OUT)
        return None
    except WebSocketDisconnect:
        return None
    try:
        account = await _get_account_from_token(WsAuth.model_validate_json(raw).token)
    except ValidationError:
        account = None
    if account is None:
        await websocket.send_json(error("Sign in first", code="unauthorized"))
        await websocket.close(code=WS_CLOSE_UNAUTHORIZED)
    return account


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
async def websocket_endpoint(websocket: WebSocket):
    """Accept WebSocket; its first message must be auth. Create shade, then message loop."""
    await websocket.accept()
    account = await _authenticate(websocket)
    if account is None:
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
                elif isinstance(msg, WsWhere):
                    await road.handle_where(connection_id, msg.x, msg.z, msg.edge)
                elif isinstance(msg, WsLantern):
                    await road.handle_lantern(connection_id, msg.raised, websocket)
                elif isinstance(msg, WsGreet):
                    await road.handle_greet(connection_id, msg.phrase, msg.room_id, websocket)
                elif isinstance(msg, WsGame):
                    await games.handle(connection_id, msg.game, msg.action, msg.angle, websocket, msg.dir)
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
