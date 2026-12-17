"""Threads in the Log: Foxfire Clearing's game, run here so everyone at the clearing grows through the
same log.

A great fallen log lies in the clearing, its wood rotten and dark. Each player is a thread of honey
fungus growing through it, and the wood a thread passes through glows: foxfire. A thread never stops
growing; its grower only turns it (up, down, left or right, never straight back on itself). Grow into
the log's edge, a knot, or anyone's glowing wood (your own too) and your thread stops. Damp patches
send a thread on twice as fast for a few steps. The last thread still growing takes the round; every
thread scores the wood it lit. When there aren't enough players, wisps grow threads too.

Pure and step-based (no I/O), so it's testable. frontend/src/woods/games/threads-sim.js mirrors it for
the arcade and the offline demo; keep the two in step.

The log is a grid, COLS across and ROWS down; cell (x, y) is grid[y * COLS + x]: '.' rotten wood,
'k' a knot, 'd' a damp patch, or a digit for the thread whose glow is there ('0' the first).
"""
from __future__ import annotations

import random

COLS = 38
ROWS = 22
STEP = 0.14  # seconds a thread takes to grow one cell
COUNTDOWN = 3.0
OVER = 4.0
LONGEST = 90.0  # a round can't go on longer than this
MIN_THREADS = 3  # wisps grow threads until there are this many
BURST = 4  # steps at double speed after a damp patch
WIN = 20  # the last one growing scores this much more
DIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
OPPOSITE = {"up": "down", "down": "up", "left": "right", "right": "left"}
# where threads start, facing in from the edges
STARTS = [
    (3, 11, "right"),
    (34, 10, "left"),
    (19, 2, "down"),
    (18, 19, "up"),
    (3, 3, "right"),
    (34, 18, "left"),
    (3, 18, "right"),
    (34, 3, "left"),
]
WISP = "wisp-"


def is_wisp(pid: str) -> bool:
    return pid.startswith(WISP)


