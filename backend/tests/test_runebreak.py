"""Runebreak's simulation: arcs on the rim, lanterns, stones and runes, lives, levels."""
import math
import random

import pytest

from app.services import runebreak as rb


def game(*ids: str) -> rb.Runebreak:
    sim = rb.Runebreak(random.Random(1))
    sim.start_game(list(ids))
    sim.step(rb.COUNTDOWN + 0.01)  # past the countdown: the fire has spat a spark
    assert sim.phase == "playing"
    return sim


def aim(sim: rb.Runebreak, x: float, y: float, angle: float, speed: float = 0.8) -> None:
    sim.sparks = [[x, y, math.cos(angle) * speed, math.sin(angle) * speed]]


def run(sim: rb.Runebreak, seconds: float) -> list[dict]:
    events = []
    t = 0.0
    while t < seconds and sim.phase == "playing":
        events += sim.step(1 / 30)
        t += 1 / 30
    return events


def test_one_player_has_the_whole_rim():
    sim = game("a")
    sim.set_paddle("a", 2.5)
    assert sim.players["a"]["angle"] == pytest.approx(2.5)
    assert sim.owner_of(-3.0) == "a"


def test_the_rim_is_shared_out_in_arcs_and_lanterns_stay_in_theirs():
    sim = game("a", "b", "c")
    widths = [p["width"] for p in sim.players.values()]
    assert sum(widths) == pytest.approx(rb.TAU)
    for pid, p in sim.players.items():
        mid = p["start"] + p["width"] / 2
        assert sim.owner_of(mid) == pid
        sim.set_paddle(pid, p["start"] - 1.0)  # try to leave the arc
        offset = (p["angle"] - p["start"]) % rb.TAU
        assert p["half"] - 1e-9 <= offset <= p["width"] - p["half"] + 1e-9


def test_a_lantern_sends_the_spark_back_in():
    sim = game("a")
    sim.set_paddle("a", 0.0)
    aim(sim, 0.8, 0.0, 0.0)
    events = run(sim, 0.5)
    assert any(e["e"] == "paddle" for e in events)
    x, y, vx, vy = sim.sparks[0]
    assert x * vx + y * vy < 0  # heading back into the circle


def test_a_spark_past_the_lanterns_is_lost_and_three_end_the_game():
    sim = game("a")
    for lives_left in (2, 1, 0):
        sim.set_paddle("a", math.pi)  # guarding the wrong side
        aim(sim, 0.8, 0.0, 0.0)
        events = run(sim, 1.0)
        assert {"e": "lost", "lives": lives_left} in events
        if lives_left:
            assert sim.phase == "relaunch"
            sim.step(rb.RELAUNCH + 0.01)
    assert sim.phase == "over"
    assert any(e["e"] == "over" for e in events)


def test_striking_a_stone_lights_a_rune_and_lighting_them_all_clears_the_level():
    sim = game("a")
    sx, sy = rb.stone_at(0)
    aim(sim, sx, sy + 0.25, -math.pi / 2)  # straight at the first stone
    events = run(sim, 0.4)
    assert {"e": "rune", "stone": 0, "n": 1} in events
    assert sim.lit[0] == 1 and sim.score == 10
    sim.lit = [rb.runes_for(1)] * rb.STONES
    sim.lit[3] = rb.runes_for(1) - 1
    sx, sy = rb.stone_at(3)
    aim(sim, sx + 0.25 * math.cos(1.0), sy + 0.25 * math.sin(1.0), 1.0 + math.pi)
    events = run(sim, 0.5)
    assert any(e["e"] == "cleared" for e in events)
    assert sim.phase == "cleared"


def test_later_levels_have_more_runes_and_a_quicker_spark():
    assert rb.runes_for(1) < rb.runes_for(3)
    assert rb.speed_for(1) < rb.speed_for(4) <= 1.0
