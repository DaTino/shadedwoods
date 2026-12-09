/**
 * Free roaming, Doom style: turn and walk anywhere between the trees. Trunks and props push you
 * aside (you slide along them), the stream can only be crossed on a bridge or stepping stones,
 * and the lake round the island holds you in: you can walk the beaches to the water's edge.
 * Pure JS: no Three.js, so it's testable in Node.
 *
 * yaw 0 faces east (+x); positive yaw turns right (towards +z, south).
 */
import { closestPoint, cumulative, makeSpatialHash } from './map/geometry.js'

export const EYE_HEIGHT = 1.6
export const WALK_SPEED = 6 // units/s; an unhurried wander
export const RUN_SPEED = 10
export const TURN_SPEED = 2.2 // rad/s
export const PITCH_LIMITS = [-0.65, 1.35] // look down ~37°, up ~77° (to the stars)
export const PLAYER_RADIUS = 0.45

export function createController(woods, layout, { padding = 30, start } = {}) {
  const solids = makeSpatialHash(4)
  layout.solids.forEach((s) => solids.add([s.x, s.z], s))
  const stream = woods.stream.points
  const streamCum = cumulative(stream)
  const bound = { lo: -padding + 3, hi: woods.size + padding - 3 }
  const shore = layout.shore
  let obstacles = [] // things that come and go (boats on the shore): [{x, z, r}]

  const first = woods.clearings[0]
  const state = {
    x: start?.x ?? first.x + 7.5,
    z: start?.z ?? first.z,
    yaw: start?.yaw ?? Math.PI, // facing the campfire
    pitch: 0, // radians; up is positive
    bob: 0,
    moving: false,
  }

  function onCrossing(x, z) {
    for (const b of woods.bridges) {
      const dx = x - b.x
      const dz = z - b.z
      const along = dx * Math.cos(b.angle) + dz * Math.sin(b.angle)
      const across = -dx * Math.sin(b.angle) + dz * Math.cos(b.angle)
      const halfWidth = b.kind === 'bridge' ? 1.9 : 1.3
      if (Math.abs(along) <= b.span / 2 + 1 && Math.abs(across) <= halfWidth) return true
    }
    return false
  }

  /** Is (x, z) somewhere you can't stand? */
  function wet(x, z) {
    if (layout.ponds.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + PLAYER_RADIUS)) return true
    const d = closestPoint(stream, streamCum, [x, z]).d
    return d < woods.stream.width / 2 + PLAYER_RADIUS * 0.5 && !onCrossing(x, z)
  }

  function pushOutOfSolids(x, z) {
    for (let pass = 0; pass < 2; pass += 1) {
      for (const s of [...solids.query([x, z], 4), ...obstacles]) {
        const dx = x - s.x
        const dz = z - s.z
        const d = Math.hypot(dx, dz)
        const min = s.r + PLAYER_RADIUS
        if (d < min) {
          const k = d > 1e-6 ? min / d : 1
          x = s.x + (d > 1e-6 ? dx * k : min)
          z = s.z + (d > 1e-6 ? dz * k : 0)
        }
      }
    }
    return [x, z]
  }

  function free(x, z) {
    if (x < bound.lo || x > bound.hi || z < bound.lo || z > bound.hi) return false
    if (shore && !shore.walkable(x, z)) return false // the lake
    return !wet(x, z)
  }

  function tryMove(dx, dz) {
    for (const [mx, mz] of [
      [dx, dz],
      [dx, 0],
      [0, dz],
    ]) {
      if (!mx && !mz) continue
      const [x, z] = pushOutOfSolids(state.x + mx, state.z + mz)
      if (free(x, z) && Math.hypot(x - state.x, z - state.z) <= Math.hypot(dx, dz) * 1.5 + 0.05) {
        state.x = x
        state.z = z
        return true
      }
    }
    return false
  }

  return {
    state,
    wet,
    onCrossing,

    /** input: {forward, strafe, turn} each in [-1, 1], run: boolean. */
    update(dt, input) {
      state.yaw += (input.turn || 0) * TURN_SPEED * dt
      const fx = Math.cos(state.yaw)
      const fz = Math.sin(state.yaw)
      let mx = fx * (input.forward || 0) - fz * (input.strafe || 0)
      let mz = fz * (input.forward || 0) + fx * (input.strafe || 0)
      const len = Math.hypot(mx, mz)
      if (len > 1) {
        mx /= len
        mz /= len
      }
      const speed = (input.run ? RUN_SPEED : WALK_SPEED) * dt
      state.moving = len > 0.05 && tryMove(mx * speed, mz * speed)
      if (state.moving) state.bob += speed * 1.15
      return state
    },

    turnBy(radians) {
      state.yaw += radians
    },

    /** Replace the moving obstacles (e.g. the boats pulled up on the shore). */
    setObstacles(list) {
      obstacles = list
    },

    lookBy(radians) {
      state.pitch = Math.max(PITCH_LIMITS[0], Math.min(PITCH_LIMITS[1], state.pitch + radians))
    },
  }
}
