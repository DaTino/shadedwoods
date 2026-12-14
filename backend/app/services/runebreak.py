"""Runebreak: the Stone Circle's game, simulated here so everyone in the circle sees the same round.

The white fire spits a spark that bounces around inside the ring of seven standing stones. Each
player holds a lantern on the rim, within their own arc of it (one player has the whole rim). Knock
the spark into the stones: each strike lights a rune. Light every rune to clear the level. Let the
spark out past the rim and it's lost; lose three and the game is over.

Pure and step-based (no I/O), so it's testable. frontend/src/woods/games/runebreak-sim.js mirrors it
for the offline demo; keep the two in step.

Coordinates: the circle's centre is (0, 0) and its rim is at radius 1. Angles are radians, measured
as atan2(y, x).
"""
from __future__ import annotations

import math
import random

TAU = 2 * math.pi
RIM = 1.0
SPARK_R = 0.03
STONES = 7
STONE_RING = 0.6
STONE_R = 0.1
LIVES = 3
PADDLE_HALF = 0.42  # half a lantern's reach along the rim (radians), when it has room
LATENCY_SLACK = 0.1  # extra reach, so a lantern that was there a moment ago still counts
COUNTDOWN = 3.0
RELAUNCH = 1.2
CLEARED = 2.5
OVER = 4.0
MAX_SPEEDUP = 1.3


def wrap(a: float) -> float:
    """An angle in [-pi, pi)."""
    return (a + math.pi) % TAU - math.pi


def stone_at(i: int) -> tuple[float, float]:
    a = -math.pi / 2 + i * TAU / STONES
    return math.cos(a) * STONE_RING, math.sin(a) * STONE_RING


def runes_for(level: int) -> int:
    return 2 if level < 3 else 3


def speed_for(level: int) -> float:
    return min(1.0, 0.5 + 0.08 * (level - 1))


