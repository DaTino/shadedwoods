"""Report API tests: auth, what gets stored, and who can report whom."""
import json

import pytest

from app.services import moderation_service
from tests.helpers import join, say


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def account_id(client, token: str) -> str:
    return client.get("/api/v1/auth/me", headers=auth(token)).json()["id"]


@pytest.fixture
def report(client, login):
    """report(email, shade_id, room_id, reason="spam") -> response, as that user."""

    def _report(email: str, shade_id: str, room_id: str = "clearing_1", reason: str = "spam"):
        return client.post(
            "/api/v1/reports",
            json={"shade_id": shade_id, "room_id": room_id, "reason": reason},
            headers=auth(login(email)),
        )

    return _report


def test_report_requires_auth(client):
    resp = client.post("/api/v1/reports", json={"shade_id": "abc", "room_id": "clearing_1", "reason": "spam"})
    assert resp.status_code == 401
    resp = client.post(
        "/api/v1/reports",
        json={"shade_id": "abc", "room_id": "clearing_1", "reason": "spam"},
        headers=auth("not-a-jwt"),
    )
    assert resp.status_code == 401


def test_report_stores_minimal_record(client, connect, login, report, db_fetch):
    with connect("witness@test.example") as a, connect("spammer@test.example") as b:
        join(a)
        target = join(b)
        say(b, "buy my moss")
        say(a, "no thanks")  # the reporter's own words are not part of the excerpt
        say(b, "cheap moss, cheap")

        resp = report("witness@test.example", target["my_shade_id"])
        assert resp.status_code == 201, resp.text
        body = resp.json()
        assert set(body) == {"id", "created_at"}  # nothing about who was reported

    rows = db_fetch("SELECT * FROM reports")
    assert len(rows) == 1
    row = rows[0]
    assert row["id"] == body["id"]
    assert row["reporter_account_id"] == account_id(client, login("witness@test.example"))
    assert row["reported_account_id"] == account_id(client, login("spammer@test.example"))
    assert row["room_id"] == "clearing_1"
    assert row["reason"] == "spam"
    assert row["created_at"] is not None
    excerpt = json.loads(row["excerpt"])
    assert [m["text"] for m in excerpt] == ["buy my moss", "cheap moss, cheap"]
    assert all(set(m) == {"text", "ts"} for m in excerpt)


def test_report_shade_that_just_left(connect, report, db_fetch):
    """Someone can say something awful and walk off; their words still resolve to them for a while."""
    with connect("stayed@test.example") as a:
        join(a)
        with connect("hit-and-run@test.example") as b:
            target = join(b)
            say(b, "something awful")
        resp = report("stayed@test.example", target["my_shade_id"], reason="harassment")
        assert resp.status_code == 201, resp.text
    assert db_fetch("SELECT reason FROM reports") == [{"reason": "harassment"}]


def test_report_requires_reporter_in_that_clearing(connect, report):
    with connect("elsewhere@test.example") as a, connect("target@test.example") as b:
        join(a)
        target = join(b)
        resp = report("elsewhere@test.example", target["my_shade_id"], room_id="clearing_2")
        assert resp.status_code == 409


def test_report_requires_being_in_the_woods(connect, report):
    with connect("present@test.example") as b:
        target = join(b)
        resp = report("absent@test.example", target["my_shade_id"])
        assert resp.status_code == 409


def test_report_unknown_shade(connect, report):
    with connect("looker@test.example") as a:
        join(a)
        assert report("looker@test.example", "ghost123").status_code == 404


def test_cannot_report_yourself(connect, report):
    with connect("twin@test.example") as a, connect("twin@test.example") as a2:
        join(a)
        other_tab = join(a2)
        assert report("twin@test.example", other_tab["my_shade_id"]).status_code == 400


def test_report_reason_must_be_a_behaviour(connect, report):
    with connect("opinions@test.example") as a, connect("contrarian@test.example") as b:
        join(a)
        target = join(b)
        assert report("opinions@test.example", target["my_shade_id"], reason="disagree").status_code == 422


def test_repeat_report_is_not_stored_twice(connect, report, db_fetch):
    with connect("insistent@test.example") as a, connect("reported@test.example") as b:
        join(a)
        target = join(b)
        first = report("insistent@test.example", target["my_shade_id"])
        again = report("insistent@test.example", target["my_shade_id"], reason="harassment")
        assert first.status_code == 201
        assert again.status_code == 200
        assert again.json()["id"] == first.json()["id"]
    assert len(db_fetch("SELECT id FROM reports")) == 1


def test_report_rate_limit(connect, report, monkeypatch):
    monkeypatch.setattr(moderation_service, "REPORTS_PER_HOUR", 1)
    with connect("busy@test.example") as a, connect("one@test.example") as b, connect("two@test.example") as c:
        join(a)
        first, second = join(b), join(c)
        assert report("busy@test.example", first["my_shade_id"]).status_code == 201
        assert report("busy@test.example", second["my_shade_id"]).status_code == 429
