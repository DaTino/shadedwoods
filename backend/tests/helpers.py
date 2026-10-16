"""Shared helpers for WebSocket tests."""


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


def say(ws, text: str) -> dict:
    """Say text and wait for our own echo, skipping anything else that arrives first."""
    ws.send_json({"type": "say", "text": text})
    while True:
        msg = recv(ws, "message")
        if msg["text"] == text:
            return msg


def presence_ids(payload: dict) -> list[str]:
    return [p["shade_id"] for p in payload["presence"]]
