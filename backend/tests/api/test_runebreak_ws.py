"""Runebreak over the WebSocket: only in the Stone Circle; play now, or watch and join next round."""
import pytest

from app.services import runebreak as rb
from app.ws import games
from tests.api.test_woods import arrive, woods_join, woods_join_into
from tests.helpers import recv


@pytest.fixture
def quick_rounds(monkeypatch):
    monkeypatch.setattr(rb, "COUNTDOWN", 0.2)


def state(ws, **want) -> dict:
    """The next game_state matching all of want (skipping others)."""
    for _ in range(200):
        msg = recv(ws, "game_state")
        if all(msg.get(k) == v for k, v in want.items()):
            return msg
    raise AssertionError(f"no game_state with {want}")


def open_game(ws) -> None:
    ws.send_json({"type": "game", "game": "runebreak", "action": "open"})


def test_runebreak_is_only_played_in_the_stone_circle(connect, instant_travel):
    with connect("elsewhere@test.example") as ws:
        woods_join_into(ws, "clearing_2")
        open_game(ws)
        assert recv(ws, "error")["code"] == "not_here"


def test_you_play_and_the_round_begins(connect, instant_travel, quick_rounds):
    with connect("rune-solo@test.example") as ws:
        hello, _ = woods_join_into(ws, "clearing_4")
        open_game(ws)
        first = state(ws)
        assert first["role"] == "player"
        assert first["you"] == hello["my_shade_id"]
        assert [p["id"] for p in first["players"]] == [hello["my_shade_id"]]
        assert first["lives"] == rb.LIVES and first["level"] == 1
        playing = state(ws, phase="playing")
        assert len(playing["sparks"]) == 1


def test_two_join_before_the_round_and_share_the_rim(connect, instant_travel, monkeypatch):
    monkeypatch.setattr(rb, "COUNTDOWN", 30.0)  # stay in the countdown
    with connect("rune-a@test.example") as a, connect("rune-b@test.example") as b:
        woods_join_into(a, "clearing_4")
        woods_join_into(b, "clearing_4")
        open_game(a)
        state(a)
        open_game(b)
        both = state(b, role="player")
        assert len(both["players"]) == 2
        assert sum(p["width"] for p in both["players"]) == pytest.approx(rb.TAU, abs=1e-2)


def test_newcomers_watch_the_round_and_join_the_next(connect, instant_travel, quick_rounds):
    with connect("rune-first@test.example") as a, connect("rune-late@test.example") as b:
        woods_join_into(a, "clearing_4")
        late, _ = woods_join_into(b, "clearing_4")
        open_game(a)
        state(a, phase="playing")
        open_game(b)
        watching = state(b)
        assert watching["role"] == "watcher"
        assert late["my_shade_id"] not in [p["id"] for p in watching["players"]]
        # the round ends (here: the game is lost), and the watcher is in the next one
        table = games._tables[games.RUNEBREAK_ROOM]
        table.sim.lives = 1
        table.sim.sparks = [[0.98, 0.0, 1.0, 0.0]]
        table.sim.players[next(iter(table.sim.players))]["angle"] = 3.0
        joined = state(b, role="player")
        assert late["my_shade_id"] in [p["id"] for p in joined["players"]]


def test_walking_out_of_the_circle_leaves_the_game(connect, instant_travel, quick_rounds):
    with connect("rune-leaver@test.example") as ws:
        woods_join_into(ws, "clearing_4")
        open_game(ws)
        state(ws)
        ws.send_json({"type": "depart"})
        recv(ws, "departed")
        assert games.RUNEBREAK_ROOM not in games._tables
