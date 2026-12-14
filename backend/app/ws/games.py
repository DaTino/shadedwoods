"""Games played together in a clearing, run by the server. For now: Runebreak, in the Stone Circle.

Whoever opens the game in the circle plays, if a round hasn't started yet; otherwise they watch,
and join at the next round (the next level, or a new game). Everyone playing or watching gets the
round's state about fifteen times a second. Lanterns are shown by shade (presence in a clearing is
already shared); scores are the team's, and tonight's best here is kept anonymously.
"""
from __future__ import annotations

import asyncio
import contextlib
import logging

from fastapi import WebSocket

from app.schemas.ws import error
from app.services import games_service
from app.services.runebreak import Runebreak
from app.ws import state as ws_state

logger = logging.getLogger(__name__)

RUNEBREAK_ROOM = "clearing_4"
TICK_SECONDS = 1 / 30
SEND_EVERY = 2  # ticks between state messages


class Table:
    def __init__(self, room_id: str):
        self.room_id = room_id
        self.sim = Runebreak()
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
                self.sim.set_players(self._sim_ids())  # the others' arcs widen to cover the rim
            elif self.watchers:
                self._promote()
                self.sim.start_game(self._sim_ids())
            else:
                self.sim.stop()

    def _promote(self) -> None:
        self.players.extend(self.watchers)
        self.watchers = []

    def paddle(self, connection_id: str, angle: float) -> None:
        conn = ws_state.get(connection_id)
        if conn and connection_id in self.players:
            self.sim.set_paddle(conn["shade_id"], angle)

    async def tick(self, dt: float) -> None:
        events = self.sim.step(dt)
        for e in events:
            if e["e"] == "over":  # keep tonight's best here (just the number)
                self.best = await games_service.record("runebreak", self.room_id, self.sim.score)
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
                "game": "runebreak",
                "role": "player" if cid in self.players else "watcher",
                "you": conn["shade_id"],
                **state,
                "events": events,
            }
            try:
                await conn["ws"].send_json(payload)
            except Exception:
                pass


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
            await asyncio.sleep(TICK_SECONDS)
            now = loop.time()
            await table.tick(min(0.1, now - last))
            last = now
            n += 1
            if n % SEND_EVERY == 0 or table.sim.phase != "playing":
                await table.send()
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("runebreak table %s stopped", table.room_id)
    finally:
        if _tables.get(table.room_id) is table and not table.everyone:
            _tables.pop(table.room_id, None)


def _ensure_running(table: Table) -> None:
    loop = asyncio.get_running_loop()
    if table.task and not table.task.done() and table.task.get_loop() is loop:
        return
    table.task = loop.create_task(_run(table))


async def handle(connection_id: str, game: str, action: str, angle: float | None, ws: WebSocket) -> None:
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    if game != "runebreak":
        return
    if action == "open":
        if conn["room_id"] != RUNEBREAK_ROOM:
            await ws.send_json(error("Runebreak is played in the Stone Circle.", code="not_here"))
            return
        table = _tables.get(RUNEBREAK_ROOM)
        if table is None:
            table = _tables[RUNEBREAK_ROOM] = Table(RUNEBREAK_ROOM)
            table.best = await games_service.get_best("runebreak", RUNEBREAK_ROOM)
        table.open(connection_id)
        _ensure_running(table)
        await table.send()
    elif action == "close":
        leave(connection_id)
    elif action == "paddle" and angle is not None:
        table = _tables.get(RUNEBREAK_ROOM)
        if table:
            table.paddle(connection_id, angle)


def leave(connection_id: str) -> None:
    """The shade closed the game, left the clearing or went away."""
    for table in list(_tables.values()):
        if connection_id in table.everyone:
            table.close(connection_id)
            if not table.everyone:
                if table.task and not table.task.done():
                    with contextlib.suppress(RuntimeError):
                        table.task.cancel()
                _tables.pop(table.room_id, None)
