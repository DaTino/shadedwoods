"""WebSocket tests: auth, join, presence, movement, chat, robustness."""
import pytest
from starlette.websockets import WebSocketDisconnect

from app.services import world_service
from app.ws.gateway import WS_CLOSE_UNAUTHORIZED


def recv(ws, msg_type: str) -> dict:
    """Receive messages until one of msg_type arrives (skipping e.g. presence updates)."""
    for _ in range(20):
        data = ws.receive_json()
        if data["type"] == msg_type:
            return data
    raise AssertionError(f"no {msg_type} message received")


def join(ws) -> dict:
    ws.send_json({"type": "join"})
    return recv(ws, "room_snapshot")


def presence_ids(payload: dict) -> list[str]:
    return [p["shade_id"] for p in payload["presence"]]


def set_capacity(monkeypatch, room_id: str, capacity: int) -> None:
    room = dict(world_service.ROOM_BY_ID[room_id])
    room["capacity"] = capacity
    monkeypatch.setitem(world_service.ROOM_BY_ID, room_id, room)


# ---- auth ----

def test_ws_without_token_closes_unauthorized(client):
    with client.websocket_connect("/ws") as ws:
        assert ws.receive_json()["code"] == "unauthorized"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
    assert exc.value.code == WS_CLOSE_UNAUTHORIZED


def test_ws_with_bad_token_closes_unauthorized(client):
    with client.websocket_connect("/ws?token=not-a-jwt") as ws:
        assert ws.receive_json()["code"] == "unauthorized"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
    assert exc.value.code == WS_CLOSE_UNAUTHORIZED


# ---- join / presence ----

def test_ws_connect_join_receives_room_snapshot(connect):
    """Connect with valid token, send join, receive room_snapshot with room, persona, and exits."""
    with connect("wsuser@test.example") as ws:
        data = join(ws)
        assert data["room_id"] == "clearing_1"
        assert data["room_name"] == "Mossy Clearing"
        assert data["my_shade_id"]
        assert data["my_name"] and " " in data["my_name"]
        assert data["recent_messages"] == []
        assert data["move_cooldown_seconds"] > 0
        assert {"direction": "east", "to_room_id": "clearing_2", "to_room_name": "Fern Hollow"} in data["exits"]
        assert data["presence"] == [{"shade_id": data["my_shade_id"], "name": data["my_name"]}]


def test_ws_double_join_does_not_duplicate_presence(connect):
    with connect("twice@test.example") as ws:
        first = join(ws)
        second = join(ws)
        assert second["room_id"] == first["room_id"]
        assert presence_ids(second) == [first["my_shade_id"]]


def test_ws_actions_before_join_are_rejected(connect):
    with connect("early@test.example") as ws:
        ws.send_json({"type": "say", "text": "hello?"})
        assert ws.receive_json() == {"type": "error", "message": "Not joined"}


def test_presence_is_ordered_by_arrival(connect):
    with connect("first@test.example") as ws1, connect("second@test.example") as ws2:
        a = join(ws1)
        b = join(ws2)
        assert presence_ids(b) == [a["my_shade_id"], b["my_shade_id"]]
        # first shade is told about the second
        assert presence_ids(recv(ws1, "presence_update")) == [a["my_shade_id"], b["my_shade_id"]]


def test_disconnect_notifies_room(connect):
    """When a shade leaves, others in the room get a presence_update without it."""
    with connect("stay@test.example") as ws1:
        me = join(ws1)
        with connect("go@test.example") as ws2:
            join(ws2)
            recv(ws1, "presence_update")  # ws2 arrived
        update = recv(ws1, "presence_update")  # ws2 left
        assert presence_ids(update) == [me["my_shade_id"]]


def test_stale_presence_is_pruned(connect, redis_sync):
    """A shade whose presence record expired (e.g. server crash) is not shown and is cleaned up."""
    redis_sync.zadd("room:clearing_1:shades", {"ghost123": 1})
    with connect("prune@test.example") as ws:
        snapshot = join(ws)
        assert "ghost123" not in presence_ids(snapshot)
    assert redis_sync.zscore("room:clearing_1:shades", "ghost123") is None


def test_spawn_skips_full_initial_room(connect, monkeypatch):
    set_capacity(monkeypatch, "clearing_1", 1)
    with connect("spawn1@test.example") as ws1, connect("spawn2@test.example") as ws2:
        assert join(ws1)["room_id"] == "clearing_1"
        assert join(ws2)["room_id"] != "clearing_1"


