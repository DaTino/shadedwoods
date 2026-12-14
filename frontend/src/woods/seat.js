/**
 * The view from where you sit in a clearing: a settled look at the fire (or pool, or lantern) and
 * everyone gathered round it, from whichever side sees them best. Pure (no Three.js, no DOM), so it
 * can be tested in Node.
 */
export const CIRCLE = 5.5 // the furthest out a shade hovers round the gathering point
const DISTANCES = [9, 8, 7.2]
const BEARINGS = 32
const EYE = 2.7 // above the ground: a little raised, so those nearest don't hide the rest
const SEE_THROUGH = new Set(['mist', 'veil'])
const LOW = 0.9 // things no taller than this don't get in the way

/** How much stands between a camera at (x, z) and the circle round the hearth. */
function inTheWay(x, z, distance, hearth, things) {
  const fx = (hearth.x - x) / distance
  const fz = (hearth.z - z) / distance
  let blocked = 0
  for (const b of things) {
    const dx = b.x - x
    const dz = b.z - z
    const depth = dx * fx + dz * fz
    if (depth < 0.3 || depth > distance - 1) continue // behind you, or at the fire or past it
    const aside = Math.abs(dx * fz - dz * fx) - b.w / 2
    if (aside > (CIRCLE * depth) / distance + 0.4) continue // off to the side of the circle
    blocked += (b.w * b.tall) / (depth * depth)
  }
  return blocked
}

/**
 * hearth: {x, z}; clearing: {x, z, r}; boards: the woods' billboards ({sprite, x, z, w});
 * height(x, z): the ground; tallOf(board): how high it stands.
 * -> {from: [x, y, z], at: [x, y, z], blocked}
 */
export function seatedView({ hearth, clearing, boards, height, tallOf }) {
  const things = boards
    .filter((b) => Math.hypot(b.x - hearth.x, b.z - hearth.z) < DISTANCES[0] + 2 && !SEE_THROUGH.has(b.sprite))
    .map((b) => ({ x: b.x, z: b.z, w: b.w, tall: tallOf(b) }))
    .filter((b) => b.tall > LOW)
  let best = null
  for (const distance of DISTANCES) {
    for (let i = 0; i < BEARINGS; i += 1) {
      const a = (i / BEARINGS) * Math.PI * 2
      const x = hearth.x + Math.cos(a) * distance
      const z = hearth.z + Math.sin(a) * distance
      const blocked = inTheWay(x, z, distance, hearth, things)
      // stay inside the glade, and no closer than you need to be
      const outside = Math.max(0, Math.hypot(x - clearing.x, z - clearing.z) - (clearing.r - 0.5))
      const cost = blocked + outside * 3 + (DISTANCES[0] - distance) * 0.15
      if (!best || cost < best.cost - 1e-9) best = { x, z, blocked, cost }
    }
  }
  const ground = height(hearth.x, hearth.z)
  return {
    from: [best.x, Math.max(height(best.x, best.z), ground) + EYE, best.z],
    at: [hearth.x, ground + 1, hearth.z],
    blocked: best.blocked,
  }
}
