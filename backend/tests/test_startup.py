"""App startup behaviour."""
from fastapi.testclient import TestClient

from app.main import app


def test_startup_clears_presence_left_by_a_crash(redis_sync):
    redis_sync.zadd("room:clearing_1:shades", {"ghost": 1})
    redis_sync.hset("shade:ghost", mapping={"name": "Old Ghost", "room_id": "clearing_1"})
    redis_sync.lpush("room:clearing_1:recent_messages", "{}")

    with TestClient(app):
        pass

    assert redis_sync.exists("room:clearing_1:shades", "shade:ghost") == 0
    # the short chat buffer is not presence; it survives a restart
    assert redis_sync.exists("room:clearing_1:recent_messages") == 1