class Runebreak:
    def __init__(self, rng: random.Random | None = None):
        self.rng = rng or random.Random()
        self.phase = "idle"  # idle | countdown | playing | relaunch | cleared | over
        self.timer = 0.0
        self.level = 0
        self.lives = LIVES
        self.score = 0
        self.lit = [0] * STONES
        self.sparks: list[list[float]] = []  # [x, y, vx, vy]
        self.players: dict[str, dict] = {}  # id -> {angle, start, width, half}
        self.order: list[str] = []

    # ---- rounds ----

    def start_game(self, ids: list[str]) -> None:
        self.level = 1
        self.score = 0
        self.lives = LIVES
        self._start_level(ids)

    def next_level(self, ids: list[str]) -> None:
        self.level += 1
        self._start_level(ids)

    def stop(self) -> None:
        self.phase = "idle"
        self.sparks = []
        self.players = {}
        self.order = []

    def _start_level(self, ids: list[str]) -> None:
        self.lit = [0] * STONES
        self.sparks = []
        self.set_players(ids)
        self.phase = "countdown"
        self.timer = COUNTDOWN

    def set_players(self, ids: list[str]) -> None:
        """Share the rim out: an equal arc each, in the order they joined. Keeps lanterns where they were."""
        n = len(ids)
        old = self.players
        self.order = list(ids)
        self.players = {}
        for k, pid in enumerate(ids):
            if n == 1:
                start, width = -math.pi, TAU
                half = PADDLE_HALF
            else:
                width = TAU / n
                start = -math.pi / 2 + k * width - width / 2
                half = min(PADDLE_HALF, width * 0.35)
            p = {"start": start, "width": width, "half": half, "angle": start + width / 2}
            if pid in old:
                p["angle"] = old[pid]["angle"]
            self.players[pid] = p
            self.set_paddle(pid, p["angle"])

    def set_paddle(self, pid: str, angle: float) -> None:
        p = self.players.get(pid)
        if p is None or not math.isfinite(angle):
            return
        if p["width"] >= TAU:
            p["angle"] = wrap(angle)
            return
        offset = (angle - p["start"]) % TAU
        offset = min(max(offset, p["half"]), p["width"] - p["half"])
        p["angle"] = wrap(p["start"] + offset)

    def owner_of(self, angle: float) -> str | None:
        n = len(self.order)
        if n == 0:
            return None
        if n == 1:
            return self.order[0]
        first = self.players[self.order[0]]
        k = int(((angle - first["start"]) % TAU) // first["width"])
        return self.order[min(k, n - 1)]

    # ---- time ----

    def step(self, dt: float) -> list[dict]:
        """Advance dt seconds. Returns what happened, for sounds and flashes."""
        events: list[dict] = []
        if self.phase in ("countdown", "relaunch"):
            self.timer -= dt
            if self.timer <= 0:
                self.phase = "playing"
                self._launch()
                events.append({"e": "launch"})
            return events
        if self.phase in ("cleared", "over"):
            self.timer -= dt  # the table moves things on once this runs out (the roster may change)
            return events
        if self.phase != "playing":
            return events
        for _ in range(2):
            self._move(dt / 2, events)
            if self.phase != "playing":
                break
        return events

    def _launch(self) -> None:
        a = self.rng.uniform(0, TAU)
        s = speed_for(self.level)
        self.sparks = [[0.0, 0.0, math.cos(a) * s, math.sin(a) * s]]

    def _move(self, dt: float, events: list[dict]) -> None:
        runes = runes_for(self.level)
        base = speed_for(self.level)
        for spark in list(self.sparks):
            spark[0] += spark[2] * dt
            spark[1] += spark[3] * dt
            x, y, vx, vy = spark
            # the stones
            for i in range(STONES):
                sx, sy = stone_at(i)
                dx, dy = x - sx, y - sy
                d = math.hypot(dx, dy)
                if d >= STONE_R + SPARK_R or d == 0 or dx * vx + dy * vy >= 0:
                    continue
                nx, ny = dx / d, dy / d
                dot = vx * nx + vy * ny
                vx, vy = vx - 2 * dot * nx, vy - 2 * dot * ny
                x, y = sx + nx * (STONE_R + SPARK_R), sy + ny * (STONE_R + SPARK_R)
                if self.lit[i] < runes:
                    self.lit[i] += 1
                    self.score += 10 * self.level
                    events.append({"e": "rune", "stone": i, "n": self.lit[i]})
                    if self.level >= 3 and len(self.sparks) == 1 and self.rng.random() < 0.15:
                        c, s = math.cos(0.6), math.sin(0.6)
                        self.sparks.append([x, y, vx * c - vy * s, vx * s + vy * c])
                        events.append({"e": "split"})
                else:
                    events.append({"e": "stone", "stone": i})
                break
            # the rim, and the lanterns on it
            r = math.hypot(x, y)
            if r >= RIM - SPARK_R and x * vx + y * vy > 0:
                angle = math.atan2(y, x)
                who = self.owner_of(angle)
                p = self.players.get(who) if who else None
                if p and abs(wrap(angle - p["angle"])) <= p["half"] + LATENCY_SLACK:
                    nx, ny = x / r, y / r
                    dot = vx * nx + vy * ny
                    vx, vy = vx - 2 * dot * nx, vy - 2 * dot * ny
                    # where it struck the lantern steers it: the edges send it off at an angle
                    off = max(-1.0, min(1.0, wrap(angle - p["angle"]) / p["half"]))
                    turn = -off * 0.45
                    c, s = math.cos(turn), math.sin(turn)
                    vx, vy = vx * c - vy * s, vx * s + vy * c
                    speed = min(math.hypot(vx, vy) * 1.02, base * MAX_SPEEDUP)
                    k = speed / (math.hypot(vx, vy) or 1)
                    vx, vy = vx * k, vy * k
                    if x * vx + y * vy >= 0:  # always back into the circle
                        vx, vy = -nx * speed, -ny * speed
                    x, y = nx * (RIM - SPARK_R), ny * (RIM - SPARK_R)
                    events.append({"e": "paddle", "who": who})
            spark[:] = [x, y, vx, vy]
            if math.hypot(x, y) > RIM + 0.1:
                self.sparks.remove(spark)
        if all(n >= runes for n in self.lit):
            self.score += 50 * self.level
            self.phase = "cleared"
            self.timer = CLEARED
            self.sparks = []
            events.append({"e": "cleared", "level": self.level})
        elif not self.sparks:
            self.lives -= 1
            events.append({"e": "lost", "lives": self.lives})
            if self.lives <= 0:
                self.phase = "over"
                self.timer = OVER
                events.append({"e": "over", "score": self.score})
            else:
                self.phase = "relaunch"
                self.timer = RELAUNCH

    def state(self) -> dict:
        return {
            "phase": self.phase,
            "timer": round(max(0.0, self.timer), 2),
            "level": self.level,
            "lives": self.lives,
            "score": self.score,
            "runes": runes_for(max(1, self.level)),
            "lit": list(self.lit),
            "sparks": [[round(s[0], 3), round(s[1], 3)] for s in self.sparks],
            "players": [
                {
                    "id": pid,
                    "angle": round(self.players[pid]["angle"], 3),
                    "half": round(self.players[pid]["half"], 3),
                    "start": round(self.players[pid]["start"], 3),
                    "width": round(self.players[pid]["width"], 3),
                }
                for pid in self.order
            ],
        }
