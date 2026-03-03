"""WebSocket message payloads (client -> server and server -> client)."""
from pydantic import BaseModel
from typing import Literal, Any


# ---- Client -> Server ----
class WsJoin(BaseModel):
    type: Literal["join"] = "join"


class WsMove(BaseModel):
    type: Literal["move"] = "move"
    to_room_id: str


class WsSay(BaseModel):
    type: Literal["say"] = "say"
    text: str


# ---- Server -> Client ----
def room_snapshot(
    room_id: str,
    room_name: str,
    exits: list[dict],
    presence: list[str],
    recent_messages: list[dict] | None = None,
    my_shade_id: str | None = None,
) -> dict:
    out = {
        "type": "room_snapshot",
        "room_id": room_id,
        "room_name": room_name,
        "exits": exits,
        "presence": presence,
        "recent_messages": recent_messages or [],
    }
    if my_shade_id is not None:
        out["my_shade_id"] = my_shade_id
    return out


def presence_update(presence: list[str]) -> dict:
    return {"type": "presence_update", "presence": presence}


def message(shade_id: str, text: str, ts: str | None = None) -> dict:
    return {"type": "message", "shade_id": shade_id, "text": text, "ts": ts}


def error(msg: str) -> dict:
    return {"type": "error", "message": msg}
