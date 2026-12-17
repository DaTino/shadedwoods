"""Toadstool Hop: Dimwater Reach's game, run here so everyone in the clearing hops the same rounds.

Toadstools stand in the Reach's shallow, still pool: twenty-one on a 5x5 grid (its corners are
open water), each one of four kinds to begin with, and each kind its own colour and pattern. Every
round a firefly lands on one kind, and a moment later every other kind sinks under the water. Each
player is a frog, hopping from toadstool to toadstool, one neighbour at a time; a frog still on one
that sinks goes in with it. Three splashes and you're out. Each sinking you stay dry through scores
a point. The warning gets shorter every round, the toadstools that sank come back up as other kinds
(so you can't learn where to stand), and new kinds come up as the rounds go on: a fifth at round 6,
a sixth at 12, a seventh at 20, so fewer stay up each time and the dash to one is longer.

Pure and step-based (no I/O), so it's testable. frontend/src/woods/games/toadstool-sim.js mirrors it
for the arcade and the offline demo; keep the two in step.

Cells are numbered across the grid, row by row, skipping the four corners (CELLS[i] is (col, row)).
"""
from __future__ import annotations

import random

KINDS = ("red", "brown", "violet", "pale", "gold", "blue", "green")
NEW_KIND_AT = (6, 12, 20)  # the rounds a fifth, sixth and seventh kind come up for
SIZE = 5
CELLS = [(c, r) for r in range(SIZE) for c in range(SIZE) if not (c in (0, SIZE - 1) and r in (0, SIZE - 1))]
INDEX = {cell: i for i, cell in enumerate(CELLS)}
DIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
# where frogs start, the middle first
START = [INDEX[c] for c in [(2, 2), (1, 2), (3, 2), (2, 1), (2, 3), (1, 1), (3, 1), (1, 3), (3, 3), (2, 0), (2, 4), (0, 2), (4, 2)]]
LIVES = 3
COUNTDOWN = 3.0
UNDER = 1.4  # how long the wrong kinds stay under
RISE = 0.9  # from their coming back up to the next firefly
OVER = 4.0
HOP = 0.2  # seconds in the air
HOP_SLACK = 0.05  # a hop can be asked for this soon before the last one lands (latency)
MAX_ROUNDS = 40


def warning_for(round_no: int) -> float:
    """Seconds from the firefly landing to the sinking: a little shorter every round."""
    return max(1.0, 3.0 - 0.1 * (round_no - 1))


def kinds_for(round_no: int) -> tuple[str, ...]:
    """The kinds in the pool for a round: four to begin with, and one more at each of NEW_KIND_AT."""
    return KINDS[: 4 + sum(1 for r in NEW_KIND_AT if round_no >= r)]


def distance(a: int, b: int) -> int:
    (ac, ar), (bc, br) = CELLS[a], CELLS[b]
    return abs(ac - bc) + abs(ar - br)


