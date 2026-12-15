"""The road: lanterns, who sees whom out between the clearings, greetings, and reports from the road."""
from datetime import datetime, timedelta, timezone

import pytest

from app.services import woods_service
from app.ws import road
from tests.api.test_reports import auth
from tests.api.test_woods import depart, woods_join, woods_join_into
from tests.helpers import recv

# clearing_1's cell is the top-left one: centred at (75, 75)
NEAR_CLEARING_1 = (100.0, 75.0)


def traveller(shade_id: str, x: float, z: float, lantern: bool = True, account: str | None = None, edge: bool = False) -> dict:
    """A connection on the road, as app.ws.state keeps it, standing at (x, z) for the last few seconds."""
    trail = [(t, x, z, edge) for t in (90.0, 95.0, 97.0, 99.0)]
    return {
        "shade_id": shade_id,
        "name": f"Shade {shade_id}",
        "account_id": account or f"acct-{shade_id}",
        "woods": True,
        "room_id": None,
        "lantern": lantern,
        "pos": (x, z),
        "trail": trail,
        "met": {},
        "blocked": {},
        "wobble": (0.0, 0.0, 0.0, 0.0),
    }


def near_ids(viewer: dict, others: list[dict], now: float = 100.0) -> list[str]:
    near, _ = road.view_for(viewer, [viewer, *others], now)
    return [n["shade_id"] for n in near]


# ---- who sees whom ----

def test_raised_lanterns_see_each_other_by_name():
    a, b = traveller("a", 100, 100), traveller("b", 160, 100)
    near, far = road.view_for(a, [a, b], 100.0)
    assert near == [{"shade_id": "b", "name": "Shade b", "x": 160, "z": 100}]
    assert far == []  # seen properly, so not as a faint light too
    assert near_ids(b, [a]) == ["a"]


def test_a_lowered_lantern_hides_you_and_shows_you_no_one_up_close():
    raised, lowered = traveller("up", 100, 100), traveller("down", 110, 100, lantern=False)
    assert near_ids(raised, [lowered]) == []
    assert near_ids(lowered, [raised]) == []
    # nor as a faint light, this close
    assert road.view_for(raised, [raised, lowered], 100.0)[1] == []
    assert road.view_for(lowered, [lowered, raised], 100.0)[1] == []


def test_raised_lanterns_out_of_sight_range_are_not_sent():
    a, b = traveller("a", 0, 0), traveller("b", road.SEE_RANGE + 1, 0)
    assert near_ids(a, [b]) == []


def test_distant_lights_are_faint_late_and_never_close():
    viewer = traveller("v", 100, 100, lantern=False)
    walker = traveller("w", 180, 100)
    walker["trail"] = [(96.0, 180, 100, False), (97.4, 190, 100, False), (99.9, 200, 100, False)]
    _, far = road.view_for(viewer, [viewer, walker], 100.0)
    assert len(far) == 1
    light = far[0]
    assert set(light) == {"x", "z"}  # unnamed, and nothing to tell one light from another
    assert light["x"] == pytest.approx(190, abs=road.FAR_JITTER + 0.1)  # where it was 2.5 s ago, not now
    assert light["z"] == pytest.approx(100, abs=road.FAR_JITTER + 0.1)

    close = traveller("c", 120, 100)
    far_away = traveller("f", 100 + road.FAR_MAX + 20, 100)
    assert road.view_for(viewer, [viewer, close, far_away], 100.0)[1] == []


def test_just_set_off_or_by_a_glade_shows_no_distant_light():
    viewer = traveller("v", 100, 100, lantern=False)
    fresh = traveller("fresh", 180, 100)
    fresh["trail"] = [(99.0, 180, 100, False)]  # on the road for a second: not long enough to show
    by_glade = traveller("glade", 100, 180, edge=True)
    assert road.view_for(viewer, [viewer, fresh, by_glade], 100.0)[1] == []


def test_blocks_hide_people_from_each_other_both_ways():
    a, b = traveller("a", 100, 100), traveller("b", 120, 100)
    a["blocked"] = {"b": b["account_id"]}
    assert near_ids(a, [b]) == []
    assert near_ids(b, [a]) == []  # the blocked one can't see the blocker either
    far_b = traveller("b", 200, 100)
    a["blocked"] = {"b": far_b["account_id"]}
    assert road.view_for(a, [a, far_b], 100.0)[1] == []


# ---- where you are ----

def on_the_road(trip: dict) -> dict:
    conn = traveller("me", 0, 0)
    conn.update(pos=None, pos_at=None, trail=[], trip=trip)
    return conn


def test_a_walk_starts_where_it_could_have():
    now = datetime.now(timezone.utc)
    conn = on_the_road({"from": "clearing_1", "at": now})
    assert not road.report_where(conn, 300, 300, False, now=10.0)  # across the island, the moment you left
    assert road.report_where(conn, *NEAR_CLEARING_1, False, now=10.0)

    # ...unless you've had time to walk there
    later = on_the_road({"from": "clearing_1", "at": now - timedelta(seconds=40)})
    assert road.report_where(later, 300, 300, False, now=10.0)


