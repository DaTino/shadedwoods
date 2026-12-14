"""Auth API tests: login, me, logout."""
import pytest

from app import manage
from app.core.config import settings
from app.db.session import AsyncSessionLocal, async_engine
from app.services import attempts


def test_login_creates_account_and_returns_token(client):
    """First login with new email creates account and returns access token."""
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "newuser@test.example", "password": "testpass123"},
    )
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data.get("token_type") == "bearer"
    assert len(data["access_token"]) > 0


def test_login_wrong_password_returns_401(client, login):
    """Existing email with the wrong password is rejected with a readable detail."""
    login("wrongpw@test.example", "right-password")
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "wrongpw@test.example", "password": "nope"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password"


def test_login_email_is_case_insensitive(client, login):
    """Logging in with different email casing reaches the same account."""
    token_a = login("Case@Test.example", "samepass")
    token_b = login("case@test.example", "samepass")
    me_a = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_a}"}).json()
    me_b = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_b}"}).json()
    assert me_a["id"] == me_b["id"]
    assert me_a["email"] == "case@test.example"


def test_me_requires_auth(client):
    """GET /api/v1/auth/me without token returns 403 (no credentials) or 401."""
    response = client.get("/api/v1/auth/me")
    assert response.status_code in (401, 403)


def test_me_with_valid_token_returns_user(client):
    """Login then GET /api/v1/auth/me with Bearer token returns user."""
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "meuser@test.example", "password": "secret456"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "meuser@test.example"
    assert "id" in data


def test_logout_returns_ok(client):
    """POST /api/v1/auth/logout returns 200."""
    response = client.post("/api/v1/auth/logout")
    assert response.status_code == 200
    assert response.json() == {"message": "OK"}


# ---- invites ----


@pytest.fixture
def invite(monkeypatch):
    monkeypatch.setattr(settings, "invite_code", "Follow-The-Lanterns")
    return "Follow-The-Lanterns"


def signup(client, email, password="testpass123", code=""):
    return client.post("/api/v1/auth/signup", json={"email": email, "password": password, "invite": code})


def test_the_gate_says_whether_an_invite_is_needed(client, monkeypatch):
    assert client.get("/api/v1/auth/entry").json() == {"invite_only": False}
    monkeypatch.setattr(settings, "invite_code", "Follow-The-Lanterns")
    assert client.get("/api/v1/auth/entry").json() == {"invite_only": True}


def test_invite_only_needs_the_code(client, invite, db_fetch):
    assert signup(client, "new@test.example").status_code == 403
    assert signup(client, "new@test.example", code="let-me-in-please").status_code == 403
    assert db_fetch("SELECT * FROM accounts") == []
    made = signup(client, "new@test.example", code=f" {invite.lower()} ")  # capitals and spaces don't matter
    assert made.status_code == 201
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {made.json()['access_token']}"})
    assert me.json()["email"] == "new@test.example"
    assert signup(client, "NEW@test.example", code=invite).status_code == 409


def test_invite_only_login_never_creates_an_account_or_says_who_has_one(client, login, invite, db_fetch):
    signup(client, "here@test.example", code=invite)
    wrong = client.post("/api/v1/auth/login", json={"email": "here@test.example", "password": "not-this-one"})
    nobody = client.post("/api/v1/auth/login", json={"email": "nobody@test.example", "password": "not-this-one"})
    assert (wrong.status_code, wrong.json()) == (nobody.status_code, nobody.json()) == (401, {"detail": "Invalid email or password"})
    assert len(db_fetch("SELECT * FROM accounts")) == 1
    assert login("here@test.example")


def test_new_passwords_must_be_long_enough(client, invite):
    short = signup(client, "short@test.example", password="seven77", code=invite)
    assert short.status_code == 422
    assert "8 characters" in short.json()["detail"]


# ---- guessing ----


def test_guessing_a_password_is_cut_short(client, login):
    login("target@test.example")
    tries = [client.post("/api/v1/auth/login", json={"email": "target@test.example", "password": f"guess-{n}"}) for n in range(attempts.PER_EMAIL + 1)]
    assert [t.status_code for t in tries] == [401] * attempts.PER_EMAIL + [429]
    assert int(tries[-1].headers["Retry-After"]) > 0
    # even the right password waits now
    assert client.post("/api/v1/auth/login", json={"email": "target@test.example", "password": "testpass123"}).status_code == 429


def test_getting_it_right_clears_the_count(client, login):
    login("clumsy@test.example")
    for _ in range(3):
        for n in range(attempts.PER_EMAIL - 1):
            client.post("/api/v1/auth/login", json={"email": "clumsy@test.example", "password": f"oops-{n}"})
        assert login("clumsy@test.example")


def test_guessing_invites_is_cut_short_by_address(client, invite, monkeypatch):
    monkeypatch.setattr(settings, "client_ip_header", "X-Real-IP")
    monkeypatch.setattr(attempts, "PER_ADDRESS", 5)

    def guess(n, address):
        body = {"email": f"g{n}@test.example", "password": "testpass123", "invite": f"guess-{n}"}
        return client.post("/api/v1/auth/signup", json=body, headers={"X-Real-IP": address}).status_code

    assert [guess(n, "203.0.113.5") for n in range(6)] == [403] * 5 + [429]
    assert guess(7, "203.0.113.6") == 403  # someone else is not held up


def test_attempt_counts_keep_no_emails_or_addresses(client, redis_sync):
    client.post("/api/v1/auth/login", json={"email": "private@test.example", "password": "x"})
    keys = redis_sync.keys("attempts:*")
    assert len(keys) == 2 and not any("private" in k or "testclient" in k for k in keys)
    assert all(0 < redis_sync.ttl(k) <= attempts.WINDOW_SECONDS for k in keys)


# ---- looking after accounts ----


def test_a_forgotten_password_can_be_replaced(client, login):
    login("forgot@test.example")

    async def reset(email, password):
        try:
            async with AsyncSessionLocal() as db:
                return await manage.reset_password(db, email, password)
        finally:
            await async_engine.dispose()

    with pytest.raises(ValueError, match="No account"):
        client.portal.call(reset, "nobody@test.example", "a-new-password")
    with pytest.raises(ValueError, match="8 characters"):
        client.portal.call(reset, "forgot@test.example", "short")
    client.portal.call(reset, "Forgot@test.example", "a-new-password")
    assert client.post("/api/v1/auth/login", json={"email": "forgot@test.example", "password": "testpass123"}).status_code == 401
    assert login("forgot@test.example", "a-new-password")
