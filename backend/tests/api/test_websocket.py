"""WebSocket tests: auth, join, presence, movement, chat, blocking, robustness."""
import pytest
from starlette.websockets import WebSocketDisconnect

from app.services import woods_service, world_service
from app.ws import gateway
from app.ws.gateway import WS_CLOSE_UNAUTHORIZED
from tests.helpers import join, presence_ids, recv, say


def set_capacity(monkeypatch, room_id: str, capacity: int) -> None:
    room = next(r for r in world_service.todays_rooms() if r["id"] == room_id)
    monkeypatch.setitem(room, "capacity", capacity)


# ---- auth ----

def test_ws_that_does_not_sign_in_first_closes_unauthorized(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "join"})
        assert ws.receive_json()["code"] == "unauthorized"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
    assert exc.value.code == WS_CLOSE_UNAUTHORIZED


def test_ws_with_bad_token_closes_unauthorized(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "auth", "token": "not-a-jwt"})
        assert ws.receive_json()["code"] == "unauthorized"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
    assert exc.value.code == WS_CLOSE_UNAUTHORIZED


def test_ws_ignores_a_token_in_the_address(client, login):
    """Addresses end up in logs, so a token there is never enough."""
    with client.websocket_connect(f"/ws?token={login('address@test.example')}") as ws:
        ws.send_json({"type": "join"})
        assert ws.receive_json()["code"] == "unauthorized"


def test_ws_that_says_nothing_is_let_go(client, monkeypatch):
    monkeypatch.setattr(gateway, "AUTH_TIMEOUT_SECONDS", 0.05)
    with client.websocket_connect("/ws") as ws:
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
    assert exc.value.code == gateway.WS_CLOSE_TIMED_OUT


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

def test_ws_move_to_adjacent_room(connect, instant_travel):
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


def test_ws_move_cooldown(connect, instant_travel):
    with connect("hasty@test.example") as ws:
        join(ws)
        ws.send_json({"type": "move", "to_room_id": "clearing_2"})
        recv(ws, "room_snapshot")
        ws.send_json({"type": "move", "to_room_id": "clearing_1"})
        assert recv(ws, "error")["code"] == "move_too_fast"


def test_ws_move_updates_both_rooms(connect, instant_travel):
    with connect("watcher@test.example") as ws1, connect("leaver@test.example") as ws2:
        watcher = join(ws1)
        join(ws2)
        recv(ws1, "presence_update")  # leaver arrived
        ws2.send_json({"type": "move", "to_room_id": "clearing_2"})
        snapshot = recv(ws2, "room_snapshot")
        assert snapshot["room_id"] == "clearing_2"
        assert presence_ids(recv(ws1, "presence_update")) == [watcher["my_shade_id"]]


def test_ws_move_to_full_clearing_returns_error(connect, monkeypatch, instant_travel):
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


def test_ws_move_takes_as_long_as_walking(connect):
    """The classic hop is no faster than walking the woods: you must have been here long enough."""
    with connect("sprinter@test.example") as ws:
        join(ws)
        ws.send_json({"type": "move", "to_room_id": "clearing_2"})
        err = recv(ws, "error")
        assert err["code"] == "move_too_fast"
        floor = woods_service.min_travel_seconds("clearing_1", "clearing_2")
        assert floor - 1 < err["retry_after"] <= floor + 0.5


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


# ---- blocking ----

def test_blocked_shade_messages_are_not_delivered(connect):
    with connect("blocker@test.example") as a, connect("pest@test.example") as b, connect("bystander@test.example") as c:
        join(a)
        pest = join(b)
        join(c)
        a.send_json({"type": "block", "shade_id": pest["my_shade_id"]})
        assert recv(a, "blocked") == {"type": "blocked", "shade_id": pest["my_shade_id"]}

        say(b, "hey you")
        assert recv(c, "message")["text"] == "hey you"  # everyone else still hears it
        say(c, "hello all")
        # the first message the blocker sees is the bystander's, not the pest's
        assert recv(a, "message")["text"] == "hello all"


def test_block_follows_the_person_across_reconnects(connect):
    """Blocks are by account (resolved server-side), so a fresh shade doesn't slip past them."""
    with connect("steady@test.example") as a:
        join(a)
        with connect("returner@test.example") as b:
            first = join(b)
            a.send_json({"type": "block", "shade_id": first["my_shade_id"]})
            recv(a, "blocked")
        with connect("returner@test.example") as b:
            second = join(b)
            assert second["my_shade_id"] != first["my_shade_id"]
            say(b, "it's me again")
        a.send_json({"type": "say", "text": "ping"})
        assert recv(a, "message")["text"] == "ping"


def test_snapshot_hides_blocked_recent_messages(connect):
    with connect("reader@test.example") as a, connect("noisy@test.example") as b:
        join(a)
        noisy = join(b)
        say(b, "before the block")
        a.send_json({"type": "block", "shade_id": noisy["my_shade_id"]})
        recv(a, "blocked")
        assert join(a)["recent_messages"] == []
        # the blocked shade still sees its own words
        assert [m["text"] for m in join(b)["recent_messages"]] == ["before the block"]


def test_unblock_restores_delivery(connect):
    with connect("forgiver@test.example") as a, connect("forgiven@test.example") as b:
        join(a)
        other = join(b)
        a.send_json({"type": "block", "shade_id": other["my_shade_id"]})
        recv(a, "blocked")
        a.send_json({"type": "unblock", "shade_id": other["my_shade_id"]})
        assert recv(a, "unblocked") == {"type": "unblocked", "shade_id": other["my_shade_id"]}
        say(b, "thanks")
        assert recv(a, "message")["text"] == "thanks"


def test_cannot_block_yourself(connect):
    """Neither your own shade nor another tab signed in to the same account."""
    with connect("solo@test.example") as a, connect("solo@test.example") as a2:
        me = join(a)
        twin = join(a2)
        for shade_id in (me["my_shade_id"], twin["my_shade_id"]):
            a.send_json({"type": "block", "shade_id": shade_id})
            err = recv(a, "error")
            assert err["code"] == "block_failed"
            assert err["shade_id"] == shade_id


def test_block_unknown_shade_fails(connect):
    with connect("nobody-there@test.example") as a:
        join(a)
        a.send_json({"type": "block", "shade_id": "ghost123"})
        assert recv(a, "error")["code"] == "block_failed"


def test_block_before_join_is_rejected(connect):
    with connect("hasty-blocker@test.example") as a:
        a.send_json({"type": "block", "shade_id": "whoever"})
        assert a.receive_json() == {"type": "error", "message": "Not joined"}


def test_shade_binding_is_server_only_and_lingers_briefly(connect, redis_sync):
    from app.services.moderation_service import SHADE_ACCOUNT_LINGER_SECONDS, SHADE_ACCOUNT_TTL_SECONDS

    with connect("bound@test.example") as ws:
        me = join(ws)
        key = f"shade_account:{me['my_shade_id']}"
        account_id = redis_sync.get(key)
        assert account_id
        assert 0 < redis_sync.ttl(key) <= SHADE_ACCOUNT_TTL_SECONDS
        say(ws, "nothing to see")
        # nothing the client receives carries the account id
        assert account_id not in str(join(ws))
    assert SHADE_ACCOUNT_TTL_SECONDS < redis_sync.ttl(key) <= SHADE_ACCOUNT_LINGER_SECONDS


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