def test_a_walk_from_the_boat_starts_on_its_beach():
    gap = woods_service.distance_from_trip_start
    half = woods_service.GRID * woods_service.CELL / 2
    # landed at bearing 0: the beach is due east of the island's middle
    assert gap(None, 0.0, half + 230, half) == pytest.approx(0)
    assert gap(None, 0.0, half - 230, half) > 400
    assert gap(None, None, 0, 0) is None  # nowhere known: anything goes
    now = datetime.now(timezone.utc)
    conn = on_the_road({"from": None, "at": now, "landing": 0.0})
    assert not road.report_where(conn, half - 230, half, False, now=10.0)
    assert road.report_where(conn, half + 220, half + 3, False, now=10.0)


def test_nobody_walks_faster_than_running():
    conn = on_the_road({"from": "clearing_1", "at": datetime.now(timezone.utc)})
    assert road.report_where(conn, *NEAR_CLEARING_1, False, now=10.0)
    assert road.report_where(conn, NEAR_CLEARING_1[0] + 200, NEAR_CLEARING_1[1], False, now=11.0)
    x, z = conn["pos"]
    allowed = woods_service.RUN_SPEED * road.SPEED_SLACK + road.STEP_ALLOWANCE
    assert x == pytest.approx(NEAR_CLEARING_1[0] + allowed) and z == NEAR_CLEARING_1[1]  # pulled back


def test_positions_are_only_for_the_road():
    conn = on_the_road({"from": "clearing_1", "at": datetime.now(timezone.utc)})
    conn["room_id"] = "clearing_1"
    assert not road.report_where(conn, *NEAR_CLEARING_1, False, now=10.0)
    assert conn["pos"] is None


# ---- over the wire ----

def out_on_the_road(ws, at=NEAR_CLEARING_1) -> dict:
    """Land, walk into clearing_1 and out again, and say where you're standing. Returns the welcome."""
    hello, _ = woods_join_into(ws, "clearing_1")
    depart(ws)
    ws.send_json({"type": "where", "x": at[0], "z": at[1]})
    return hello


def drain_until(ws, msg_type: str) -> list[dict]:
    """Everything received up to and including the next msg_type."""
    seen = []
    for _ in range(60):
        seen.append(ws.receive_json())
        if seen[-1]["type"] == msg_type:
            return seen
    raise AssertionError(f"no {msg_type} message received")


def road_update(ws, want) -> dict:
    """The next road update that satisfies want(update)."""
    for _ in range(40):
        update = recv(ws, "road")
        if want(update):
            return update
    raise AssertionError("no matching road update")


def test_a_woods_welcome_says_your_lantern_is_raised(connect):
    with connect("lit@test.example") as ws:
        hello, _ = woods_join(ws)
        assert hello["lantern"] == {"raised": True, "relight_in": 0}


def test_two_wanderers_see_each_other_on_the_road(connect, instant_travel):
    with connect("rover-a@test.example") as a, connect("rover-b@test.example") as b:
        hello_a = out_on_the_road(a)
        hello_b = out_on_the_road(b, (NEAR_CLEARING_1[0] + 10, NEAR_CLEARING_1[1]))
        seen = road_update(a, lambda u: u["near"])
        assert seen["near"] == [{"shade_id": hello_b["my_shade_id"], "name": hello_b["my_name"], "x": 110.0, "z": 75.0}]
        assert road_update(b, lambda u: u["near"])["near"][0]["shade_id"] == hello_a["my_shade_id"]

        # b lowers its lantern: it goes out for a at once
        b.send_json({"type": "lantern", "raised": False})
        assert recv(b, "lantern")["raised"] is False
        assert road_update(a, lambda u: not u["near"])["far"] == []  # (too close to show as a faint light)


def test_walking_into_a_clearing_leaves_the_road(connect, instant_travel):
    with connect("stay@test.example") as a, connect("go@test.example") as b:
        out_on_the_road(a)
        out_on_the_road(b, (NEAR_CLEARING_1[0] + 10, NEAR_CLEARING_1[1]))
        road_update(a, lambda u: u["near"])
        b.send_json({"type": "arrive", "room_id": "clearing_1"})
        recv(b, "room_snapshot")
        assert road_update(a, lambda u: not u["near"])


def test_a_lowered_lantern_waits_before_it_can_be_raised(connect, monkeypatch):
    with connect("dim@test.example") as ws:
        woods_join(ws)
        ws.send_json({"type": "lantern", "raised": False})
        lowered = recv(ws, "lantern")
        assert lowered["raised"] is False and lowered["relight_in"] == pytest.approx(road.RELIGHT_SECONDS, abs=0.5)
        ws.send_json({"type": "lantern", "raised": True})
        still = recv(ws, "lantern")
        assert still["raised"] is False and still["relight_in"] > 0
        monkeypatch.setattr(road, "RELIGHT_SECONDS", 0.0)
        ws.send_json({"type": "lantern", "raised": True})
        assert recv(ws, "lantern") == {"type": "lantern", "raised": True, "relight_in": 0}


