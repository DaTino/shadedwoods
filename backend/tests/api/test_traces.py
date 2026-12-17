"""Tonight's tallies and traces: anonymous, believable, and only for today's woods."""
import time

from app.services import traces_service


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_a_tally_adds_up_for_everyone(client, login):
    a = auth(login("leaf-a@test.example"))
    b = auth(login("leaf-b@test.example"))
    q = {"game": "goldenfall", "place": "clearing_7"}
    assert client.get("/api/v1/games/tally", params=q, headers=a).json()["count"] == 0
    assert client.post("/api/v1/games/tally", json={**q, "amount": 40}, headers=a).json()["count"] == 40
    assert client.post("/api/v1/games/tally", json={**q, "amount": 25}, headers=b).json()["count"] == 65
    assert client.get("/api/v1/games/tally", params=q, headers=b).json() == {**q, "count": 65}


def test_tallies_are_believable_and_slow(client, login):
    me = auth(login("leaf-c@test.example"))
    q = {"game": "fireflyjar", "place": "clearing_1"}
    assert client.post("/api/v1/games/tally", json={**q, "amount": 5000}, headers=me).status_code == 422
    assert client.post("/api/v1/games/tally", json={**q, "amount": 0}, headers=me).status_code == 422
    assert client.post("/api/v1/games/tally", json={"game": "moth", "place": "site_1", "amount": 3}, headers=me).status_code == 404
    assert client.post("/api/v1/games/tally", json={**q, "amount": 3}, headers=me).status_code == 200
    assert client.post("/api/v1/games/tally", json={**q, "amount": 3}, headers=me).status_code == 429


def test_lines_in_the_sky_are_only_counts(client, login):
    a = auth(login("star-a@test.example"))
    b = auth(login("star-b@test.example"))
    q = {"game": "stars", "place": "knoll"}
    assert client.post("/api/v1/games/traces", json={**q, "data": {"lines": [[3, 9], [9, 12]]}}, headers=a).status_code == 200
    assert client.post("/api/v1/games/traces", json={**q, "data": {"lines": [[9, 3]]}}, headers=b).status_code == 200
    found = {tuple(t["data"]["line"]): t["data"]["count"] for t in client.get("/api/v1/games/traces", params=q, headers=a).json()["traces"]}
    assert found == {(3, 9): 2, (9, 12): 1}  # the same line, drawn either way round, counts twice


def test_your_tallest_cairn_stands_and_is_known_to_you_alone(client, login):
    a = auth(login("cairn-a@test.example"))
    b = auth(login("cairn-b@test.example"))
    q = {"game": "cairn", "place": "cairn-3"}
    stone = [16, 6, 0.5, 123]
    assert client.post("/api/v1/games/traces", json={**q, "data": {"stones": [stone] * 5}}, headers=a).status_code == 200
    time.sleep(traces_service.GAP_SECONDS + 0.05)
    client.post("/api/v1/games/traces", json={**q, "data": {"stones": [stone] * 3}}, headers=a)  # shorter: kept the taller
    client.post("/api/v1/games/traces", json={**q, "data": {"stones": [stone] * 4}}, headers=b)
    seen_by_a = client.get("/api/v1/games/traces", params=q, headers=a).json()["traces"]
    assert sorted((len(t["data"]["stones"]), t["mine"]) for t in seen_by_a) == [(4, False), (5, True)]
    seen_by_b = client.get("/api/v1/games/traces", params=q, headers=b).json()["traces"]
    assert sorted((len(t["data"]["stones"]), t["mine"]) for t in seen_by_b) == [(4, True), (5, False)]
    assert all(set(t["data"]) == {"stones"} for t in seen_by_a)  # no owner, no time


def test_ghost_leaves_wait_an_hour(client, login, monkeypatch):
    me = auth(login("ghost@test.example"))
    q = {"game": "leafboats", "place": "bridge-2"}
    run = {"path": [[0, 0, 0], [1, 2, 0.5]], "time": 31.5, "leaf": "maple"}
    assert client.post("/api/v1/games/traces", json={**q, "data": run}, headers=me).status_code == 200
    assert client.get("/api/v1/games/traces", params=q, headers=me).json()["traces"] == []
    later = time.time() + traces_service.GHOST_AGE_SECONDS + 5
    monkeypatch.setattr(traces_service.time, "time", lambda: later)
    shown = client.get("/api/v1/games/traces", params=q, headers=me).json()["traces"]
    assert [t["data"] for t in shown] == [run]


