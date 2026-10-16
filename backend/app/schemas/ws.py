"""WebSocket message payloads (client -> server and server -> client)."""
from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, Field, TypeAdapter


# ---- Client -> Server ----
class WsJoin(BaseModel):
    type: Literal["join"] = "join"


class WsMove(BaseModel):
    type: Literal["move"] = "move"
    to_room_id: str


class WsSay(BaseModel):
    type: Literal["say"] = "say"
    text: str


class WsBlock(BaseModel):
    """Stop this shade's words reaching me for the rest of my session."""
    type: Literal["block"] = "block"
    shade_id: str = Field(min_length=1, max_length=64)


class WsUnblock(BaseModel):
    type: Literal["unblock"] = "unblock"
    shade_id: str = Field(min_length=1, max_length=64)


ClientMessage = TypeAdapter(
    Annotated[Union[WsJoin, WsMove, WsSay, WsBlock, WsUnblock], Field(discriminator="type")]
)
CLIENT_MESSAGE_TYPES = {"join", "move", "say", "block", "unblock"}


# ---- Server -> Client ----
def room_snapshot(
    room_id: str,
    room_name: str,
    exits: list[dict],
    presence: list[dict],
    recent_messages: list[dict] | None = None,
    my_shade_id: str | None = None,
    my_name: str | None = None,
    move_cooldown_seconds: float | None = None,
) -> dict:
    out: dict[str, Any] = {
        "type": "room_snapshot",
        "room_id": room_id,
        "room_name": room_name,
        "exits": exits,
        "presence": presence,
        "recent_messages": recent_messages or [],
    }
    if my_shade_id is not None:
        out["my_shade_id"] = my_shade_id
    if my_name is not None:
        out["my_name"] = my_name
    if move_cooldown_seconds is not None:
        out["move_cooldown_seconds"] = move_cooldown_seconds
    return out


def presence_update(presence: list[dict]) -> dict:
    return {"type": "presence_update", "presence": presence}


def message(msg: dict) -> dict:
    """msg: {id, shade_id, name, text, ts} as returned by chat_service."""
    return {"type": "message", **msg}


def blocked(shade_id: str) -> dict:
    return {"type": "blocked", "shade_id": shade_id}


def unblocked(shade_id: str) -> dict:
    return {"type": "unblocked", "shade_id": shade_id}


def error(msg: str, code: str | None = None, **extra: Any) -> dict:
    out: dict[str, Any] = {"type": "error", "message": msg}
    if code:
        out["code"] = code
    out.update(extra)
    return out
