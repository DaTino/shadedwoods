/**
 * Purely decorative detail (trees, undergrowth, floor mottling), grown from the map's seed.
 * Nothing here affects where you can walk, so in production the client can generate it
 * locally instead of the server sending it, and it needn't match across platforms.
 */
import { dist, makeSpatialHash } from './geometry.js'
import { makeRng } from './rng.js'

export const DECOR_PADDING = 30 // forest beyond the map edge, so the woods don't just stop

export function generateDecor(woods) {
  const rng = makeRng(`${woods.seed}/decor`)
  const pad = DECOR_PADDING
  const paths = makeSpatialHash(6)
  woods.edges.forEach((e) => e.points.forEach((p) => paths.add(p)))
  const water = makeSpatialHash(6)
  woods.stream.points.forEach((p) => water.add(p))
  const clearOf = (p, r) =>
    paths.nearest(p, 12) > 2.4 + r * 0.55 &&
    water.nearest(p, 14) > woods.stream.width / 2 + 1.5 + r * 0.5 &&
    woods.clearings.every((c) => dist(p, [c.x, c.z]) > c.r + 1.5 + r * 0.6) &&
    woods.landmarks.every((l) => dist(p, [l.x, l.z]) > 4 + r * 0.5)

  const trees = []
  const STEP = 6.2
  for (let x = -pad; x < woods.size + pad; x += STEP) {
    for (let z = -pad; z < woods.size + pad; z += STEP) {
      const p = [x + rng.range(-2.6, 2.6), z + rng.range(-2.6, 2.6)]
      const r = rng.range(2.6, 4.8)
      if (clearOf(p, r)) trees.push({ x: p[0], z: p[1], r, tone: rng.next() })
    }
  }
  trees.sort((a, b) => a.z - b.z)

  // Ferns and brush along path edges and glade rims
  const ferns = []
  for (const e of woods.edges) {
    for (let i = 0; i < e.points.length; i += 3) {
      if (!rng.chance(0.35)) continue
      const [x, z] = e.points[i]
      const a = rng.range(0, Math.PI * 2)
      const off = rng.range(2.4, 4)
      const p = [x + Math.cos(a) * off, z + Math.sin(a) * off]
      if (paths.nearest(p, 6) > 2 && water.nearest(p, 8) > woods.stream.width / 2 + 0.5) ferns.push({ x: p[0], z: p[1], r: rng.range(0.6, 1.3), rot: rng.range(0, Math.PI) })
    }
  }

  const span = woods.size + pad * 2
  const specks = Array.from({ length: Math.round((2200 * span * span) / 390 ** 2) }, () => ({
    x: rng.range(-pad, woods.size + pad),
    z: rng.range(-pad, woods.size + pad),
    r: rng.range(1.5, 7),
    rot: rng.range(0, Math.PI),
    dark: rng.chance(0.55),
  }))

  return { padding: pad, trees, ferns, specks }
}
