"""Pytest fixtures. Tests run against a separate Postgres database and Redis DB so dev data is untouched.

Override with TEST_DATABASE_URL / TEST_REDIS_URL. Requires Postgres + Redis running
(e.g. `docker compose up -d db redis`).
"""
import asyncio
import contextlib
import os

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+asyncpg://postgres:postgres@127.0.0.1:5432/shaded_woods_test"
)
# (127.0.0.1, not localhost: on Windows, localhost can try IPv6 first and wait ~2 s per connection)
TEST_REDIS_URL = os.environ.get("TEST_REDIS_URL", "redis://127.0.0.1:6379/15")
# Must be set before the app (and its settings/engine) is imported; env vars beat .env.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["REDIS_URL"] = TEST_REDIS_URL
# ...and whatever this machine's .env says about invites, tests start without them.
os.environ["INVITE_CODE"] = ""

import asyncpg  # noqa: E402
import pytest  # noqa: E402
import redis  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402

from app.main import app  # noqa: E402


def _asyncpg_kwargs(database: str) -> dict:
    url = make_url(TEST_DATABASE_URL)
    return {"user": url.username, "password": url.password, "host": url.host, "port": url.port, "database": database}


async def _ensure_test_database() -> None:
    db_name = make_url(TEST_DATABASE_URL).database
    conn = await asyncpg.connect(**_asyncpg_kwargs("postgres"))
    try:
        if not await conn.fetchval("SELECT 1 FROM pg_database WHERE datname = $1", db_name):
            await conn.execute(f'CREATE DATABASE "{db_name}"')
    finally:
        await conn.close()


async def _truncate_tables() -> None:
    conn = await asyncpg.connect(**_asyncpg_kwargs(make_url(TEST_DATABASE_URL).database))
    try:
        await conn.execute("TRUNCATE reports, accounts")
    finally:
        await conn.close()


async def _fetch(sql: str, *args) -> list[dict]:
    conn = await asyncpg.connect(**_asyncpg_kwargs(make_url(TEST_DATABASE_URL).database))
    try:
        return [dict(row) for row in await conn.fetch(sql, *args)]
    finally:
        await conn.close()


@pytest.fixture(scope="session", autouse=True)
def test_database():
    asyncio.run(_ensure_test_database())


@pytest.fixture(autouse=True)
def classic_nine():
    """Grow the same nine clearings every day in tests (the pool's pick is tested on its own)."""
    from app.services import world_service

    world_service.pin_clearings(world_service.CLASSIC_NINE)
    yield
    world_service.pin_clearings(None)


@pytest.fixture
def redis_sync():
    """Sync Redis client on the test DB, flushed before each test."""
    r = redis.Redis.from_url(TEST_REDIS_URL, decode_responses=True)
    r.flushdb()
    yield r
    r.close()


@pytest.fixture
def client(redis_sync):
    """HTTP and WebSocket test client. Lifespan (table creation) runs for the duration of the context."""
    with TestClient(app) as c:
        asyncio.run(_truncate_tables())
        yield c


@pytest.fixture
def db_fetch(client):
    """db_fetch(sql, *args) -> rows as dicts, read straight from the test database."""

    def _db_fetch(sql: str, *args) -> list[dict]:
        return asyncio.run(_fetch(sql, *args))

    return _db_fetch


@pytest.fixture
def login(client):
    """login(email) -> access token (account is created on first login)."""

    def _login(email: str, password: str = "testpass123") -> str:
        resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert resp.status_code == 200, resp.text
        return resp.json()["access_token"]

    return _login


@pytest.fixture
def connect(client, login):
    """connect(email) -> websocket context manager for a logged-in user."""

    @contextlib.contextmanager
    def _connect(email: str):
        with client.websocket_connect("/ws") as ws:
            ws.send_json({"type": "auth", "token": login(email)})
            yield ws

    return _connect


@pytest.fixture
def instant_travel(monkeypatch):
    """Lift the walking-time floor between clearings (for tests about something else)."""
    from app.services import woods_service

    monkeypatch.setattr(woods_service, "min_travel_seconds", lambda from_room_id, to_room_id: 0.0)
    monkeypatch.setattr(woods_service, "min_travel_from_shore", lambda bearing, to_room_id: 0.0)


@pytest.fixture
def land_at(monkeypatch):
    """land_at(bearing): every woods visitor from now on lands at this bearing (radians)."""
    from app.services import woods_service

    def _land_at(bearing: float) -> None:
        monkeypatch.setattr(woods_service, "pick_landing", lambda taken, rng=None: bearing)

    return _land_at
