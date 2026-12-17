"""Games played together, run by the server: Runebreak in the Stone Circle, Toadstool Hop in
Dimwater Reach, and Threads in the Log in Foxfire Clearing.

Whoever opens a game plays, if a round hasn't started yet; otherwise they watch, and join at the
next round (the next level, or a new game). Everyone playing or watching gets the game's state
several times a second. Players are shown by shade (as presence in a clearing already is), and
tonight's best at each place is kept anonymously.
"""
from __future__ import annotations

import asyncio
import contextlib
import logging

from fastapi import WebSocket

from app.schemas.ws import error
from app.services import games_service
from app.services.foxthreads import Threads
from app.services.runebreak import Runebreak
from app.services.toadstools import Toadstools
from app.ws import state as ws_state

logger = logging.getLogger(__name__)

RUNEBREAK_ROOM = "clearing_4"
TOADSTOOL_ROOM = "clearing_9"  # Dimwater Reach, round its still pool
FOXFIRE_ROOM = "clearing_21"  # Foxfire Clearing (on days it's in the woods)
TICK_SECONDS = 1 / 30
SEND_EVERY = 2  # ticks between state messages


class Table:
    """Whoever is playing or watching one game at one place, and the loop that runs it."""

    game = ""
    tick_seconds = TICK_SECONDS

    def __init__(self, key: str):
        self.key = key  # where it's played (the place its best is kept under)
        self.players: list[str] = []  # connection ids, in the order they joined
        self.watchers: list[str] = []  # connection ids waiting for the next round
        self.best: int | None = None
        self.events: list[dict] = []
        self.task: asyncio.Task | None = None

    @property
    def everyone(self) -> list[str]:
        return self.players + self.watchers

    def shade_ids(self, ids: list[str]) -> list[str]:
        out = []
        for cid in ids:
            conn = ws_state.get(cid)
            if conn:
                out.append(conn["shade_id"])
        return out

    def _sim_ids(self) -> list[str]:
        # the simulation knows players by shade id: that's what clients can show
        return self.shade_ids(self.players)

    def _promote(self) -> None:
        self.players.extend(self.watchers)
        self.watchers = []

    def open(self, connection_id: str) -> None:
        if connection_id in self.everyone:
            return
        if self.sim.phase in ("idle", "countdown"):
            self.players.append(connection_id)
            if self.sim.phase == "idle":
                self.sim.start_game(self._sim_ids())
            else:
                self.sim.set_players(self._sim_ids())
        else:
            self.watchers.append(connection_id)

    def close(self, connection_id: str) -> None:
        if connection_id in self.watchers:
            self.watchers.remove(connection_id)
        if connection_id in self.players:
            self.players.remove(connection_id)
            if self.players:
                self.sim.set_players(self._sim_ids())
            elif self.watchers:
                self._promote()
                self.sim.start_game(self._sim_ids())
            else:
                self.sim.stop()

    def urgent(self) -> bool:
        """Whether to send the state this tick, not just every SEND_EVERY ticks."""
        return bool(self.events)

    async def send(self) -> None:
        state = self.sim.state()
        state["best"] = self.best
        events, self.events = self.events, []
        for cid in self.everyone:
            conn = ws_state.get(cid)
            if not conn or not conn.get("ws"):
                continue
            payload = {
                "type": "game_state",
                "game": self.game,
                "role": "player" if cid in self.players else "watcher",
                "you": conn["shade_id"],
                **state,
                "events": events,
            }
            try:
                await conn["ws"].send_json(payload)
            except Exception:
                pass


class RunebreakTable(Table):
    game = "runebreak"

    def __init__(self, room_id: str):
        super().__init__(room_id)
        self.sim = Runebreak()

    def paddle(self, connection_id: str, angle: float) -> None:
        conn = ws_state.get(connection_id)
        if conn and connection_id in self.players:
            self.sim.set_paddle(conn["shade_id"], angle)

    def urgent(self) -> bool:
        return self.sim.phase != "playing"

    async def tick(self, dt: float) -> None:
        events = self.sim.step(dt)
        for e in events:
            if e["e"] == "over":  # keep tonight's best here (just the number)
                self.best = await games_service.record("runebreak", self.key, self.sim.score)
                e["best"] = self.best
        self.events.extend(events)
        if self.sim.phase in ("cleared", "over") and self.sim.timer <= 0:
            finished = self.sim.phase
            self._promote()  # whoever was watching joins in now
            if not self.players:
                self.sim.stop()
            elif finished == "cleared":
                self.sim.next_level(self._sim_ids())
            else:
                self.sim.start_game(self._sim_ids())



