"""Handle incoming WebSocket messages: join, depart/arrive (and the classic move), say, block, disconnect."""
import asyncio
import secrets
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket

from app.services import moderation_service, presence_service, woods_service
from app.services.chat_service import get_recent_messages, send_message
from app.services.world_service import get_exits, get_room, spawn, validate_move
from app.schemas.ws import (
    blocked,
    boats as boats_payload,
    departed,
    error,
    message as msg_payload,
    occupancy as occupancy_payload,
    presence_update,
    room_snapshot,
    unblocked,
    welcome,
)
from app.ws import games, road
from app.ws import state as ws_state

MOVE_COOLDOWN_SECONDS = 2
BURST_MAX = 5
BURST_WINDOW_SECONDS = 10
# Clearing occupancy goes to woods clients at most this often, so a count changing can't be
# lined up with one particular shade leaving somewhere else.
OCCUPANCY_BATCH_SECONDS = 2.0


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def _broadcast(
    room_id: str,
    payload: dict[str, Any],
    exclude_connection_id: str | None = None,
    from_account_id: str | None = None,
) -> None:
    """Send payload to every connection in room (best effort), skipping any that blocked its sender."""
    for conn in ws_state.get_connections_in_room(room_id):
        if conn["connection_id"] == exclude_connection_id or not conn.get("ws"):
            continue
        if ws_state.blocks_account(conn, from_account_id):
            continue
        try:
            await conn["ws"].send_json(payload)
        except Exception:
            pass


# ---- clearing occupancy (lights the fires for woods clients) ----

_occupancy_task: asyncio.Task | None = None
_occupancy_dirty = False


async def _flush_occupancy() -> None:
    global _occupancy_dirty
    while True:
        await asyncio.sleep(OCCUPANCY_BATCH_SECONDS)
        _occupancy_dirty = False
        rooms = await woods_service.occupancy()
        for conn in ws_state.all_connections():
            if conn.get("woods") and conn.get("ws"):
                try:
                    await conn["ws"].send_json(occupancy_payload(rooms))
                except Exception:
                    pass
        if not _occupancy_dirty:  # nothing changed while we were counting and sending
            return


def _occupancy_changed() -> None:
    """Someone entered or left a clearing: tell woods clients the new counts, batched."""
    global _occupancy_task, _occupancy_dirty
    _occupancy_dirty = True
    loop = asyncio.get_running_loop()
    if _occupancy_task and not _occupancy_task.done() and _occupancy_task.get_loop() is loop:
        return
    _occupancy_task = loop.create_task(_flush_occupancy())


# ---- boats on the shore (woods clients: each arrives in one, and it leaves when they do) ----


def _all_boats() -> list[dict]:
    return [dict(c["boat"]) for c in ws_state.all_connections() if c.get("boat")]


async def _boats_changed(exclude_connection_id: str | None = None) -> None:
    payload = boats_payload(_all_boats())
    for conn in ws_state.all_connections():
        if not conn.get("woods") or not conn.get("ws") or conn["connection_id"] == exclude_connection_id:
            continue
        try:
            await conn["ws"].send_json(payload)
        except Exception:
            pass


async def _welcome(ws: WebSocket, conn: ws_state.ConnState) -> None:
    await ws.send_json(
        welcome(
            conn["shade_id"],
            conn["name"],
            woods_service.woods_seed(),
            conn["resume_token"],
            await woods_service.occupancy(),
            my_boat=conn.get("boat"),
            all_boats=_all_boats(),
            lantern_raised=conn["lantern"],
            relight_in=road.relight_in(conn),
        )
    )


def _exits_for_client(room_id: str) -> list[dict]:
    exits = []
    for direction, to_room_id in get_exits(room_id):
        dest = get_room(to_room_id)
        exits.append(
            {
                "direction": direction,
                "to_room_id": to_room_id,
                "to_room_name": dest["name"] if dest else to_room_id,
            }
        )
    return exits


async def _visible_messages(conn: ws_state.ConnState, messages: list[dict]) -> list[dict]:
    """Drop buffered messages written by anyone this connection has blocked."""
    if not conn["blocked"] or not messages:
        return messages
    owners = await moderation_service.get_shade_accounts(list({m["shade_id"] for m in messages}))
    return [
        m
        for m in messages
        if m["shade_id"] not in conn["blocked"] and not ws_state.blocks_account(conn, owners.get(m["shade_id"]))
    ]


async def _send_snapshot(ws: WebSocket, conn: ws_state.ConnState) -> list[dict]:
    """Send the full room_snapshot for conn's current room; returns presence."""
    room_id = conn["room_id"]
    room = get_room(room_id)
    presence = await presence_service.get_presence(room_id)
    await ws.send_json(
        room_snapshot(
            room_id,
            room["name"] if room else room_id,
            _exits_for_client(room_id),
            presence,
            await _visible_messages(conn, await get_recent_messages(room_id)),
            my_shade_id=conn["shade_id"],
            my_name=conn["name"],
            move_cooldown_seconds=MOVE_COOLDOWN_SECONDS,
        )
    )
    return presence


