"""Threads in the Log over the wire: played together in Foxfire Clearing."""
from app.services import foxthreads
from app.ws import games
from tests.api.test_woods import woods_join, woods_join_into
from tests.helpers import recv


def state(ws, want=lambda s: True, limit: int = 120) -> dict:
    """The next foxfire game_state that satisfies want(state)."""
    for _ in range(limit):
        msg = recv(ws, "game_state")
        if msg["game"] == "foxfire" and want(msg):
            return msg
    raise AssertionError("no matching game state")


def open_log(ws) -> dict:
    ws.send_json({"type": "game", "game": "foxfire", "action": "open"})
    return state(ws)


def thread(s: dict, shade_id: str) -> dict:
    return next(t for t in s["threads"] if t["id"] == shade_id)


def test_it_is_played_in_foxfire_clearing(connect, instant_travel):
    with connect("elsewhere@test.example") as ws:
        woods_join_into(ws, "clearing_1")
        ws.send_json({"type": "game", "game": "foxfire", "action": "open"})
        assert recv(ws, "error")["code"] == "not_here"
    with connect("grower@test.example") as ws:
        hello, _ = woods_join_into(ws, games.FOXFIRE_ROOM)
        s = open_log(ws)
        assert s["role"] == "player" and s["you"] == hello["my_shade_id"]
        assert s["phase"] == "countdown"
        assert len(s["grid"]) == foxthreads.COLS * foxthreads.ROWS
        assert len(s["threads"]) == foxthreads.MIN_THREADS  # (wisps fill in)
        ws.send_json({"type": "game", "game": "foxfire", "action": "close"})


def test_shades_in_the_clearing_grow_through_the_same_log(connect, instant_travel, monkeypatch):
    monkeypatch.setattr(foxthreads, "COUNTDOWN", 0.2)
    with connect("thread-a@test.example") as a, connect("thread-b@test.example") as b:
        hello_a, _ = woods_join_into(a, games.FOXFIRE_ROOM)
        woods_join_into(b, games.FOXFIRE_ROOM)
        open_log(a)
        sb = open_log(b)
        assert sb["role"] == "player"
        assert {hello_a["my_shade_id"], sb["you"]} <= {t["id"] for t in sb["threads"]}
        # a turns; b sees a's thread go that way
        start = thread(sb, hello_a["my_shade_id"])
        a.send_json({"type": "game", "game": "foxfire", "action": "turn", "dir": "up"})
        turned = state(b, lambda s: thread(s, hello_a["my_shade_id"])["y"] < start["y"])
        assert thread(turned, hello_a["my_shade_id"])["dir"] == "up"
        a.send_json({"type": "game", "game": "foxfire", "action": "turn", "dir": "sideways"})
        assert recv(a, "error")["message"] == "Malformed message"


def test_a_newcomer_mid_round_watches_and_grows_in_the_next(connect, instant_travel, monkeypatch):
    monkeypatch.setattr(foxthreads, "COUNTDOWN", 0.1)
    with connect("first@test.example") as a, connect("second@test.example") as b:
        woods_join_into(a, games.FOXFIRE_ROOM)
        woods_join_into(b, games.FOXFIRE_ROOM)
        open_log(a)
        state(a, lambda s: s["phase"] == "growing")
        sb = open_log(b)
        assert sb["role"] == "watcher"
        assert sb["you"] not in {t["id"] for t in sb["threads"]}


def test_closing_the_game_leaves_the_log(connect, instant_travel):
    with connect("goer@test.example") as ws:
        woods_join_into(ws, games.FOXFIRE_ROOM)
        open_log(ws)
        assert games.FOXFIRE_ROOM in games._tables
        ws.send_json({"type": "game", "game": "foxfire", "action": "close"})
        ws.send_json({"type": "join", "woods": True})
        recv(ws, "welcome")
        assert games.FOXFIRE_ROOM not in games._tables
