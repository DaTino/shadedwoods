"""Toadstool Hop's rules: the toadstools, hopping, the firefly, the sinking, and the frogs' scores."""
import random
from collections import Counter

import pytest

from app.services import toadstools as T


def pond(ids=("a",), seed=1) -> T.Toadstools:
    p = T.Toadstools(random.Random(seed))
    p.start_game(list(ids))
    return p


def run(p: T.Toadstools, seconds: float, dt: float = 0.05) -> list[dict]:
    events = []
    for _ in range(round(seconds / dt)):
        events += p.step(dt)
    return events


def until(p: T.Toadstools, phase: str, limit: float = 30) -> list[dict]:
    events = []
    t = 0.0
    while p.phase != phase and t < limit:
        events += p.step(0.05)
        t += 0.05
    assert p.phase == phase, f"never reached {phase}"
    return events


def cell_of_kind(p: T.Toadstools, kind: str, other_than: bool = False) -> int:
    return next(i for i, k in enumerate(p.caps) if (k != kind if other_than else k == kind))


def test_twenty_one_toadstools_of_four_kinds_in_a_square_with_no_corners():
    assert len(T.CELLS) == 21
    for corner in [(0, 0), (4, 0), (0, 4), (4, 4)]:
        assert corner not in T.INDEX
    p = pond()
    counts = Counter(p.caps)
    assert set(counts) == set(T.kinds_for(1)) == {"red", "brown", "violet", "pale"}
    assert sorted(counts.values()) == [5, 5, 5, 6]


def test_frogs_start_on_their_own_toadstools_from_the_middle_out():
    p = pond(ids=("a", "b", "c"))
    cells = [f["cell"] for f in p.frogs.values()]
    assert len(set(cells)) == 3
    assert p.frogs["a"]["cell"] == T.INDEX[(2, 2)]
    assert all(f["lives"] == T.LIVES for f in p.frogs.values())


def test_a_frog_hops_one_neighbour_at_a_time_and_only_onto_a_toadstool():
    p = pond()
    f = p.frogs["a"]
    assert p.hop("a", "up")
    assert T.CELLS[f["cell"]] == (2, 1)
    assert not p.hop("a", "up"), "still in the air"
    run(p, 0.25)
    assert p.hop("a", "left") and T.CELLS[f["cell"]] == (1, 1)
    run(p, 0.25)
    assert p.hop("a", "left") and T.CELLS[f["cell"]] == (0, 1), "the edge's middle rows are toadstools"
    run(p, 0.25)
    f["cell"] = T.INDEX[(1, 0)]
    assert not p.hop("a", "left"), "the corner is open water"
    assert not p.hop("a", "up"), "off the edge of the ring"
    assert not p.hop("a", "sideways")


def test_the_firefly_lands_after_the_countdown_and_the_warning_gets_shorter():
    p = pond()
    events = until(p, "call")
    assert events[-1]["e"] == "call" and events[-1]["kind"] in T.KINDS and events[-1]["round"] == 1
    assert p.safe == events[-1]["kind"]
    assert [T.warning_for(n) for n in (1, 2, 11, 21, 30)] == pytest.approx([3.0, 2.9, 2.0, 1.0, 1.0])


def test_the_other_kinds_sink_taking_their_frogs_with_them():
    p = pond(ids=("dry", "wet"))
    until(p, "call")
    p.frogs["dry"]["cell"] = cell_of_kind(p, p.safe)
    p.frogs["wet"]["cell"] = cell_of_kind(p, p.safe, other_than=True)
    events = until(p, "under")
    assert all(p.sunk[i] == (k != p.safe) for i, k in enumerate(p.caps))
    assert {"e": "splash", "who": "wet", "cell": p.frogs["wet"]["cell"]} in events
    assert p.frogs["wet"]["lives"] == T.LIVES - 1 and p.frogs["wet"]["swim"]
    assert p.frogs["dry"]["score"] == 1 and p.frogs["wet"]["score"] == 0
    assert not p.hop("dry", "left") or not p.sunk[p.frogs["dry"]["cell"]], "no hopping onto a sunk toadstool"