def test_a_lowered_lantern_stays_lowered_after_a_dropped_connection(connect):
    with connect("hush@test.example") as ws:
        hello, _ = woods_join(ws)
        ws.send_json({"type": "lantern", "raised": False})
        recv(ws, "lantern")
    with connect("hush@test.example") as ws:
        again, _ = woods_join(ws, resume=hello["resume_token"])
        assert again["lantern"]["raised"] is False and again["lantern"]["relight_in"] > 0


def test_greetings_reach_raised_lanterns_close_by(connect, instant_travel):
    with (
        connect("greeter@test.example") as a,
        connect("friend@test.example") as b,
        connect("hidden@test.example") as c,
    ):
        hello_a = out_on_the_road(a)
        out_on_the_road(b, (NEAR_CLEARING_1[0] + 10, NEAR_CLEARING_1[1]))
        out_on_the_road(c, (NEAR_CLEARING_1[0] + 5, NEAR_CLEARING_1[1] + 5))
        c.send_json({"type": "lantern", "raised": False})
        recv(c, "lantern")
        road_update(a, lambda u: u["near"])  # everyone's placed

        a.send_json({"type": "greet", "phrase": road.INVITE, "room_id": "clearing_3"})
        got = recv(b, "greeting")
        assert got == {
            "type": "greeting",
            "shade_id": hello_a["my_shade_id"],
            "name": hello_a["my_name"],
            "phrase": road.INVITE,
            "room_id": "clearing_3",
        }
        # the lowered lantern heard nothing (its next reply comes before any greeting would)
        c.send_json({"type": "lantern", "raised": False})
        assert "greeting" not in [m["type"] for m in drain_until(c, "lantern")]

        # one greeting every few seconds
        a.send_json({"type": "greet", "phrase": 0})
        assert recv(a, "error")["code"] == "greet_too_soon"


def test_greetings_carry_no_words_and_name_only_real_clearings(connect, instant_travel, monkeypatch):
    monkeypatch.setattr(road, "GREET_GAP_SECONDS", 0.0)
    with connect("inviter@test.example") as a, connect("invited@test.example") as b:
        out_on_the_road(a)
        out_on_the_road(b, (NEAR_CLEARING_1[0] + 10, NEAR_CLEARING_1[1]))
        road_update(a, lambda u: u["near"])
        a.send_json({"type": "greet", "phrase": road.INVITE, "room_id": "nowhere"})
        assert "room_id" not in recv(b, "greeting")
        a.send_json({"type": "greet", "phrase": 2, "room_id": "clearing_3"})  # only the invitation names one
        assert "room_id" not in recv(b, "greeting")
        a.send_json({"type": "greet", "phrase": 9})
        assert recv(a, "error")["message"] == "Malformed message"
        a.send_json({"type": "greet", "phrase": 1, "text": "anything at all"})
        assert "text" not in recv(b, "greeting")


def test_no_greetings_in_a_clearing_or_with_your_lantern_down(connect, instant_travel):
    with connect("sitter@test.example") as ws:
        woods_join_into(ws, "clearing_1")
        ws.send_json({"type": "greet", "phrase": 0})
        assert recv(ws, "error")["code"] == "greet_refused"
        depart(ws)
        ws.send_json({"type": "where", "x": NEAR_CLEARING_1[0], "z": NEAR_CLEARING_1[1]})
        ws.send_json({"type": "lantern", "raised": False})
        recv(ws, "lantern")
        ws.send_json({"type": "greet", "phrase": 0})
        refused = recv(ws, "error")
        assert refused["code"] == "greet_refused" and "lantern" in refused["message"]


def test_you_can_report_someone_you_met_on_the_road(client, connect, login, instant_travel):
    def report(email: str, shade_id: str):
        return client.post(
            "/api/v1/reports",
            json={"shade_id": shade_id, "room_id": road.ROAD_ROOM_ID, "reason": "harassment"},
            headers=auth(login(email)),
        )

    with connect("walker@test.example") as a, connect("pest@test.example") as b:
        out_on_the_road(a)
        hello_b = out_on_the_road(b, (NEAR_CLEARING_1[0] + 10, NEAR_CLEARING_1[1]))
        road_update(a, lambda u: u["near"])
        assert report("walker@test.example", hello_b["my_shade_id"]).status_code == 201
        # someone who never met them out there can't
        assert report("stranger@test.example", hello_b["my_shade_id"]).status_code == 409


def test_seeing_someone_far_off_is_not_meeting_them():
    a, b = traveller("a", 100, 100), traveller("b", 100 + road.GREET_RANGE + 40, 100)
    road.view_for(a, [a, b], 100.0)
    assert "b" not in a["met"]
    c = traveller("c", 110, 100)
    road.view_for(a, [a, c], 100.0)
    assert a["met"]["c"] == 100.0