class ToadstoolTable(Table):
    game = "toadstool"
    tick_seconds = 1 / 20

    def __init__(self, place: str):
        super().__init__(place)
        self.sim = Toadstools()

    def hop(self, connection_id: str, direction: str) -> None:
        conn = ws_state.get(connection_id)
        if conn and connection_id in self.players and self.sim.hop(conn["shade_id"], direction):
            self.events.append({"e": "hop", "who": conn["shade_id"]})

    async def tick(self, dt: float) -> None:
        events = self.sim.step(dt)
        for e in events:
            # each frog's score is its own: keep tonight's best here (just the number)
            if e["e"] == "out":
                self.best = await games_service.record("toadstool", self.key, e["score"])
                e["best"] = self.best
            elif e["e"] == "over":
                for score in e["scores"].values():
                    self.best = await games_service.record("toadstool", self.key, score)
                e["best"] = self.best
        self.events.extend(events)
        if self.sim.phase == "over" and self.sim.timer <= 0:
            self._promote()  # whoever was watching joins in now
            if self.players:
                self.sim.start_game(self._sim_ids())
            else:
                self.sim.stop()


class FoxfireTable(Table):
    game = "foxfire"
    tick_seconds = 1 / 20

    def __init__(self, room_id: str):
        super().__init__(room_id)
        self.sim = Threads()

    def turn(self, connection_id: str, direction: str) -> None:
        conn = ws_state.get(connection_id)
        if conn and connection_id in self.players:
            self.sim.turn(conn["shade_id"], direction)

    async def tick(self, dt: float) -> None:
        events = self.sim.step(dt)
        for e in events:
            # each thread's score is its own: keep tonight's best here (just the number)
            if e["e"] == "over":
                for score in e["scores"].values():
                    self.best = await games_service.record("foxfire", self.key, score)
                e["best"] = self.best
        self.events.extend(events)
        if self.sim.phase == "over" and self.sim.timer <= 0:
            self._promote()  # whoever was watching joins in now
            if self.players:
                self.sim.start_game(self._sim_ids())
            else:
                self.sim.stop()


_tables: dict[str, Table] = {}


def reset() -> None:
    """Forget every table (on startup: no connection survives a restart)."""
    for table in _tables.values():
        if table.task and not table.task.done():
            table.task.cancel()
    _tables.clear()


async def _run(table: Table) -> None:
    loop = asyncio.get_running_loop()
    last = loop.time()
    n = 0
    try:
        while table.everyone:
            await asyncio.sleep(table.tick_seconds)
            now = loop.time()
            await table.tick(min(0.1, now - last))
            last = now
            n += 1
            if n % SEND_EVERY == 0 or table.urgent():
                await table.send()
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("%s table %s stopped", table.game, table.key)
    finally:
        if _tables.get(table.key) is table and not table.everyone:
            _tables.pop(table.key, None)


def _ensure_running(table: Table) -> None:
    loop = asyncio.get_running_loop()
    if table.task and not table.task.done() and table.task.get_loop() is loop:
        return
    table.task = loop.create_task(_run(table))


async def _open(table_type: type[Table], key: str, connection_id: str) -> None:
    table = _tables.get(key)
    if table is None:
        table = _tables[key] = table_type(key)
        table.best = await games_service.get_best(table.game, key)
    table.open(connection_id)
    _ensure_running(table)
    await table.send()


async def handle(
    connection_id: str,
    game: str,
    action: str,
    angle: float | None,
    ws: WebSocket,
    direction: str | None = None,
) -> None:
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    if action == "close":
        leave(connection_id)
        return
    if game == "runebreak":
        if action == "open":
            if conn["room_id"] != RUNEBREAK_ROOM:
                await ws.send_json(error("Runebreak is played in the Stone Circle.", code="not_here"))
                return
            await _open(RunebreakTable, RUNEBREAK_ROOM, connection_id)
        elif action == "paddle" and angle is not None:
            table = _tables.get(RUNEBREAK_ROOM)
            if isinstance(table, RunebreakTable):
                table.paddle(connection_id, angle)
    elif game == "toadstool":
        if action == "open":
            if conn["room_id"] != TOADSTOOL_ROOM:
                await ws.send_json(error("Toadstool Hop is played in Dimwater Reach.", code="not_here"))
                return
            await _open(ToadstoolTable, TOADSTOOL_ROOM, connection_id)
        elif action == "hop" and direction:
            table = _tables.get(TOADSTOOL_ROOM)
            if isinstance(table, ToadstoolTable):
                table.hop(connection_id, direction)
    elif game == "foxfire":
        if action == "open":
            if conn["room_id"] != FOXFIRE_ROOM:
                await ws.send_json(error("Threads in the Log is played in Foxfire Clearing.", code="not_here"))
                return
            await _open(FoxfireTable, FOXFIRE_ROOM, connection_id)
        elif action == "turn" and direction:
            table = _tables.get(FOXFIRE_ROOM)
            if isinstance(table, FoxfireTable):
                table.turn(connection_id, direction)


def leave(connection_id: str) -> None:
    """The shade closed the game, left the clearing or went away."""
    for table in list(_tables.values()):
        if connection_id in table.everyone:
            table.close(connection_id)
            if not table.everyone:
                if table.task and not table.task.done():
                    with contextlib.suppress(RuntimeError):
                        table.task.cancel()
                _tables.pop(table.key, None)
