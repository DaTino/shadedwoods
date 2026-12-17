"""Threads in the Log's rules (Foxfire Clearing): pure, step by step."""
import random

from app.services import foxthreads
from app.services.foxthreads import COLS, STEP, Threads


def grow(t: Threads, steps: int = 1) -> list[dict]:
    """Run a round on a few steps (past the countdown first, if need be)."""
    events: list[dict] = []
    if t.phase == "countdown":
        events += t.step(foxthreads.COUNTDOWN + 0.001)
    for _ in range(steps):
        events += t.step(STEP)
    return events


def plain_log(t: Threads) -> None:
    """No knots or damp: just rotten wood (and where the threads already are)."""
    t.grid = [ch if ch.isdigit() else "." for ch in t.grid]


def test_wisps_fill_in_when_there_are_too_few_players():
    t = Threads(random.Random(1))
    t.start_game(["me"])
    assert list(t.threads) == ["me", "wisp-1", "wisp-2"]
    t.start_game(["a", "b", "c", "d"])
    assert list(t.threads) == ["a", "b", "c", "d"]


def test_the_log_has_knots_and_damp_patches_clear_of_the_starts():
    t = Threads(random.Random(2))
    t.start_game(["me"])
    assert t.grid.count("k") >= 8
    assert 1 <= t.grid.count("d") <= 6
    for x, y, _ in foxthreads.STARTS:
        for dx in range(-3, 4):
            for dy in range(-2, 3):
                assert t.at(x + dx, y + dy) not in ("k", "d")


def test_a_thread_grows_a_cell_a_step_and_the_wood_it_passes_glows_as_its_own():
    t = Threads(random.Random(3))
    t.start_game(["me", "you"])
    plain_log(t)
    me = t.threads["me"]
    x, y = me["x"], me["y"]
    grow(t, 3)
    assert (me["x"], me["y"]) == (x + 3, y)  # it starts facing right
    assert me["len"] == 4
    assert all(t.at(x + k, y) == "0" for k in range(4))


def test_turning_never_straight_back_and_a_second_turn_waits_behind_the_first():
    t = Threads(random.Random(4))
    t.start_game(["me", "you"])
    plain_log(t)
    assert not t.turn("me", "left")  # straight back
    assert not t.turn("me", "right")  # already that way
    assert t.turn("me", "up")
    assert t.turn("me", "left")  # (after the up)
    assert not t.turn("me", "down")  # only two can wait
    me = t.threads["me"]
    x, y = me["x"], me["y"]
    grow(t, 2)
    assert (me["x"], me["y"]) == (x - 1, y - 1)
    assert not t.turn("someone else", "up")


def test_growing_into_the_edge_a_knot_or_anyones_glow_stops_a_thread():
    t = Threads(random.Random(5))
    t.start_game(["me", "you", "them"])
    plain_log(t)
    me = t.threads["me"]
    t._set(me["x"] + 1, me["y"], "k")
    events = grow(t)
    assert not me["alive"]
    assert any(e["e"] == "stop" and e["who"] == "me" for e in events)
    # anyone's glow, your own too
    you = t.threads["you"]
    t._set(you["x"] - 1, you["y"], "2")
    grow(t)
    assert not you["alive"]


def test_two_threads_into_the_same_cell_both_stop():
    t = Threads(random.Random(6))
    t.start_game(["a", "b", "c"])
    plain_log(t)
    a, b = t.threads["a"], t.threads["b"]
    # face each other across one empty cell
    a.update(x=10, y=8, dir="right")
    b.update(x=12, y=8, dir="left")
    grow(t)
    assert not a["alive"] and not b["alive"]


def test_a_damp_patch_sends_a_thread_on_twice_as_fast_for_a_while():
    t = Threads(random.Random(7))
    t.start_game(["me", "you"])
    plain_log(t)
    me = t.threads["me"]
    t._set(me["x"] + 1, me["y"], "d")
    x = me["x"]
    events = grow(t)
    assert any(e["e"] == "damp" for e in events)
    grow(t, foxthreads.BURST)
    assert me["x"] == x + 1 + 2 * foxthreads.BURST


def test_the_last_thread_growing_takes_the_round_and_scores_more():
    t = Threads(random.Random(8))
    t.start_game(["me", "you", "them"])
    plain_log(t)
    for pid in ("you", "them"):
        th = t.threads[pid]
        dx, dy = foxthreads.DIRS[th["dir"]]
        t._set(th["x"] + dx, th["y"] + dy, "k")
    events = grow(t)
    over = next(e for e in events if e["e"] == "over")
    assert over["winner"] == "me"
    me = t.threads["me"]
    assert over["scores"] == {"me": me["len"] + foxthreads.WIN, "you": 1, "them": 1}
    assert t.phase == "over"


def test_wisps_do_not_score():
    t = Threads(random.Random(8))
    t.start_game(["me"])
    t.threads["me"]["alive"] = False
    events = grow(t, 300)
    over = next(e for e in events if e["e"] == "over")
    assert set(over["scores"]) == {"me"}


def test_wisps_steer_clear_and_last_a_while():
    t = Threads(random.Random(9))
    t.start_game([])
    lengths = []
    for _ in range(20):
        t.start_game([])
        grow(t, 400)
        lengths.append(max(th["len"] for th in t.threads.values()))
    assert sum(lengths) / len(lengths) > 40


def test_joining_in_the_countdown_keeps_the_log_and_takes_a_wisps_place():
    t = Threads(random.Random(10))
    t.start_game(["me"])
    knots = [i for i, ch in enumerate(t.grid) if ch == "k"]
    t.set_players(["me", "friend"])
    assert list(t.threads) == ["me", "friend", "wisp-1"]
    assert [i for i, ch in enumerate(t.grid) if ch == "k"] == knots
    assert t.phase == "countdown"


def test_a_player_who_leaves_mid_round_just_stops():
    t = Threads(random.Random(11))
    t.start_game(["me", "friend"])
    grow(t, 2)
    t.set_players(["me"])
    assert not t.threads["friend"]["alive"]


def test_the_state_carries_the_whole_log():
    t = Threads(random.Random(12))
    t.start_game(["me"])
    s = t.state()
    assert len(s["grid"]) == COLS * foxthreads.ROWS
    assert {th["id"] for th in s["threads"]} == {"me", "wisp-1", "wisp-2"}
    assert next(th for th in s["threads"] if th["id"] == "wisp-1")["wisp"] is True
