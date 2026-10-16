"""Auth API tests: login, me, logout."""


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
