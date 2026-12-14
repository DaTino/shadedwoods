/**
 * A skipped stone, simply and generously: thrown low and fast, it skips when it meets the water
 * flat enough and fast enough, losing a little speed each time, until it sinks (or lands on a
 * beach). Pure (no Three.js), so it's testable.
 *
 * power, spin, flatness: 0..1. tilt: degrees (about 20 is best).
 * water(x, z) -> the water's level there, or null on land. ground(x, z) -> the land's height.
 */
export const GRAVITY = 9.8
export const BEST_TILT = 20

/** How good a tilt is, 0..1: perfect at 20°, nothing past 40° either way. */
export function tiltQuality(tilt) {
  return Math.max(0, Math.min(1, 1 - Math.abs(tilt - BEST_TILT) / 22))
}

export function createThrow({ x, y, z, heading, power, tilt, spin, flatness = 0.7, water, ground }) {
  const speed = 9 + 12 * power
  const lift = 0.12 // thrown just above level
  const quality = tiltQuality(tilt)
  const s = {
    x,
    y,
    z,
    vh: speed * Math.cos(lift),
    vy: speed * Math.sin(lift),
    dirX: Math.cos(heading),
    dirZ: Math.sin(heading),
    skips: 0,
    done: false,
    end: null, // 'sank' | 'landed'
    t: 0,
  }
  // each skip keeps this much of the stone's speed
  const keep = Math.min(0.88, 0.6 + 0.13 * spin + 0.1 * quality + 0.05 * flatness)

  return {
    state: s,
    /** Advance dt seconds. Returns events: {e: 'skip' | 'sink' | 'land', x, z}. */
    step(dt) {
      const events = []
      if (s.done) return events
      const n = Math.max(1, Math.ceil(dt / 0.01))
      for (let k = 0; k < n && !s.done; k += 1) {
        const h = dt / n
        s.t += h
        s.vy -= GRAVITY * h
        s.x += s.dirX * s.vh * h
        s.z += s.dirZ * s.vh * h
        s.y += s.vy * h
        const level = water(s.x, s.z)
        if (level === null) {
          if (s.y <= ground(s.x, s.z)) {
            s.y = ground(s.x, s.z)
            s.done = true
            s.end = 'landed'
            events.push({ e: 'land', x: s.x, z: s.z })
          }
          continue
        }
        if (s.y > level || s.vy > 0) continue
        // it meets the water: flat enough, fast enough and shallow enough, and it skips
        const shallow = Math.abs(s.vy) < s.vh * 0.9
        if (quality > 0.15 && s.vh > 3.6 && shallow) {
          s.skips += 1
          s.y = level
          s.vy = Math.abs(s.vy) * (0.45 + 0.25 * quality)
          s.vh *= keep - (1 - quality) * 0.12
          events.push({ e: 'skip', x: s.x, z: s.z, n: s.skips })
        } else {
          s.y = level
          s.done = true
          s.end = 'sank'
          events.push({ e: 'sink', x: s.x, z: s.z })
        }
      }
      return events
    },
  }
}