def test_lanterns_on_the_lake(client, login):
    me = auth(login("rower@test.example"))
    q = {"game": "rowing", "place": "lake"}
    assert client.post("/api/v1/games/traces", json={**q, "data": {"bearing": 1.2, "out": 0.4}}, headers=me).status_code == 200
    assert [t["data"] for t in client.get("/api/v1/games/traces", params=q, headers=me).json()["traces"]] == [{"bearing": 1.2, "out": 0.4}]


def test_traces_must_be_believable(client, login):
    me = auth(login("liar@test.example"))
    bad = [
        {"game": "stars", "place": "knoll", "data": {"lines": [[1, 1]]}},
        {"game": "stars", "place": "knoll", "data": {"lines": [[1, 2]] * 41}},
        {"game": "cairn", "place": "cairn-1", "data": {"stones": [[999, 6, 0, 1]]}},
        {"game": "leafboats", "place": "bridge-1", "data": {"path": [[0, 0, 0]], "time": 3, "leaf": "oak"}},
        {"game": "rowing", "place": "lake", "data": {"bearing": "north", "out": 0.2}},
    ]
    for body in bad:
        assert client.post("/api/v1/games/traces", json=body, headers=me).status_code == 422, body
    assert client.post("/api/v1/games/traces", json={"game": "moth", "place": "site_1", "data": {}}, headers=me).status_code == 404
    assert client.get("/api/v1/games/traces", params={"game": "cairn", "place": "Bad Place"}, headers=me).status_code == 400


def test_new_games_are_scored(client, login):
    me = auth(login("arcade@test.example"))
    assert client.post("/api/v1/games/score", json={"game": "woodpile", "place": "site_3", "score": 900}, headers=me).json()["best"] == 900
    assert client.post("/api/v1/games/score", json={"game": "statues", "place": "site_4", "score": 99_999}, headers=me).status_code == 422


def test_the_woods_keep_seeds_acorns_and_ribbons(client, login):
    me = auth(login("keep@test.example"))
    gap = traces_service.GAP_SECONDS + 0.05
    seed = {"game": "milkweed", "place": "clearing_17"}
    assert client.post("/api/v1/games/traces", json={**seed, "data": {"d": 412}}, headers=me).status_code == 200
    time.sleep(gap)
    assert client.post("/api/v1/games/traces", json={**seed, "data": {"d": 9999}}, headers=me).status_code == 422
    assert client.get("/api/v1/games/traces", params=seed, headers=me).json()["traces"] == [{"data": {"d": 412}, "mine": False}]
    time.sleep(gap)
    acorns = {"game": "cache", "place": "site_3"}
    assert client.post("/api/v1/games/traces", json={**acorns, "data": {"spots": [[30, 40], [90.5, 100]]}}, headers=me).status_code == 200
    time.sleep(gap)
    assert client.post("/api/v1/games/traces", json={**acorns, "data": {"spots": [[30, 400]]}}, headers=me).status_code == 422
    time.sleep(gap)
    # dropped on a branch of day 3's tree
    assert client.post("/api/v1/games/traces", json={**acorns, "data": {"spots": [[64, 46, 3]]}}, headers=me).status_code == 200
    time.sleep(gap)
    assert client.post("/api/v1/games/traces", json={**acorns, "data": {"spots": [[64, 46, 0]]}}, headers=me).status_code == 422
    time.sleep(gap)
    assert client.post("/api/v1/games/traces", json={**acorns, "data": {"spots": [[64, 46, 2.5]]}}, headers=me).status_code == 422
    time.sleep(gap)
    ribbon = {"game": "ribbons", "place": "site_5"}
    assert client.post("/api/v1/games/traces", json={**ribbon, "data": {"b": 3, "u": 0.42, "c": 1}}, headers=me).status_code == 200
    time.sleep(gap)
    assert client.post("/api/v1/games/traces", json={**ribbon, "data": {"b": 3, "u": 0.42, "c": 1, "name": "me"}}, headers=me).status_code == 422
    well = {"game": "wishingwell", "place": "site_2"}
    assert client.post("/api/v1/games/tally", json={**well, "amount": 7}, headers=me).json()["count"] == 7
    time.sleep(gap)
    # (a deep run can bring back plenty of wishes, but not more than a round could)
    assert client.post("/api/v1/games/tally", json={**well, "amount": 120}, headers=me).json()["count"] == 127
    time.sleep(gap)
    assert client.post("/api/v1/games/tally", json={**well, "amount": 401}, headers=me).status_code == 422
