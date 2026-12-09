/**
 * Walking between clearings, as the server sees it. You leave a clearing's room when you walk past
 * its edge and join another's when you walk into its glade. The server refuses arrivals sooner than
 * anyone could have walked there; backend/app/services/woods_service.py mirrors the numbers here.
 */
import { DEFAULTS } from './map/generator.js'
import { RUN_SPEED } from './controller.js'

/** You leave a glade this far past its edge (and enter it once inside its radius). */
export const DEPART_MARGIN = 1.5
/** The server forgives this much (clocks, latency). */
export const TRAVEL_SLACK = 0.85

/**
 * The shortest possible walk, edge to edge, between two clearings ({col, row}), whatever the day's
 * woods: clearings only move within their grid cells.
 */
export function minWalk(a, b, cfg = DEFAULTS) {
  const dx = Math.max(0, Math.abs(a.col - b.col) * cfg.cell - 2 * cfg.clearingJitter)
  const dz = Math.max(0, Math.abs(a.row - b.row) * cfg.cell - 2 * cfg.clearingJitter)
  return Math.max(0, Math.hypot(dx, dz) - 2 * cfg.clearingRadius[1] - DEPART_MARGIN)
}

/** The least time the server will accept between leaving a and arriving at b. */
export function minTravelSeconds(a, b) {
  if (a.col === b.col && a.row === b.row) return 0
  return (minWalk(a, b) / RUN_SPEED) * TRAVEL_SLACK
}

/**
 * The least time the server will accept between landing at a bearing (radians round the island)
 * and walking into a clearing ({col, row}). Mirrors woods_service.min_travel_from_shore: the boat is
 * somewhere along that bearing between the deepest bay and the longest point.
 */
export function minTravelFromShore(bearing, cell, cfg = DEFAULTS, reach = { inner: 34, outer: 46 }) {
  const size = cfg.grid * cfg.cell
  const half = size / 2
  const ux = Math.cos(bearing)
  const uz = Math.sin(bearing)
  const toEdge = half / Math.max(Math.abs(ux), Math.abs(uz))
  const bx = (cell.col + 0.5) * cfg.cell
  const bz = (cell.row + 0.5) * cfg.cell
  let nearest = Infinity
  for (let t = Math.max(0, toEdge - reach.inner); t <= toEdge + reach.outer * Math.SQRT2; t += 1) {
    const dx = Math.max(0, Math.abs(half + ux * t - bx) - cfg.clearingJitter)
    const dz = Math.max(0, Math.abs(half + uz * t - bz) - cfg.clearingJitter)
    nearest = Math.min(nearest, Math.hypot(dx, dz))
  }
  return (Math.max(0, nearest - cfg.clearingRadius[1]) / RUN_SPEED) * TRAVEL_SLACK
}

/**
 * Keeps the server's idea of where you are in step with where you're standing: tells it when you
 * walk out of a clearing and into another, one request at a time, and backs off when it says no.
 *
 * send: {depart(), arrive(roomId)}, each returning false if it couldn't be sent (offline).
 */
export function createTravelSync(send, { now = () => Date.now(), retryMs = 4000 } = {}) {
  let pending = null // {kind: 'depart' | 'arrive', room, at}
  const holdUntil = new Map() // clearing id -> don't ask to arrive there again before this time

  return {
    /**
     * here: id of the glade you're standing in, or null on the paths.
     * server: {known, room}: whether the server has said where you are yet, and the clearing it has
     * you in (null on the paths). Returns 'depart' or 'arrive' if it sent something.
     */
    step(here, server) {
      if (!server.known) return null
      const t = now()
      if (pending) {
        const settled = pending.kind === 'depart' ? server.room === null : server.room === pending.room
        if (!settled && t - pending.at < retryMs) return null // still waiting for an answer
        pending = null
      }
      if (server.room && server.room !== here) {
        if (!send.depart()) return null
        pending = { kind: 'depart', at: t }
        return 'depart'
      }
      if (!server.room && here && t >= (holdUntil.get(here) ?? 0)) {
        if (!send.arrive(here)) return null
        pending = { kind: 'arrive', room: here, at: t }
        return 'arrive'
      }
      return null
    },

    /** The server turned an arrival away ({code, room_id, retry_after}): wait before asking again. */
    refused({ code, room_id: roomId, retry_after: retryAfter }) {
      if (pending?.kind === 'arrive' && pending.room === roomId) pending = null
      const wait = code === 'too_soon' ? (retryAfter ?? 1) * 1000 + 150 : code === 'clearing_full' ? 5000 : 3000
      holdUntil.set(roomId, now() + wait)
    },

    /** A new connection: nothing is in flight any more. */
    reset() {
      pending = null
      holdUntil.clear()
    },
  }
}
