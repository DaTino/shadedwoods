"""WebSocket message payloads (client -> server and server -> client)."""
from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, Field, TypeAdapter


# ---- Client -> Server ----
class WsAuth(BaseModel):
    """The first message on every connection: who you are. Sent here, not in the address, because
    servers and proxies write addresses to their logs."""
    type: Literal["auth"] = "auth"
    token: str = Field(min_length=1, max_length=4096)


class WsJoin(BaseModel):
    type: Literal["join"] = "join"
    # The 2.5D woods client: gets a welcome (woods seed, resume token) and clearing occupancy.
    woods: bool = False
    # From the welcome of a connection that dropped: pick up where that shade was.
    resume: str | None = Field(default=None, max_length=64)


class WsMove(BaseModel):
    type: Literal["move"] = "move"
    to_room_id: str


class WsDepart(BaseModel):
    """Walked out of the clearing onto the paths."""
    type: Literal["depart"] = "depart"


class WsArrive(BaseModel):
    """Walked into a clearing (or back into the one just left)."""
    type: Literal["arrive"] = "arrive"
    room_id: str = Field(min_length=1, max_length=64)


class WsGame(BaseModel):
    """A game played together in a clearing: open it (play, or watch until the next round), close
    it, or move your lantern."""
    type: Literal["game"] = "game"
    game: Literal["runebreak"]
    action: Literal["open", "close", "paddle"]
    angle: float | None = Field(default=None, ge=-10, le=10)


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
    Annotated[Union[WsJoin, WsMove, WsDepart, WsArrive, WsGame, WsSay, WsBlock, WsUnblock], Field(discriminator="type")]
)
CLIENT_MESSAGE_TYPES = {"join", "move", "depart", "arrive", "game", "say", "block", "unblock"}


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


def welcome(
    shade_id: str,
    name: str,
    woods_seed: str,
    resume_token: str,
    rooms: dict[str, int],
    my_boat: dict | None = None,
    all_boats: list[dict] | None = None,
) -> dict:
    """First word to a woods client: who you are tonight, which woods, where you landed (your boat),
    whose boats are on the shore, and where people are gathered."""
    return {
        "type": "welcome",
        "my_shade_id": shade_id,
        "my_name": name,
        "woods_seed": woods_seed,
        "resume_token": resume_token,
        "occupancy": rooms,
        "my_boat": my_boat,
        "boats": all_boats or [],
    }


def boats(all_boats: list[dict]) -> dict:
    """Every boat on the island's shore: [{id, bearing}]. Anonymous: nothing ties a boat to a shade."""
    return {"type": "boats", "boats": all_boats}


def departed(from_room_id: str | None) -> dict:
    """You're on the paths, in no clearing. from_room_id: where you came from (None if nowhere known)."""
    return {"type": "departed", "from_room_id": from_room_id}


def occupancy(rooms: dict[str, int]) -> dict:
    """How many shades are in each clearing (batched; counts only)."""
    return {"type": "occupancy", "rooms": rooms}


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