def test_after_the_sinking_they_come_back_as_other_kinds_and_the_swimmers_climb_out():
    p = pond(ids=("wet",))
    until(p, "call")
    safe = p.safe
    stayed = [i for i, k in enumerate(p.caps) if k == safe]
    p.frogs["wet"]["cell"] = cell_of_kind(p, safe, other_than=True)
    until(p, "under")
    until(p, "rise")
    f = p.frogs["wet"]
    assert not f["swim"] and f["cell"] in stayed, "onto a toadstool that stayed up"
    assert not any(p.sunk)
    assert all(p.caps[i] == safe for i in stayed)
    counts = Counter(p.caps)
    assert set(counts) == set(T.kinds_for(1)) and max(counts.values()) - min(counts.values()) <= 2, "the kinds stay about even"


def test_new_kinds_come_up_as_the_rounds_go_on_a_fifth_at_6_a_sixth_at_12_a_seventh_at_20():
    assert [len(T.kinds_for(n)) for n in (1, 5, 6, 11, 12, 19, 20, 40)] == [4, 4, 5, 5, 6, 6, 7, 7]
    p = pond(ids=("dry",))
    seen = {}
    news = []
    while p.round < 21:
        # (keep the frog dry: onto the safe kind as each firefly lands)
        for e in until(p, "call"):
            if e["e"] == "new":
                news.append((e["kind"], e["round"]))
        p.frogs["dry"]["cell"] = cell_of_kind(p, p.safe)
        events = until(p, "rise")
        news += [(e["kind"], e["round"]) for e in events if e["e"] == "new"]
        seen[p.round + 1] = Counter(p.caps)
    assert news == [("gold", 6), ("blue", 12), ("green", 20)]
    for n, counts in seen.items():
        assert set(counts) == set(T.kinds_for(n)), f"round {n}: {sorted(counts)}"
        assert max(counts.values()) - min(counts.values()) <= 3, f"round {n}: about even, {counts}"  # (the kind that stayed up keeps its caps)


def test_three_splashes_and_a_frog_is_out_and_when_all_are_out_the_game_is_over():
    p = pond(ids=("a",))
    for n in range(T.LIVES):
        until(p, "call")
        p.frogs["a"]["cell"] = cell_of_kind(p, p.safe, other_than=True)
        p.frogs["a"]["hop"] = 0
        events = until(p, "under") if n < T.LIVES - 1 else until(p, "over")
    assert {"e": "out", "who": "a", "score": 0} in events
    assert events[-1]["e"] == "over" and events[-1]["scores"] == {}
    assert not p.frogs["a"]["alive"]
    assert not p.hop("a", "up")


def test_the_last_round_rests_the_ring_with_the_survivors_scores():
    p = pond(ids=("a",))
    events = []
    for _ in range(T.MAX_ROUNDS):
        until(p, "call", limit=60)
        p.frogs["a"]["cell"] = cell_of_kind(p, p.safe)
        events = until(p, "rise", limit=60)
    events = until(p, "over")
    over = events[-1]
    assert over["e"] == "over" and over["rested"] and over["scores"] == {"a": T.MAX_ROUNDS}


def test_frogs_join_before_the_first_firefly_and_can_leave_any_time():
    p = pond(ids=("a",))
    p.set_players(["a", "b"])
    assert set(p.frogs) == {"a", "b"} and p.frogs["a"]["cell"] != p.frogs["b"]["cell"]
    p.set_players(["b"])
    assert set(p.frogs) == {"b"}


def test_the_state_says_everything_a_player_needs_to_draw():
    p = pond(ids=("a",))
    until(p, "call")
    s = p.state()
    assert s["phase"] == "call" and s["safe"] in T.KINDS and s["warning"] == pytest.approx(3.0)
    assert len(s["caps"]) == len(s["sunk"]) == 21
    assert s["frogs"][0]["id"] == "a" and s["frogs"][0]["lives"] == T.LIVES
