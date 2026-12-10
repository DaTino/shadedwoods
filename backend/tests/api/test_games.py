"""Tonight's best at each place: anonymous, believable, and only for today's woods."""
import time


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_tonights_best_starts_empty_and_keeps_the_highest(client, login):
    me = auth(login("skipper@test.example"))
    other = auth(login("other-skipper@test.example"))
    q = {"game": "skipping", "place": "beach-3"}
    assert client.get("/api/v1/games/best", params=q, headers=me).json()["best"] is None
    assert client.post("/api/v1/games/score", json={**q, "score": 9}, headers=me).json()["best"] == 9
    assert client.post("/api/v1/games/score", json={**q, "score": 4}, headers=other).json()["best"] == 9
    time.sleep(1.05)
    assert client.post("/api/v1/games/score", json={**q, "score": 14}, headers=me).json()["best"] == 14
    best = client.get("/api/v1/games/best", params=q, headers=other).json()
    assert best == {"game": "skipping", "place": "beach-3", "best": 14}  # a number, nothing else


def test_places_are_kept_apart(client, login):
    me = auth(login("two-beaches@test.example"))
    client.post("/api/v1/games/score", json={"game": "moth", "place": "site_4", "score": 120}, headers=me)
    assert client.get("/api/v1/games/best", params={"game": "moth", "place": "site_5"}, headers=me).json()["best"] is None


def test_unbelievable_scores_and_unknown_games_are_refused(client, login):
    me = auth(login("cheater@test.example"))
    assert client.post("/api/v1/games/score", json={"game": "skipping", "place": "beach-1", "score": 5000}, headers=me).status_code == 422
    assert client.post("/api/v1/games/score", json={"game": "chess", "place": "beach-1", "score": 1}, headers=me).status_code == 404
    # Runebreak's scores are kept by the server, which runs its rounds
    assert client.post("/api/v1/games/score", json={"game": "runebreak", "place": "clearing_4", "score": 1}, headers=me).status_code == 404
    assert client.post("/api/v1/games/score", json={"game": "moth", "place": "Not A Place!", "score": 1}, headers=me).status_code == 400


def test_scores_can_only_come_so_fast(client, login):
    me = auth(login("hammer@test.example"))
    q = {"game": "moth", "place": "site_1"}
    assert client.post("/api/v1/games/score", json={**q, "score": 10}, headers=me).status_code == 200
    assert client.post("/api/v1/games/score", json={**q, "score": 11}, headers=me).status_code == 429


def test_you_must_be_signed_in(client):
    assert client.get("/api/v1/games/best", params={"game": "moth", "place": "site_1"}).status_code == 401
