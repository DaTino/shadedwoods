"""The woods: the daily seed, landing by boat, the walking-time floor, depart/arrive, resume, occupancy."""
import math
from datetime import datetime, timezone

import pytest

from app.core.config import settings
from app.services import woods_service, world_service
from app.ws import handlers
from tests.helpers import presence_ids, recv


def woods_join(ws, resume: str | None = None) -> tuple[dict, dict]:
    """Join as a woods client: returns (welcome, where) where `where` is a room_snapshot or departed."""
    ws.send_json({"type": "join", "woods": True, **({"resume": resume} if resume else {})})
    hello = recv(ws, "welcome")
    for _ in range(20):
        msg = ws.receive_json()
        if msg["type"] in ("room_snapshot", "departed"):
            return hello, msg
    raise AssertionError("no whereabouts after welcome")


def woods_join_into(ws, room_id: str = "clearing_1") -> tuple[dict, dict]:
    """Land, then walk (instantly: use with instant_travel) into a clearing."""
    hello, _ = woods_join(ws)
    return hello, arrive(ws, room_id)


def depart(ws) -> dict:
    ws.send_json({"type": "depart"})
    return recv(ws, "departed")


def arrive(ws, room_id: str) -> dict:
    """Returns the room_snapshot, or the error if the arrival was refused."""
    ws.send_json({"type": "arrive", "room_id": room_id})
    for _ in range(20):
        msg = ws.receive_json()
        if msg["type"] in ("room_snapshot", "error"):
            return msg
    raise AssertionError("no answer to arrive")


# ---- the seed ----

def test_seed_is_shared_for_a_day_and_regrows_at_central_midnight():
    evening = woods_service.woods_seed(datetime(2026, 12, 3, 23, 0, tzinfo=timezone.utc))  # 5 pm Central
    late = woods_service.woods_seed(datetime(2026, 12, 4, 5, 30, tzinfo=timezone.utc))  # 11:30 pm Central
    after = woods_service.woods_seed(datetime(2026, 12, 4, 6, 30, tzinfo=timezone.utc))  # 12:30 am Central
    assert evening == late
    assert evening.startswith("2026-12-03-")
    assert after.startswith("2026-12-04-") and after != late


def test_seed_cannot_be_grown_without_the_secret(monkeypatch):
    when = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
    ours = woods_service.woods_seed(when)
    monkeypatch.setattr(settings, "secret_key", "someone-else")
    assert woods_service.woods_seed(when) != ours


# ---- the walking-time floor ----

def test_travel_floor_grows_with_distance():
    floor = woods_service.min_travel_seconds
    assert floor("clearing_1", "clearing_1") == 0
    near = floor("clearing_1", "clearing_2")
    diagonal = floor("clearing_1", "clearing_5")
    across = floor("clearing_1", "clearing_9")
    assert 3 < near < diagonal < across
    assert floor("clearing_2", "clearing_1") == near
    assert floor("clearing_3", "clearing_7") == across
    assert floor(None, "clearing_9") == woods_service.FRESH_TRAVEL_SECONDS
    # the client checks the same numbers (frontend/src/woods/travel.test.js)
    assert near == pytest.approx(4.4625)
    assert across == pytest.approx(20.5729, abs=1e-3)


def test_walking_up_from_the_shore_takes_time_too():
    east = 0.0  # landing on the east shore
    near = woods_service.min_travel_from_shore(east, "clearing_6")  # the middle of the east side
    far = woods_service.min_travel_from_shore(east, "clearing_4")  # the middle of the west side
    assert 0 <= near < far
    assert far > 15
    # never longer than the shortest possible walk (it lands somewhere along that bearing)
    for room in ("clearing_1", "clearing_3", "clearing_5", "clearing_9"):
        assert woods_service.min_travel_from_shore(east, room) <= woods_service.min_travel_from_shore(math.pi, room) + 30


