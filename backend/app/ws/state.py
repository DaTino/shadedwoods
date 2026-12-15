"""In-memory connection registry: connection_id -> { shade_id, name, room_id, ws }. Single-process MVP.

room_id is None while a shade is on the paths between clearings (woods clients only); trip then holds
{"from": room_id or None, "at": datetime} until it arrives somewhere.
"""
# TODO: Redis-backed connection registry for multi-instance scaling.
import math
import random
import uuid
from typing import Any

# shade_id, name, room_id, ws, last_move_at, msg_count, ...
# account_id and blocked are server-only: never put them in a payload.
ConnState = dict[str, Any]

_connections: dict[str, ConnState] = {}


def make_connection_id() -> str:
    return str(uuid.uuid4())


def register(connection_id: str, shade_id: str, name: str, account_id: str, room_id: str | None, ws: Any) -> ConnState:
    conn: ConnState = {
        "connection_id": connection_id,
        "shade_id": shade_id,
        "name": name,
        "account_id": account_id,
        "room_id": room_id,
        "ws": ws,
        "last_move_at": None,
        "entered_at": None,  # when the shade arrived in room_id
        "trip": None,  # {"from", "at"} while on the paths
        "woods": False,  # a 2.5D woods client (gets welcome, occupancy and boats)
        "boat": None,  # woods clients: {"id", "bearing"} where it landed on the shore
        "resume_token": None,
        "msg_count": 0,
        "last_msg_reset_at": None,
        "blocked": {},  # shade_id -> account_id this session has blocked
        # out on the road (woods clients): your lantern, where you are, who you've met (app.ws.road)
        "lantern": True,
        "lowered_at": None,  # monotonic seconds
        "pos": None,  # (x, z) on the road, or None (in a clearing, or not placed yet)
        "pos_at": None,
        "trail": [],  # [(t, x, z, edge)]: the last few seconds, for the delayed distant light
        "greeted_at": None,
        "met": {},  # shade_id -> when you last saw them close by on the road (for reports)
        "wobble": tuple(random.uniform(0, 2 * math.pi) for _ in range(4)),  # a distant light's jitter
        "road_quiet": True,  # the last road update this connection got was empty
    }
    _connections[connection_id] = conn
    return conn


def unregister(connection_id: str) -> None:
    _connections.pop(connection_id, None)


def get(connection_id: str) -> ConnState | None:
    return _connections.get(connection_id)


def get_connections_in_room(room_id: str) -> list[ConnState]:
    return [c for c in _connections.values() if room_id is not None and c.get("room_id") == room_id]


def all_connections() -> list[ConnState]:
    return list(_connections.values())


def blocks_account(conn: ConnState, account_id: str | None) -> bool:
    return account_id is not None and account_id in conn["blocked"].values()


def set_room(connection_id: str, room_id: str | None) -> None:
    c = _connections.get(connection_id)
    if c:
        c["room_id"] = room_id
