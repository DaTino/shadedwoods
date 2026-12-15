"""The road: seeing one another out on the paths between the clearings.

Out of the clearings, each woods client says where it's walking (`where`, a few times a second). The
position lives in the connection's state in memory, overwritten each time: never stored, never
logged, and dropped as soon as the shade walks into a clearing or leaves the woods.

Your lantern decides who sees you:
- Raised (how everyone starts): every other raised lantern on the road within SEE_RANGE sees you,
  named, and you see them. Close enough, you can greet each other.
- Lowered: nobody sees you up close, and you see nobody up close. It goes out at once, but takes
  RELIGHT_SECONDS to raise again, so nobody can flicker in and out at someone.
Whatever their lanterns, everyone on the road shows to everyone else as a faint, unnamed light
between FAR_MIN and FAR_MAX away: delayed, jittered, and hidden near a glade's mouth, so a distant
light can't be followed or tied to the clearing it walks into (shaded_woods_paths_design.md §7).
Blocks hide people from each other, both ways.

Talk on the road is only a few set greetings (the client words them): conversations are for the
clearings, and nothing typed is ever said out here.
"""
from __future__ import annotations

import asyncio
import math
import random
import time
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket

from app.schemas.ws import error, greeting, lantern, road
from app.services import woods_service, world_service
from app.ws import state as ws_state

TICK_SECONDS = 0.2  # how often everyone on the road hears who they can see
SEE_RANGE = 300.0  # raised lanterns see each other this far: from the knoll by day (fog hides them sooner)
GREET_RANGE = 30.0  # greetings reach this far (names show within 24; a little more for the lag)
FAR_MIN = 34.0  # distant lights fade out as you come closer than this, so you can't walk up to one
FAR_MAX = 140.0
FAR_LAG_SECONDS = 2.5
FAR_JITTER = 4.0
RELIGHT_SECONDS = 10.0
GREET_GAP_SECONDS = 3.0
MET_SECONDS = 600.0  # you can report someone you met on the road for this long afterwards
# Walking: nobody moves faster than running, give or take latency.
SPEED_SLACK = 1.25
STEP_ALLOWANCE = 3.0
START_ALLOWANCE = 10.0
MIN_REPORT_GAP = 0.04

# The set greetings, by number (the client words them, in frontend/src/woods/road.js).
GREETINGS = ("wave", "good_day", "over_here", "follow_me", "come_sit", "safe_wandering")
INVITE = GREETINGS.index("come_sit")  # names a clearing

ROAD_ROOM_ID = "road"  # what a report from the road gives as its room


def _now() -> float:
    return time.monotonic()


def leave_road(conn: ws_state.ConnState) -> None:
    """Into a clearing, or about to set off again: forget where on the road this shade was."""
    conn["pos"] = None
    conn["pos_at"] = None
    conn["trail"] = []
    conn["road_quiet"] = True


def relight_in(conn: ws_state.ConnState, now: float | None = None) -> float:
    if conn["lantern"] or conn["lowered_at"] is None:
        return 0.0
    return max(0.0, RELIGHT_SECONDS - ((now if now is not None else _now()) - conn["lowered_at"]))


def _on_road(conn: ws_state.ConnState) -> bool:
    return bool(conn.get("woods")) and conn["room_id"] is None and conn.get("pos") is not None


def _hidden(a: ws_state.ConnState, b: ws_state.ConnState) -> bool:
    """Either has blocked the other."""
    return ws_state.blocks_account(a, b["account_id"]) or ws_state.blocks_account(b, a["account_id"])


# ---- where you are ----


def report_where(conn: ws_state.ConnState, x: float, z: float, edge: bool, now: float | None = None) -> bool:
    """Take a woods client's word for where it's walking, within reason. False if it was ignored.

    The first report of a walk must be somewhere it could have reached since setting off (from the
    glade it left, or the beach by its boat); after that, no faster than running. A report too far
    ahead is pulled back to as far as running allows.
    """
    if not conn.get("woods") or conn["room_id"] is not None:
        return False
    now = _now() if now is None else now
    pos = conn["pos"]
    if pos is None:
        trip = conn["trip"] or {}
        gap = woods_service.distance_from_trip_start(trip.get("from"), trip.get("landing"), x, z)
        if gap is not None:
            at = trip.get("at")
            elapsed = max(0.0, (datetime.now(timezone.utc) - at).total_seconds()) if at else 0.0
            if gap > woods_service.RUN_SPEED * SPEED_SLACK * elapsed + START_ALLOWANCE:
                return False
    else:
        since = now - conn["pos_at"]
        if since < MIN_REPORT_GAP:
            return False
        allowed = woods_service.RUN_SPEED * SPEED_SLACK * since + STEP_ALLOWANCE
        dx, dz = x - pos[0], z - pos[1]
        d = math.hypot(dx, dz)
        if d > allowed:
            x, z = pos[0] + dx / d * allowed, pos[1] + dz / d * allowed
    conn["pos"] = (x, z)
    conn["pos_at"] = now
    trail = conn["trail"]
    trail.append((now, x, z, edge))
    while trail and now - trail[0][0] > FAR_LAG_SECONDS + 2:
        trail.pop(0)
    _ensure_ticking()
    return True


def _lagged(conn: ws_state.ConnState, now: float) -> tuple[float, float, float, bool] | None:
    """Where this shade was FAR_LAG_SECONDS ago, if it was on the road then."""
    target = now - FAR_LAG_SECONDS
    sample = None
    for entry in conn["trail"]:
        if entry[0] > target:
            break
        sample = entry
    return sample