class Toadstools:
    def __init__(self, rng: random.Random | None = None):
        self.rng = rng or random.Random()
        self.phase = "idle"  # idle | countdown | call | under | rise | over
        self.timer = 0.0
        self.round = 0
        self.safe: str | None = None
        self.caps: list[str] = []
        self.sunk: list[bool] = [False] * len(CELLS)
        self.frogs: dict[str, dict] = {}  # id -> {cell, frm, hop, lives, alive, swim, score}
        self.rested = False

    # ---- games ----

    def _sprout(self) -> None:
        first = kinds_for(1)
        kinds = [first[i % len(first)] for i in range(len(CELLS))]
        self.rng.shuffle(kinds)
        self.caps = kinds
        self.sunk = [False] * len(CELLS)

    @staticmethod
    def _frog(cell: int) -> dict:
        return {"cell": cell, "frm": None, "hop": 0.0, "lives": LIVES, "alive": True, "swim": False, "score": 0}

    def _free_start(self) -> int:
        taken = {f["cell"] for f in self.frogs.values()}
        return next((c for c in START if c not in taken), START[len(self.frogs) % len(START)])

    def start_game(self, ids: list[str]) -> None:
        self.round = 0
        self.safe = None
        self.rested = False
        self._sprout()
        self.frogs = {}
        for pid in ids:
            self.frogs[pid] = self._frog(self._free_start())
        self.phase = "countdown"
        self.timer = COUNTDOWN

    def set_players(self, ids: list[str]) -> None:
        """Frogs leave, or (before the first firefly) join."""
        for pid in list(self.frogs):
            if pid not in ids:
                del self.frogs[pid]
        for pid in ids:
            if pid not in self.frogs:
                self.frogs[pid] = self._frog(self._free_start())

    def stop(self) -> None:
        self.phase = "idle"
        self.frogs = {}

    def hop(self, pid: str, direction: str) -> bool:
        """A frog hops to the neighbouring toadstool that way, if there is one above water."""
        f = self.frogs.get(pid)
        if not f or not f["alive"] or f["swim"] or f["hop"] > HOP_SLACK or self.phase in ("idle", "over"):
            return False
        step = DIRS.get(direction)
        if step is None:
            return False
        c, r = CELLS[f["cell"]]
        to = INDEX.get((c + step[0], r + step[1]))
        if to is None or self.sunk[to]:
            return False
        f["frm"] = f["cell"]
        f["cell"] = to
        f["hop"] = HOP
        return True

    # ---- the rounds ----

    def step(self, dt: float) -> list[dict]:
        events: list[dict] = []
        for f in self.frogs.values():
            f["hop"] = max(0.0, f["hop"] - dt)
        if self.phase in ("idle", "over"):
            self.timer -= dt
            return events
        self.timer -= dt
        if self.timer > 0:
            return events
        if self.phase == "countdown":
            self._call(events)
        elif self.phase == "call":
            self._sink(events)
        elif self.phase == "under":
            self._rise(events)
        elif self.phase == "rise":
            if self.round >= MAX_ROUNDS:
                self.rested = True
                self._over(events)
            else:
                self._call(events)
        return events

    def _call(self, events: list[dict]) -> None:
        self.round += 1
        self.safe = self.rng.choice(sorted(set(self.caps)))
        self.phase = "call"
        self.timer = warning_for(self.round)
        events.append({"e": "call", "kind": self.safe, "round": self.round})

    def _sink(self, events: list[dict]) -> None:
        self.phase = "under"
        self.timer = UNDER
        self.sunk = [k != self.safe for k in self.caps]
        events.append({"e": "sink"})
        for pid, f in self.frogs.items():
            if not f["alive"]:
                continue
            if self.sunk[f["cell"]]:
                f["lives"] -= 1
                f["swim"] = True
                events.append({"e": "splash", "who": pid, "cell": f["cell"]})
                if f["lives"] <= 0:
                    f["alive"] = False
                    events.append({"e": "out", "who": pid, "score": f["score"]})
            else:
                f["score"] += 1
        if not any(f["alive"] for f in self.frogs.values()):
            self._over(events)

    def _nearest_dry(self, cell: int) -> int:
        dry = [i for i in range(len(CELLS)) if not self.sunk[i]]
        best = min(distance(cell, i) for i in dry)
        return self.rng.choice([i for i in dry if distance(cell, i) == best])

    def _rise(self, events: list[dict]) -> None:
        # frogs in the water climb out onto the nearest toadstool that stayed up
        for f in self.frogs.values():
            if f["alive"] and f["swim"]:
                to = self._nearest_dry(f["cell"])
                f["frm"] = f["cell"]
                f["cell"] = to
                f["hop"] = HOP
                f["swim"] = False
        # and the sunk ones come back up as whichever kinds there are fewest of (a new kind, the first
        # time it comes up, is fewest of all)
        kinds = kinds_for(self.round + 1)
        counts = {k: 0 for k in kinds}
        for i, k in enumerate(self.caps):
            if not self.sunk[i]:
                counts[k] = counts.get(k, 0) + 1
        for i in range(len(CELLS)):
            if self.sunk[i]:
                fewest = min(counts[k] for k in kinds)
                kind = self.rng.choice([k for k in kinds if counts[k] == fewest])
                self.caps[i] = kind
                counts[kind] += 1
        if len(kinds) > len(kinds_for(self.round)):
            events.append({"e": "new", "kind": kinds[-1], "round": self.round + 1})
        self.sunk = [False] * len(CELLS)
        self.safe = None
        self.phase = "rise"
        self.timer = RISE
        events.append({"e": "rise"})

    def _over(self, events: list[dict]) -> None:
        self.phase = "over"
        self.timer = OVER
        events.append({"e": "over", "rested": self.rested, "scores": {pid: f["score"] for pid, f in self.frogs.items() if f["alive"]}})

    def state(self) -> dict:
        return {
            "phase": self.phase,
            "timer": round(self.timer, 2),
            "round": self.round,
            "safe": self.safe,
            "warning": warning_for(self.round) if self.phase == "call" else None,
            "caps": list(self.caps),
            "sunk": list(self.sunk),
            "frogs": [
                {"id": pid, "cell": f["cell"], "frm": f["frm"], "hop": round(f["hop"], 2), "lives": f["lives"], "alive": f["alive"], "swim": f["swim"], "score": f["score"]}
                for pid, f in self.frogs.items()
            ],
        }