async def _send_whereabouts(ws: WebSocket, conn: ws_state.ConnState) -> None:
    """Tell the client where its shade is: a clearing (snapshot) or on the paths (departed)."""
    if conn["room_id"]:
        await _send_snapshot(ws, conn)
    else:
        await ws.send_json(departed((conn["trip"] or {}).get("from")))


async def _enter(conn: ws_state.ConnState, room_id: str, ws: WebSocket) -> None:
    """Put the shade in a clearing, show it the clearing, and tell everyone there."""
    await presence_service.enter_room(conn["shade_id"], conn["name"], room_id)
    ws_state.set_room(conn["connection_id"], room_id)
    road.leave_road(conn)
    conn["trip"] = None
    conn["entered_at"] = _now()
    presence = await _send_snapshot(ws, conn)
    await _broadcast(room_id, presence_update(presence), exclude_connection_id=conn["connection_id"])
    _occupancy_changed()


async def _has_room(room_id: str) -> bool:
    room = get_room(room_id)
    return room is not None and await presence_service.get_occupancy(room_id) < room.get("capacity", 0)


async def handle_join(
    connection_id: str,
    shade_id: str,
    name: str,
    account_id: str,
    ws: WebSocket,
    woods: bool = False,
    resume: str | None = None,
    resume_token: str | None = None,
) -> None:
    """Place the shade, say where it is, notify others. A repeated join just resends where it is.

    Woods clients arrive by boat at a random point on the island's shore (or, resuming, back where
    they were, boat and all). Classic clients spawn in a clearing, as before.
    """
    conn = ws_state.get(connection_id)
    if conn:
        if conn["woods"]:
            await _welcome(ws, conn)
        await _send_whereabouts(ws, conn)
        return

    room_id: str | None = None
    trip: dict | None = None
    landing: float | None = None
    restored: dict | None = None
    if woods:
        restored = await woods_service.take_resume(resume, account_id) if resume else None
        landing = restored["landing"] if restored else None
        if landing is None:
            landing = woods_service.pick_landing([b["bearing"] for b in _all_boats()])
        if restored and restored["room_id"] and await _has_room(restored["room_id"]):
            room_id = restored["room_id"]
        elif restored and restored["room_id"]:
            trip = {"from": restored["room_id"], "at": _now()}  # it filled up meanwhile: you're at its edge
        elif restored:
            trip = {"from": restored["trip_from"], "at": restored["trip_at"] or _now(), "landing": landing}
        else:
            trip = {"from": None, "at": _now(), "landing": landing}  # on the beach, by your boat
    else:
        room = await spawn()
        if room is None:
            await ws.send_json(error("The woods are full right now. Try again soon.", code="woods_full"))
            return
        room_id = room["id"]

    conn = ws_state.register(connection_id, shade_id, name, account_id, None, ws)
    conn["woods"] = woods
    conn["resume_token"] = resume_token
    if restored and restored.get("lantern") is False:  # it stays lowered (and waits to relight) after a drop
        conn["lantern"] = False
        conn["lowered_at"] = road._now()
    if woods:
        conn["boat"] = {"id": secrets.token_hex(4), "bearing": round(landing, 4)}
        await _welcome(ws, conn)
        await _boats_changed(exclude_connection_id=connection_id)
    if room_id:
        await _enter(conn, room_id, ws)
    else:
        conn["trip"] = trip
        await ws.send_json(departed(trip["from"]))


async def handle_depart(connection_id: str, ws: WebSocket) -> None:
    """The shade walked out of its clearing onto the paths."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    from_room_id = conn["room_id"]
    if from_room_id is None:
        await _send_whereabouts(ws, conn)
        return
    games.leave(connection_id)
    await presence_service.leave_room(conn["shade_id"], from_room_id)
    ws_state.set_room(connection_id, None)
    road.leave_road(conn)
    conn["trip"] = {"from": from_room_id, "at": _now()}
    conn["entered_at"] = None
    await ws.send_json(departed(from_room_id))
    await _broadcast(from_room_id, presence_update(await presence_service.get_presence(from_room_id)))
    _occupancy_changed()


async def handle_arrive(connection_id: str, room_id: str, ws: WebSocket) -> None:
    """The shade walked into a clearing. Refused if it's full, or sooner than anyone could walk there."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    if conn["room_id"] == room_id:
        await _send_snapshot(ws, conn)
        return
    if conn["room_id"] is not None:
        await ws.send_json(error("Leave this clearing first.", code="not_travelling"))
        return
    if get_room(room_id) is None:
        await ws.send_json(error("There's no clearing there.", code="arrive_blocked", room_id=room_id))
        return
    trip = conn["trip"] or {"from": None, "at": _now()}
    if trip["from"] is None and trip.get("landing") is not None:
        floor = woods_service.min_travel_from_shore(trip["landing"], room_id)  # walking up from your boat
    else:
        floor = woods_service.min_travel_seconds(trip["from"], room_id)
    wait = floor - (_now() - trip["at"]).total_seconds()
    if wait > 0:
        await ws.send_json(
            error("It's a longer walk than that.", code="too_soon", room_id=room_id, retry_after=round(wait, 1))
        )
        return
    if not await _has_room(room_id):
        await ws.send_json(
            error("That clearing is crowded. Wait at its edge, or walk on.", code="clearing_full", room_id=room_id)
        )
        return
    conn["last_move_at"] = _now()
    await _enter(conn, room_id, ws)


