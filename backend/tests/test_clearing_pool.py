"""The pool of clearings: each day's woods take nine, picked from the seed the same way the client does."""
from app.services import woods_service, world_service

# Picked by the client (frontend/src/woods/map/rooms.js clearingsFor): both sides must agree exactly.
SAME_AS_THE_CLIENT = {
    "2026-12-10-a1b2c3": ["clearing_19", "clearing_1", "clearing_3", "clearing_6", "clearing_13", "clearing_12", "clearing_9", "clearing_11", "clearing_17"],
    "demo": ["clearing_22", "clearing_15", "clearing_9", "clearing_16", "clearing_8", "clearing_6", "clearing_2", "clearing_18", "clearing_20"],
    "2027-01-01-ffffff": ["clearing_4", "clearing_10", "clearing_19", "clearing_22", "clearing_12", "clearing_13", "clearing_9", "clearing_11", "clearing_5"],
}


def test_the_server_picks_the_same_nine_as_the_client():
    for seed, ids in SAME_AS_THE_CLIENT.items():
        assert world_service.pick_clearings(seed) == ids


def test_each_day_is_nine_different_clearings_from_the_pool():
    pool = {r["id"] for r in world_service.POOL}
    assert len(pool) == 22
    seen = set()
    for day in range(1, 29):
        ids = world_service.pick_clearings(f"2027-02-{day:02d}-abcdef")
        assert len(ids) == 9 and len(set(ids)) == 9 and set(ids) <= pool
        seen.update(ids)
    assert seen == pool  # over a month, every clearing comes up


def test_exits_join_grid_neighbours():
    rooms = world_service.rooms_for(world_service.pick_clearings("demo"))
    by_id = {r["id"]: r for r in rooms}
    middle = rooms[4]
    assert sorted(d for d, _ in middle["exits"]) == ["east", "north", "south", "west"]
    assert len(rooms[0]["exits"]) == 2  # a corner
    for room in rooms:
        for _, to in room["exits"]:
            assert any(back == room["id"] for _, back in by_id[to]["exits"]), "every path runs both ways"


def test_today_is_the_days_pick_and_other_pool_clearings_stay_known(monkeypatch):
    world_service.pin_clearings(None)
    monkeypatch.setattr(woods_service, "woods_seed", lambda now=None: "demo")
    today = [r["id"] for r in world_service.todays_rooms()]
    assert today == SAME_AS_THE_CLIENT["demo"]
    assert world_service.get_initial_room()["id"] == today[0]
    # a clearing not in today's woods (a page left open past midnight) is still known, with no exits
    elsewhere = next(r["id"] for r in world_service.POOL if r["id"] not in today)
    assert world_service.get_room(elsewhere)["exits"] == []
    assert world_service.get_room("clearing_99") is None
    # walking times come from today's cells
    a, b = today[0], today[8]
    assert woods_service.min_travel_seconds(a, b) > woods_service.min_travel_seconds(a, today[1])
