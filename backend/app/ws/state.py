"""In-memory connection registry: connection_id -> { shade_id, room_id, ws }. Single-process MVP."""
# TODO: Redis-backed connection registry for multi-instance scaling.
import uuid
from typing import Any

ConnState = dict[str, Any]  # shade_id, room_id, ws, last_move_at, msg_count, ...

_connections: dict[str, ConnState] = {}


def make_connection_id() -> str:
    return str(uuid.uuid4())


def register(connection_id: str, shade_id: str, room_id: str, ws: Any) -> None:
    _connections[connection_id] = {
        "connection_id": connection_id,
        "shade_id": shade_id,
        "room_id": room_id,
        "ws": ws,
        "last_move_at": None,
        "msg_count": 0,
        "last_msg_reset_at": None,
    }


def unregister(connection_id: str) -> None:
    _connections.pop(connection_id, None)


def get(connection_id: str) -> ConnState | None:
    return _connections.get(connection_id)


def get_by_shade(shade_id: str) -> ConnState | None:
    for c in _connections.values():
        if c.get("shade_id") == shade_id:
            return c
    return None


def get_connections_in_room(room_id: str) -> list[ConnState]:
    return [c for c in _connections.values() if c.get("room_id") == room_id]


def set_room(connection_id: str, room_id: str) -> None:
    c = _connections.get(connection_id)
    if c:
        c["room_id"] = room_id
