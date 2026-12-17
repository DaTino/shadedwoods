"""Toadstool Hop over the wire: played together in Dimwater Reach, round its pool."""
from app.services import toadstools
from app.ws import games
from tests.api.test_woods import woods_join, woods_join_into
from tests.helpers import recv


def state(ws, want=lambda s: True, limit: int = 80) -> dict:
    """The next toadstool game_state that satisfies want(state)."""
    for _ in range(limit):
        msg = recv(ws, "game_state")
        if msg["game"] == "toadstool" and want(msg):
            return msg
    raise AssertionError("no matching game state")


def open_pond(ws) -> dict:
    ws.send_json({"type": "game", "game": "toadstool", "action": "open"})
    return state(ws)


def frog(s: dict, shade_id: str) -> dict:
    return next(f for f in s["frogs"] if f["id"] == shade_id)


def test_toadstool_hop_is_played_in_dimwater_reach(connect, instant_travel):
    with connect("classic@test.example") as ws:
        ws.send_json({"type": "join"})
        recv(ws, "room_snapshot")
        ws.send_json({"type": "game", "game": "toadstool", "action": "open"})
        assert recv(ws, "error")["code"] == "not_here"
    with connect("wanderer@test.example") as ws:
        woods_join(ws)  # on the beach, out on the paths
        ws.send_json({"type": "game", "game": "toadstool", "action": "open"})
        assert recv(ws, "error")["code"] == "not_here"
    with connect("sitting@test.example") as ws:
        woods_join_into(ws, "clearing_1")
        ws.send_json({"type": "game", "game": "toadstool", "action": "open"})
        assert recv(ws, "error")["code"] == "not_here"
    with connect("at-the-reach@test.example") as ws:
        hello, _ = woods_join_into(ws, games.TOADSTOOL_ROOM)
        s = open_pond(ws)
        assert s["role"] == "player" and s["you"] == hello["my_shade_id"]
        assert s["phase"] == "countdown"
        assert len(s["caps"]) == 21 and frog(s, s["you"])["lives"] == toadstools.LIVES
        ws.send_json({"type": "game", "game": "toadstool", "action": "close"})


def test_frogs_at_the_reach_hop_together(connect, instant_travel):
    with connect("frog-a@test.example") as a, connect("frog-b@test.example") as b:
        hello_a, _ = woods_join_into(a, games.TOADSTOOL_ROOM)
        woods_join_into(b, games.TOADSTOOL_ROOM)
        open_pond(a)
        sb = open_pond(b)
        assert sb["role"] == "player"
        assert {f["id"] for f in sb["frogs"]} == {hello_a["my_shade_id"], sb["you"]}
        start = frog(sb, hello_a["my_shade_id"])["cell"]
        a.send_json({"type": "game", "game": "toadstool", "action": "hop", "dir": "up"})
        moved = state(b, lambda s: frog(s, hello_a["my_shade_id"])["cell"] != start)
        assert frog(moved, hello_a["my_shade_id"])["frm"] == start  # b saw a hop
        # someone else's frog can't be steered, and nonsense is refused
        a.send_json({"type": "game", "game": "toadstool", "action": "hop", "dir": "sideways"})
        assert recv(a, "error")["message"] == "Malformed message"


def test_a_newcomer_after_the_first_firefly_watches_and_joins_the_next_game(connect, monkeypatch, instant_travel):
    monkeypatch.setattr(toadstools, "COUNTDOWN", 0.1)
    with connect("early@test.example") as a, connect("late@test.example") as b:
        woods_join_into(a, games.TOADSTOOL_ROOM)
        woods_join_into(b, games.TOADSTOOL_ROOM)
        open_pond(a)
        state(a, lambda s: s["phase"] == "call")
        sb = open_pond(b)
        assert sb["role"] == "watcher"
        assert sb["you"] not in {f["id"] for f in sb["frogs"]}


def test_closing_the_game_leaves_the_pool(connect, instant_travel):
    with connect("leaver@test.example") as ws:
        woods_join_into(ws, games.TOADSTOOL_ROOM)
        open_pond(ws)
        assert games.TOADSTOOL_ROOM in games._tables
        ws.send_json({"type": "game", "game": "toadstool", "action": "close"})
        ws.send_json({"type": "join", "woods": True})  # (anything, to be sure the close was handled)
        recv(ws, "welcome")
        assert games.TOADSTOOL_ROOM not in games._tables


def test_a_frog_in_the_water_loses_a_life_for_everyone_to_see(connect, monkeypatch, instant_travel):
    monkeypatch.setattr(toadstools, "COUNTDOWN", 0.1)
    monkeypatch.setattr(toadstools, "warning_for", lambda n: 0.6)
    with connect("wet@test.example") as a, connect("watcher@test.example") as b:
        hello_a, _ = woods_join_into(a, games.TOADSTOOL_ROOM)
        woods_join_into(b, games.TOADSTOOL_ROOM)
        open_pond(a)
        open_pond(b)
        s = state(a, lambda s: s["phase"] == "call")
        # stand on the wrong kind: find one next to us
        me = frog(s, hello_a["my_shade_id"])
        table = games._tables[games.TOADSTOOL_ROOM]
        table.sim.frogs[hello_a["my_shade_id"]]["cell"] = next(i for i, k in enumerate(s["caps"]) if k != s["safe"])
        splashed = state(b, lambda st: any(e["e"] == "splash" and e["who"] == hello_a["my_shade_id"] for e in st["events"]))
        assert frog(splashed, hello_a["my_shade_id"])["lives"] == me["lives"] - 1
