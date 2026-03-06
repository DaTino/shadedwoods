"""WebSocket tests: connect with token, join, receive room_snapshot, room capacity."""

from urllib.parse import urlencode

from app.services import world_service


def test_ws_connect_join_receives_room_snapshot(client):
    """Connect with valid token, send join, receive room_snapshot with room_id and my_shade_id."""
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "wsuser@test.example", "password": "wspass789"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    query = urlencode({"token": token})

    with client.websocket_connect(f"/ws?{query}") as ws:
        ws.send_json({"type": "join"})
        data = ws.receive_json()
        assert data["type"] == "room_snapshot"
        assert "room_id" in data
        assert data["room_id"] == "clearing_1"
        assert "room_name" in data
        assert "exits" in data
        assert "presence" in data
        assert "my_shade_id" in data
        assert "recent_messages" in data


def test_ws_move_to_full_clearing_returns_error(client, monkeypatch):
    """When destination clearing is at capacity, move returns error 'Clearing is full'."""
    # Make clearing_2 capacity 1 so one occupant fills it
    clearing_2 = dict(world_service.ROOM_BY_ID["clearing_2"])
    clearing_2["capacity"] = 1
    monkeypatch.setitem(world_service.ROOM_BY_ID, "clearing_2", clearing_2)

    # First user: join, move to clearing_2 (succeeds)
    login1 = client.post(
        "/api/v1/auth/login",
        json={"email": "cap1@test.example", "password": "pass1"},
    )
    assert login1.status_code == 200
    token1 = login1.json()["access_token"]
    with client.websocket_connect(f"/ws?{urlencode({'token': token1})}") as ws1:
        ws1.send_json({"type": "join"})
        ws1.receive_json()  # room_snapshot
        ws1.send_json({"type": "move", "to_room_id": "clearing_2"})
        move1 = ws1.receive_json()
        assert move1["type"] == "room_snapshot"
        assert move1["room_id"] == "clearing_2"

    # Second user: join (clearing_1), move to clearing_2 (should fail)
    login2 = client.post(
        "/api/v1/auth/login",
        json={"email": "cap2@test.example", "password": "pass2"},
    )
    assert login2.status_code == 200
    token2 = login2.json()["access_token"]
    with client.websocket_connect(f"/ws?{urlencode({'token': token2})}") as ws2:
        ws2.send_json({"type": "join"})
        ws2.receive_json()  # room_snapshot
        ws2.send_json({"type": "move", "to_room_id": "clearing_2"})
        move2 = ws2.receive_json()
        assert move2["type"] == "error"
        assert "Clearing is full" in move2["message"]