def test_landings_spread_round_the_island():
    import random

    rng = random.Random(7)
    taken: list[float] = []
    for _ in range(8):
        taken.append(woods_service.pick_landing(taken, rng))
    gaps = [abs(math.remainder(a - b, 2 * math.pi)) for i, a in enumerate(taken) for b in taken[i + 1 :]]
    assert all(0 <= t < 2 * math.pi for t in taken)
    assert min(gaps) > 0.2  # nobody lands on top of anyone


# ---- landing by boat ----

def test_woods_join_lands_you_on_the_shore_by_your_boat(connect):
    with connect("newcomer@test.example") as ws:
        hello, where = woods_join(ws)
        assert hello["woods_seed"] == woods_service.woods_seed()
        assert hello["my_shade_id"] and " " in hello["my_name"]
        assert len(hello["resume_token"]) > 16
        assert set(hello["occupancy"]) == {f"clearing_{i}" for i in range(1, 10)}
        assert where == {"type": "departed", "from_room_id": None}  # in no clearing: on the beach
        boat = hello["my_boat"]
        assert 0 <= boat["bearing"] < 2 * math.pi
        assert hello["boats"] == [boat]


def test_you_see_other_visitors_boats_come_and_go(connect):
    with connect("first-ashore@test.example") as a:
        first, _ = woods_join(a)
        with connect("second-ashore@test.example") as b:
            second, _ = woods_join(b)
            assert {x["id"] for x in second["boats"]} == {first["my_boat"]["id"], second["my_boat"]["id"]}
            update = recv(a, "boats")
            assert len(update["boats"]) == 2
        # b has gone, and its boat with it
        assert recv(a, "boats")["boats"] == [first["my_boat"]]


def test_boats_are_anonymous(connect):
    with connect("anon-a@test.example") as a, connect("anon-b@test.example") as b:
        woods_join(a)
        hello, _ = woods_join(b)
        for boat in hello["boats"]:
            assert set(boat) == {"id", "bearing"}
            assert boat["id"] not in (hello["my_shade_id"],)


def test_classic_clients_have_no_boat(connect):
    with connect("rower@test.example") as a, connect("walker@test.example") as b:
        hello, _ = woods_join(a)
        b.send_json({"type": "join"})
        recv(b, "room_snapshot")
        a.send_json({"type": "join", "woods": True})
        assert recv(a, "welcome")["boats"] == [hello["my_boat"]]


def test_walking_in_from_the_boat_takes_time(connect, land_at):
    land_at(0.0)  # the east shore
    with connect("eager@test.example") as ws:
        woods_join(ws)
        err = arrive(ws, "clearing_4")  # the west side of the island
        assert err["code"] == "too_soon"
        assert err["retry_after"] > 10


# ---- depart / arrive ----

def test_departing_leaves_the_clearing(connect, instant_travel):
    with connect("stays@test.example") as a, connect("wanders@test.example") as b:
        _, here = woods_join_into(a)
        woods_join_into(b)
        recv(a, "presence_update")  # b arrived
        assert depart(b) == {"type": "departed", "from_room_id": "clearing_1"}
        assert presence_ids(recv(a, "presence_update")) == [here["my_shade_id"]]


def test_nobody_hears_you_on_the_paths(connect):
    with connect("mumbler@test.example") as ws:
        woods_join(ws)  # on the beach
        ws.send_json({"type": "say", "text": "hello?"})
        assert recv(ws, "error")["code"] == "message_rejected"


def test_arriving_sooner_than_anyone_could_walk_is_refused(connect, monkeypatch):
    with connect("teleporter@test.example") as ws:
        monkeypatch.setattr(woods_service, "min_travel_from_shore", lambda bearing, room: 0.0)
        woods_join(ws)
        assert arrive(ws, "clearing_1")["room_id"] == "clearing_1"
        depart(ws)
        err = arrive(ws, "clearing_9")
        assert err["code"] == "too_soon"
        assert err["room_id"] == "clearing_9"
        assert err["retry_after"] > 10