# ---- movement ----

def test_ws_move_to_adjacent_room(connect):
    with connect("mover@test.example") as ws:
        join(ws)
        ws.send_json({"type": "move", "to_room_id": "clearing_2"})
        snapshot = recv(ws, "room_snapshot")
        assert snapshot["room_id"] == "clearing_2"


def test_ws_move_to_non_adjacent_room_is_blocked(connect):
    with connect("jumper@test.example") as ws:
        join(ws)
        ws.send_json({"type": "move", "to_room_id": "clearing_9"})
        err = recv(ws, "error")
        assert err["code"] == "move_blocked"


def test_ws_move_cooldown(connect):
    with connect("hasty@test.example") as ws:
        join(ws)
        ws.send_json({"type": "move", "to_room_id": "clearing_2"})
        recv(ws, "room_snapshot")
        ws.send_json({"type": "move", "to_room_id": "clearing_1"})
        assert recv(ws, "error")["code"] == "move_too_fast"


def test_ws_move_updates_both_rooms(connect):
    with connect("watcher@test.example") as ws1, connect("leaver@test.example") as ws2:
        watcher = join(ws1)
        join(ws2)
        recv(ws1, "presence_update")  # leaver arrived
        ws2.send_json({"type": "move", "to_room_id": "clearing_2"})
        snapshot = recv(ws2, "room_snapshot")
        assert snapshot["room_id"] == "clearing_2"
        assert presence_ids(recv(ws1, "presence_update")) == [watcher["my_shade_id"]]


def test_ws_move_to_full_clearing_returns_error(connect, monkeypatch):
    """When destination clearing is at capacity, move returns an error."""
    set_capacity(monkeypatch, "clearing_2", 1)
    with connect("cap1@test.example") as ws1, connect("cap2@test.example") as ws2:
        join(ws1)
        ws1.send_json({"type": "move", "to_room_id": "clearing_2"})
        assert recv(ws1, "room_snapshot")["room_id"] == "clearing_2"

        join(ws2)
        ws2.send_json({"type": "move", "to_room_id": "clearing_2"})
        err = recv(ws2, "error")
        assert err["code"] == "move_blocked"
        assert "full" in err["message"]


# ---- chat ----

def test_say_is_broadcast_with_name(connect):
    with connect("talker@test.example") as ws1, connect("listener@test.example") as ws2:
        talker = join(ws1)
        join(ws2)
        ws1.send_json({"type": "say", "text": "  hello woods  "})
        for ws in (ws1, ws2):
            msg = recv(ws, "message")
            assert msg["text"] == "hello woods"
            assert msg["shade_id"] == talker["my_shade_id"]
            assert msg["name"] == talker["my_name"]
            assert msg["id"]


def test_recent_messages_in_snapshot(connect):
    with connect("early-bird@test.example") as ws1:
        join(ws1)
        ws1.send_json({"type": "say", "text": "anyone here?"})
        recv(ws1, "message")
        with connect("late@test.example") as ws2:
            snapshot = join(ws2)
            assert [m["text"] for m in snapshot["recent_messages"]] == ["anyone here?"]


def test_links_blocked_for_new_shades(connect):
    with connect("linker@test.example") as ws:
        join(ws)
        ws.send_json({"type": "say", "text": "see https://example.com"})
        err = recv(ws, "error")
        assert err["code"] == "message_rejected"


def test_say_burst_limit(connect):
    with connect("spammer@test.example") as ws:
        join(ws)
        for i in range(5):
            ws.send_json({"type": "say", "text": f"msg {i}"})
            recv(ws, "message")
        ws.send_json({"type": "say", "text": "one too many"})
        assert recv(ws, "error")["code"] == "rate_limited"


# ---- robustness ----

def test_malformed_messages_do_not_kill_socket(connect):
    with connect("fuzzer@test.example") as ws:
        join(ws)
        ws.send_text("not json")
        assert ws.receive_json()["message"] == "Invalid JSON"
        ws.send_json({"type": "say", "text": 123})
        assert ws.receive_json()["message"] == "Malformed message"
        ws.send_json({"type": "dance"})
        assert ws.receive_json()["message"] == "Unknown message type"
        ws.send_json(["join"])
        assert ws.receive_json()["message"] == "Unknown message type"
        # still alive
        ws.send_json({"type": "say", "text": "still here"})
        assert recv(ws, "message")["text"] == "still here"