async def handle_move(connection_id: str, to_room_id: str, ws: WebSocket) -> None:
    """The classic view's hop to an adjacent clearing. Takes at least as long as walking there would."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    from_room_id = conn["room_id"]
    if from_room_id is None:
        await ws.send_json(error("You're out on the paths.", code="move_blocked"))
        return
    # Mechanical limit: move cooldown. TODO: delegate to Moderation & Trust for hop rate by trust tier.
    now = _now()
    last = conn.get("last_move_at")
    if last and (now - last).total_seconds() < MOVE_COOLDOWN_SECONDS:
        await ws.send_json(error("You're moving too fast. Catch your breath.", code="move_too_fast"))
        return
    ok, err = await validate_move(from_room_id, to_room_id)
    if not ok:
        await ws.send_json(error(err or "Cannot move", code="move_blocked"))
        return
    # No faster than someone walking the woods between them (counted from when you got here).
    entered = conn.get("entered_at") or now
    wait = woods_service.min_travel_seconds(from_room_id, to_room_id) - (now - entered).total_seconds()
    if wait > 0:
        await ws.send_json(
            error("It's a long walk. Rest here a moment first.", code="move_too_fast", retry_after=round(wait, 1))
        )
        return
    games.leave(connection_id)
    await presence_service.leave_room(conn["shade_id"], from_room_id)
    conn["last_move_at"] = now
    await _enter(conn, to_room_id, ws)
    await _broadcast(from_room_id, presence_update(await presence_service.get_presence(from_room_id)))


async def handle_say(connection_id: str, text: str, ws: WebSocket) -> None:
    """Burst limit, then chat_service.send_message and broadcast to all in room."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    room_id = conn["room_id"]
    if room_id is None:
        await ws.send_json(error("There's no one out here to hear you.", code="message_rejected"))
        return
    now = _now()
    # Burst limit
    if conn.get("last_msg_reset_at") is None or (now - conn["last_msg_reset_at"]).total_seconds() > BURST_WINDOW_SECONDS:
        conn["msg_count"] = 0
        conn["last_msg_reset_at"] = now
    conn["msg_count"] += 1
    if conn["msg_count"] > BURST_MAX:
        await ws.send_json(error("Too many messages. Slow down a little.", code="rate_limited"))
        return
    msg, err = await send_message(conn["shade_id"], conn["name"], room_id, text)
    if msg is None:
        await ws.send_json(error(err or "Send failed", code="message_rejected"))
        return
    await _broadcast(room_id, msg_payload(msg), from_account_id=conn["account_id"])


async def handle_block(connection_id: str, shade_id: str, ws: WebSocket) -> None:
    """Stop shade_id's messages (and whoever is behind it, under any shade) reaching this connection."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    account_id, err = await moderation_service.resolve_block(conn["account_id"], shade_id)
    if account_id is None:
        await ws.send_json(error(err or "Can't block that shade", code="block_failed", shade_id=shade_id))
        return
    conn["blocked"][shade_id] = account_id
    await ws.send_json(blocked(shade_id))


async def handle_unblock(connection_id: str, shade_id: str, ws: WebSocket) -> None:
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    account_id = conn["blocked"].pop(shade_id, None)
    if account_id is not None:
        # The same person may have been blocked under an earlier shade too; lift all of it.
        conn["blocked"] = {sid: acc for sid, acc in conn["blocked"].items() if acc != account_id}
    await ws.send_json(unblocked(shade_id))


async def handle_disconnect(connection_id: str, shade_id: str) -> None:
    """Drop the shade's presence and tell the room it left. Woods clients can resume for a little while."""
    conn = ws_state.get(connection_id)
    room_id = conn["room_id"] if conn else None
    games.leave(connection_id)
    ws_state.unregister(connection_id)
    await presence_service.forget(shade_id, room_id)
    if conn and conn["woods"] and conn["resume_token"]:
        trip = conn["trip"] or {}
        landing = (conn.get("boat") or {}).get("bearing")
        await woods_service.save_resume(
            conn["resume_token"], conn["account_id"], room_id, trip.get("from"), trip.get("at"), landing, conn["lantern"]
        )
    if conn and conn.get("boat"):
        await _boats_changed()  # its boat leaves with it
    if room_id:
        await _broadcast(room_id, presence_update(await presence_service.get_presence(room_id)))
        _occupancy_changed()
