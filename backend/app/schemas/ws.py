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


ClientMessage = TypeAdapter(
    Annotated[Union[WsJoin, WsMove, WsSay], Field(discriminator="type")]
)
CLIENT_MESSAGE_TYPES = {"join", "move", "say"}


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


def error(msg: str, code: str | None = None) -> dict:
    out = {"type": "error", "message": msg}
    if code:
        out["code"] = code
    return out