def _jitter(conn: ws_state.ConnState, now: float) -> tuple[float, float]:
    """A slow, smooth wander, so a distant light never shows exactly where anyone was."""
    p = conn["wobble"]
    jx = 0.6 * math.sin(now * 0.35 + p[0]) + 0.4 * math.sin(now * 0.83 + p[1])
    jz = 0.6 * math.sin(now * 0.29 + p[2]) + 0.4 * math.sin(now * 0.71 + p[3])
    return FAR_JITTER * jx, FAR_JITTER * jz


def view_for(viewer: ws_state.ConnState, travellers: list[ws_state.ConnState], now: float) -> tuple[list[dict], list[dict]]:
    """What viewer can see of the others on the road: (near lanterns, far lights)."""
    if viewer.get("pos") is None:
        return [], []
    vx, vz = viewer["pos"]
    near: list[dict] = []
    far: list[dict] = []
    for other in travellers:
        if other is viewer or other.get("pos") is None or _hidden(viewer, other):
            continue
        ox, oz = other["pos"]
        d = math.hypot(ox - vx, oz - vz)
        if viewer["lantern"] and other["lantern"] and d <= SEE_RANGE:
            near.append({"shade_id": other["shade_id"], "name": other["name"], "x": round(ox, 1), "z": round(oz, 1)})
            if d <= GREET_RANGE:
                viewer["met"][other["shade_id"]] = now
            continue
        sample = _lagged(other, now)
        if sample is None or sample[3]:  # not on the road long enough yet, or by a glade's mouth
            continue
        jx, jz = _jitter(other, now)
        fx, fz = sample[1] + jx, sample[2] + jz
        if FAR_MIN <= math.hypot(fx - vx, fz - vz) <= FAR_MAX:
            far.append({"x": round(fx, 1), "z": round(fz, 1)})
    random.shuffle(far)  # no order to follow one light by
    return near, far


# ---- telling everyone on the road who they can see ----

_task: asyncio.Task | None = None


async def tick(now: float | None = None) -> bool:
    """Send everyone on the road what they can see. False once nobody's on the road."""
    now = _now() if now is None else now
    travellers = [c for c in ws_state.all_connections() if _on_road(c)]
    if not travellers:
        return False
    for viewer in travellers:
        near, far = view_for(viewer, travellers, now)
        quiet = not near and not far
        if quiet and viewer["road_quiet"]:
            continue  # nothing then, nothing now
        viewer["road_quiet"] = quiet
        try:
            await viewer["ws"].send_json(road(near, far))
        except Exception:
            pass
    return True


async def _tick_forever() -> None:
    while True:
        await asyncio.sleep(TICK_SECONDS)
        if not await tick():
            return


def _ensure_ticking() -> None:
    global _task
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    if _task and not _task.done() and _task.get_loop() is loop:
        return
    _task = loop.create_task(_tick_forever())


# ---- handlers ----


async def handle_where(connection_id: str, x: float, z: float, edge: bool) -> None:
    """Never answered: a report that doesn't make sense is just ignored."""
    conn = ws_state.get(connection_id)
    if conn:
        report_where(conn, x, z, edge)


async def handle_lantern(connection_id: str, raised: bool, ws: WebSocket) -> None:
    """Raise or lower your lantern. Lowering is immediate; raising again waits RELIGHT_SECONDS."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    now = _now()
    if raised and not conn["lantern"]:
        if relight_in(conn, now) <= 0:
            conn["lantern"] = True
    elif not raised and conn["lantern"]:
        conn["lantern"] = False
        conn["lowered_at"] = now
    await ws.send_json(lantern(conn["lantern"], relight_in(conn, now)))


async def handle_greet(connection_id: str, phrase: int, room_id: str | None, ws: WebSocket) -> None:
    """One of the set greetings, to every raised lantern close by (who hasn't blocked you, nor you them)."""
    conn = ws_state.get(connection_id)
    if not conn:
        await ws.send_json(error("Not joined"))
        return
    if conn["room_id"] is not None:
        await ws.send_json(error("In a clearing, just talk.", code="greet_refused"))
        return
    if not conn["lantern"]:
        await ws.send_json(error("Raise your lantern to greet anyone.", code="greet_refused"))
        return
    if conn["pos"] is None:
        await ws.send_json(error("There's no one out here to greet.", code="greet_refused"))
        return
    now = _now()
    if conn["greeted_at"] is not None and now - conn["greeted_at"] < GREET_GAP_SECONDS:
        wait = GREET_GAP_SECONDS - (now - conn["greeted_at"])
        await ws.send_json(error("Catch your breath first.", code="greet_too_soon", retry_after=round(wait, 1)))
        return
    conn["greeted_at"] = now
    if phrase != INVITE or not any(r["id"] == room_id for r in world_service.todays_rooms()):
        room_id = None
    payload = greeting(conn["shade_id"], conn["name"], phrase, room_id)
    x, z = conn["pos"]
    for other in ws_state.all_connections():
        if other is conn or not _on_road(other) or not other["lantern"] or _hidden(conn, other):
            continue
        if math.hypot(other["pos"][0] - x, other["pos"][1] - z) > GREET_RANGE:
            continue
        conn["met"][other["shade_id"]] = now
        other["met"][conn["shade_id"]] = now
        try:
            await other["ws"].send_json(payload)
        except Exception:
            pass


def met_recently(account_id: Any, shade_id: str, now: float | None = None) -> bool:
    """Whether this account (on any of its connections) met shade_id close by on the road lately."""
    now = _now() if now is None else now
    for conn in ws_state.all_connections():
        if str(conn["account_id"]) != str(account_id):
            continue
        seen = conn.get("met", {}).get(shade_id)
        if seen is not None and now - seen <= MET_SECONDS:
            return True
    return False