def test_arriving_after_the_walk(connect, instant_travel):
    with connect("walker@test.example") as ws:
        woods_join_into(ws, "clearing_1")
        depart(ws)
        snapshot = arrive(ws, "clearing_5")
        assert snapshot["type"] == "room_snapshot" and snapshot["room_id"] == "clearing_5"


def test_stepping_back_into_the_same_clearing_is_immediate(connect, monkeypatch):
    with connect("dithers@test.example") as ws:
        monkeypatch.setattr(woods_service, "min_travel_from_shore", lambda bearing, room: 0.0)
        woods_join_into(ws, "clearing_1")
        depart(ws)
        assert arrive(ws, "clearing_1")["room_id"] == "clearing_1"


def test_arriving_while_in_a_clearing_needs_a_departure(connect, instant_travel):
    with connect("skipper@test.example") as ws:
        woods_join_into(ws, "clearing_1")
        assert arrive(ws, "clearing_2")["code"] == "not_travelling"


def test_a_full_clearing_turns_you_away(connect, monkeypatch, instant_travel):
    room = dict(world_service.ROOM_BY_ID["clearing_2"])
    room["capacity"] = 1
    monkeypatch.setitem(world_service.ROOM_BY_ID, "clearing_2", room)
    with connect("first-in@test.example") as a, connect("too-late@test.example") as b:
        woods_join(a)
        assert arrive(a, "clearing_2")["room_id"] == "clearing_2"
        woods_join(b)
        assert arrive(b, "clearing_2")["code"] == "clearing_full"


# ---- resuming after a dropped connection ----

def test_resume_puts_you_back_in_your_clearing(connect, instant_travel):
    with connect("blip@test.example") as ws:
        hello, _ = woods_join_into(ws, "clearing_3")
    with connect("blip@test.example") as ws:
        again, where = woods_join(ws, resume=hello["resume_token"])
        assert where["type"] == "room_snapshot" and where["room_id"] == "clearing_3"
        assert again["my_boat"]["bearing"] == hello["my_boat"]["bearing"]  # your boat is where you left it
    with connect("blip@test.example") as ws:
        _, where = woods_join(ws, resume=hello["resume_token"])  # used up: a fresh landing
        assert where == {"type": "departed", "from_room_id": None}


def test_resume_on_the_paths_keeps_the_walk_honest(connect, land_at):
    land_at(0.0)
    with connect("midwalk@test.example") as ws:
        hello, _ = woods_join(ws)
    land_at(math.pi)  # a fresh landing would be on the far side; a resumed one isn't
    with connect("midwalk@test.example") as ws:
        again, where = woods_join(ws, resume=hello["resume_token"])
        assert where == {"type": "departed", "from_room_id": None}
        assert again["my_boat"]["bearing"] == 0.0
        assert arrive(ws, "clearing_4")["code"] == "too_soon"  # the reconnect didn't restart the walk


def test_resume_token_only_works_for_its_own_account(connect, instant_travel):
    with connect("owner@test.example") as ws:
        hello, _ = woods_join_into(ws, "clearing_6")
    with connect("thief@test.example") as ws:
        _, where = woods_join(ws, resume=hello["resume_token"])
        assert where == {"type": "departed", "from_room_id": None}


# ---- occupancy ----

def test_occupancy_reaches_woods_clients_only(connect, monkeypatch):
    monkeypatch.setattr(handlers, "OCCUPANCY_BATCH_SECONDS", 0)
    with connect("woodsy@test.example") as a, connect("classic@test.example") as b:
        woods_join(a)  # on the beach, in no clearing
        b.send_json({"type": "join"})
        recv(b, "room_snapshot")
        for _ in range(20):
            update = recv(a, "occupancy")
            if update["rooms"]["clearing_1"] == 1:
                break
        else:
            pytest.fail("occupancy never showed the classic shade")
        assert sum(update["rooms"].values()) == 1
        b.send_json({"type": "say", "text": "just checking"})
        seen = []
        while True:
            msg = b.receive_json()
            seen.append(msg["type"])
            if msg["type"] == "message":
                break
        assert "occupancy" not in seen