class Threads:
    def __init__(self, rng: random.Random | None = None):
        self.rng = rng or random.Random()
        self.phase = "idle"  # idle | countdown | growing | over
        self.timer = 0.0
        self.round = 0
        self.grid: list[str] = ["."] * (COLS * ROWS)
        self.threads: dict[str, dict] = {}  # id -> {i, x, y, dir, queue, alive, len, burst}
        self.acc = 0.0
        self.age = 0.0
        self.winner: str | None = None

    # ---- the log ----

    def at(self, x: int, y: int) -> str:
        if x < 0 or y < 0 or x >= COLS or y >= ROWS:
            return "#"  # the bark
        return self.grid[y * COLS + x]

    def _set(self, x: int, y: int, ch: str) -> None:
        self.grid[y * COLS + x] = ch

    def free(self, x: int, y: int) -> bool:
        return self.at(x, y) in (".", "d")

    def _lay_out(self) -> None:
        """The log for a round: rotten wood, a few knots, and damp patches, clear of where threads start."""
        self.grid = ["."] * (COLS * ROWS)
        near_start = lambda x, y: any(abs(x - sx) + abs(y - sy) < 6 for sx, sy, _ in STARTS)  # noqa: E731
        for _ in range(self.rng.randint(4, 6)):
            for _try in range(30):
                w, h = self.rng.choice([(2, 2), (3, 2), (2, 3)])
                x, y = self.rng.randint(5, COLS - 6), self.rng.randint(4, ROWS - 5)
                if any(near_start(x + i, y + j) for i in range(w) for j in range(h)):
                    continue
                for i in range(w):
                    for j in range(h):
                        self._set(x + i, y + j, "k")
                break
        for _ in range(6):
            for _try in range(30):
                x, y = self.rng.randint(2, COLS - 3), self.rng.randint(2, ROWS - 3)
                if self.at(x, y) == "." and not near_start(x, y):
                    self._set(x, y, "d")
                    break

    def _ids_with_wisps(self, ids: list[str]) -> list[str]:
        ids = list(ids)[: len(STARTS)]
        k = 1
        while len(ids) < MIN_THREADS:
            ids.append(f"{WISP}{k}")
            k += 1
        return ids

    def _thread(self, i: int) -> dict:
        x, y, d = STARTS[i]
        self._set(x, y, str(i))
        return {"i": i, "x": x, "y": y, "dir": d, "queue": [], "alive": True, "len": 1, "burst": 0}

    # ---- games ----

    def start_game(self, ids: list[str]) -> None:
        self.round += 1
        self._lay_out()
        self.threads = {}
        for i, pid in enumerate(self._ids_with_wisps(ids)):
            self.threads[pid] = self._thread(i)
        self.phase = "countdown"
        self.timer = COUNTDOWN
        self.acc = 0.0
        self.age = 0.0
        self.winner = None

    def set_players(self, ids: list[str]) -> None:
        """Before the round starts, threads come and go (wisps make way for players, or fill in).
        Once it's growing, a player who leaves just stops."""
        if self.phase == "countdown":
            # nothing has grown yet: the same log, with the threads dealt again
            self.grid = ["." if ch.isdigit() else ch for ch in self.grid]
            self.threads = {}
            for i, pid in enumerate(self._ids_with_wisps(ids)):
                self.threads[pid] = self._thread(i)
            return
        for pid, t in self.threads.items():
            if not is_wisp(pid) and pid not in ids and t["alive"]:
                t["alive"] = False

    def stop(self) -> None:
        self.phase = "idle"
        self.threads = {}

    def turn(self, pid: str, direction: str) -> bool:
        """Turn a thread (it takes effect on its next step; a second turn can wait behind it)."""
        t = self.threads.get(pid)
        if not t or not t["alive"] or direction not in DIRS or self.phase not in ("countdown", "growing"):
            return False
        last = t["queue"][-1] if t["queue"] else t["dir"]
        if direction in (last, OPPOSITE[last]) or len(t["queue"]) >= 2:
            return False
        t["queue"].append(direction)
        return True

    # ---- growing ----

    def step(self, dt: float) -> list[dict]:
        events: list[dict] = []
        self.timer -= dt
        if self.phase in ("idle", "over"):
            return events
        if self.phase == "countdown":
            if self.timer <= 0:
                self.phase = "growing"
                events.append({"e": "grow", "round": self.round})
            return events
        self.age += dt
        self.acc += dt
        while self.acc >= STEP and self.phase == "growing":
            self.acc -= STEP
            self._advance(events)
        if self.phase == "growing" and self.age >= LONGEST:
            self._over(events)
        return events

    def _space(self, x: int, y: int, limit: int = 40) -> int:
        """How much free wood can be reached from (x, y), up to a limit: how a wisp chooses its way."""
        if not self.free(x, y):
            return 0
        seen = {(x, y)}
        queue = [(x, y)]
        while queue and len(seen) < limit:
            cx, cy = queue.pop(0)
            for dx, dy in DIRS.values():
                n = (cx + dx, cy + dy)
                if n not in seen and self.free(*n):
                    seen.add(n)
                    queue.append(n)
        return len(seen)

    def _think(self) -> None:
        """Wisps: keep on, unless something's ahead (or now and then, for no reason): then the way with most room."""
        for pid, t in self.threads.items():
            if not is_wisp(pid) or not t["alive"]:
                continue
            dx, dy = DIRS[t["dir"]]
            ahead = self.free(t["x"] + dx, t["y"] + dy)
            if ahead and self._space(t["x"] + dx, t["y"] + dy, 12) >= 12 and self.rng.random() > 0.06:
                continue
            ways = [d for d in DIRS if d != OPPOSITE[t["dir"]]]
            self.rng.shuffle(ways)
            best = max(ways, key=lambda d: self._space(t["x"] + DIRS[d][0], t["y"] + DIRS[d][1]))
            t["queue"] = [] if best == t["dir"] else [best]

    def _advance(self, events: list[dict]) -> None:
        self._think()
        for t in self.threads.values():
            if t["alive"] and t["queue"]:
                t["dir"] = t["queue"].pop(0)
        self._move([t for t in self.threads.values() if t["alive"]], events)
        fast = [t for t in self.threads.values() if t["alive"] and t["burst"] > 0]
        for t in fast:
            t["burst"] -= 1
        if fast:
            self._move(fast, events)
        alive = [pid for pid, t in self.threads.items() if t["alive"]]
        if len(alive) <= 1 and len(self.threads) >= 2:
            self.winner = alive[0] if alive else None
            self._over(events)

    def _move(self, movers: list[dict], events: list[dict]) -> None:
        targets = {}
        for t in movers:
            dx, dy = DIRS[t["dir"]]
            targets[id(t)] = (t["x"] + dx, t["y"] + dy)
        landing: dict[tuple[int, int], int] = {}
        for cell in targets.values():
            landing[cell] = landing.get(cell, 0) + 1
        ids = {id(t): pid for pid, t in self.threads.items()}
        for t in movers:
            x, y = targets[id(t)]
            if not self.free(x, y) or landing[(x, y)] > 1:
                t["alive"] = False
                events.append({"e": "stop", "who": ids[id(t)], "len": t["len"], "x": x, "y": y})
                continue
            if self.at(x, y) == "d":
                t["burst"] = BURST
                events.append({"e": "damp", "who": ids[id(t)]})
            self._set(x, y, str(t["i"]))
            t["x"], t["y"] = x, y
            t["len"] += 1

    def _over(self, events: list[dict]) -> None:
        self.phase = "over"
        self.timer = OVER
        scores = {pid: t["len"] + (WIN if pid == self.winner else 0) for pid, t in self.threads.items() if not is_wisp(pid)}
        events.append({"e": "over", "winner": self.winner, "scores": scores})

    def state(self) -> dict:
        return {
            "phase": self.phase,
            "timer": round(self.timer, 2),
            "round": self.round,
            "cols": COLS,
            "rows": ROWS,
            "grid": "".join(self.grid),
            "winner": self.winner,
            "threads": [
                {"id": pid, "i": t["i"], "x": t["x"], "y": t["y"], "dir": t["dir"], "alive": t["alive"], "len": t["len"], "wisp": is_wisp(pid)}
                for pid, t in self.threads.items()
            ],
        }
