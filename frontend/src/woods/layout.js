/**
 * Where everything stands in the twilight woods: trees, undergrowth, landmarks, the hill's summit,
 * and each clearing's set piece (after its painting) with markers at every path into it. Also what
 * blocks walking. Pure data (no Three.js), so the walker's collision and the renderer agree.
 *
 * boards: {sprite, x, z, w (world width; height follows the sprite's aspect), y?, shade?, opacity?}
 */
import { cumulative, makeSpatialHash, pointAt } from './map/geometry.js'
import { makeRng } from './map/rng.js'
import { themeOf } from './clearings.js'
import { chooseHill } from './terrain.js'

// Fall: evergreens hold their green; the broadleaves have turned, or stand bare.
const TREE_KINDS = [
  { kind: 'pine', weight: 0.3, variants: 3, width: 1.6 },
  { kind: 'oak', weight: 0.17, variants: 3, width: 2.0 },
  { kind: 'maple', weight: 0.08, variants: 2, width: 1.7 },
  { kind: 'birch', weight: 0.08, variants: 2, width: 0.9 },
  { kind: 'bare', weight: 0.25, variants: 3, width: 1.9 },
  { kind: 'dead', weight: 0.12, variants: 2, width: 1.6 },
]

export const SUMMIT_NAME = 'Moonrise Knoll'

export function layoutWoods(woods, decor, { hill = chooseHill(woods) } = {}) {
  const rng = makeRng(`${woods.seed}/layout`)
  const boards = []
  const solids = []
  const ponds = []
  const hearths = []
  const paths = makeSpatialHash(6)
  woods.edges.forEach((e) => e.points.forEach((p) => paths.add(p)))
  const clearOfPaths = (x, z, gap = 2.6) => paths.nearest([x, z], gap + 6) > gap

  const add = (sprite, x, z, w, extra = {}) => boards.push({ sprite, x, z, w, ...extra })
  const solid = (x, z, r) => solids.push({ x, z, r })
  const summit = { x: hill.x, z: hill.z, r: hill.r * 0.3, name: SUMMIT_NAME }

  // trees, thinned on the hilltop so you can see the sky
  for (const t of decor.trees) {
    if (Math.hypot(t.x - summit.x, t.z - summit.z) < summit.r) continue
    let roll = rng.next()
    const spec = TREE_KINDS.find((k) => (roll -= k.weight) < 0) || TREE_KINDS[0]
    add(`${spec.kind}_${rng.int(0, spec.variants - 1)}`, t.x, t.z, t.r * spec.width, { shade: 0.82 + t.tone * 0.3 })
    solid(t.x, t.z, 0.35 + t.r * 0.07)
  }
  const inHollow = (x, z) =>
    woods.clearings.some((c) => themeOf(c.id).hollow && Math.hypot(x - c.x, z - c.z) < c.r * 1.3)
  for (const f of decor.ferns) {
    if (inHollow(f.x, f.z)) add(`fern_${rng.int(0, 1)}`, f.x, f.z, 1.3 + f.r * 0.6)
    else if (rng.chance(0.72)) add(`bracken_${rng.int(0, 1)}`, f.x, f.z, 1.3 + f.r * 0.6)
    else add(`bush_${rng.int(0, 1)}`, f.x, f.z, 1.4 + f.r * 0.6)
  }

  // the summit: a cairn, one bare tree, a few stones (nudged off any path that crosses the top)
  const clearSpot = (x, z, gap) => {
    for (let d = 0; d <= summit.r; d += 1.5) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
        const px = x + Math.cos(a) * d
        const pz = z + Math.sin(a) * d
        if (clearOfPaths(px, pz, gap)) return [px, pz]
        if (d === 0) break
      }
    }
    return [x, z]
  }
  const [cx, cz] = clearSpot(summit.x, summit.z, 2.6)
  add('cairn', cx, cz, 1.5)
  solid(cx, cz, 0.7)
  const [tx, tz] = clearSpot(cx + 4, cz - 3, 2.6)
  add('bare_0', tx, tz, 6.5)
  solid(tx, tz, 0.5)
  for (let i = 0; i < 4; i += 1) {
    const a = rng.range(0, Math.PI * 2)
    const d = rng.range(3, summit.r * 0.9)
    add(`boulder_${i % 2}`, summit.x + Math.cos(a) * d, summit.z + Math.sin(a) * d, rng.range(1.6, 2.6))
  }

  // landmarks at the ends of trails
  for (const end of woods.landmarks) {
    // Stand the landmark just past the end of its trail, so the trail leads up to it.
    const l = { ...end, ...beyondTrailEnd(woods, end, end.kind === 'mushrooms' ? 1.2 : 2.2) }
    switch (l.kind) {
      case 'stone':
        add(`stone_${rng.int(0, 2)}`, l.x, l.z, 1.3)
        solid(l.x, l.z, 0.6)
        break
      case 'mushrooms':
        for (let i = 0; i < 9; i += 1) {
          const a = (i / 9) * Math.PI * 2
          add('mushroom', l.x + Math.cos(a) * 1.7, l.z + Math.sin(a) * 1.7, 0.45)
        }
        break
      case 'hollow':
        add('hollow', l.x, l.z, 4.4)
        solid(l.x, l.z, 1.4)
        break
      case 'shrine':
        add('shrine', l.x, l.z, 1.6)
        solid(l.x, l.z, 0.8)
        break
      case 'log':
        add('log', l.x, l.z, 4)
        solid(l.x - 1, l.z, 0.7)
        solid(l.x + 1, l.z, 0.7)
        break
      case 'well':
        add('well', l.x, l.z, 2.5)
        solid(l.x, l.z, 1.2)
        break
      case 'bank':
        for (let i = 0; i < 4; i += 1) add(`reeds_${i % 2}`, l.x + rng.range(-2, 2), l.z + rng.range(-2, 2), 1.2)
        break
      default:
        break
    }
  }

  for (const c of woods.clearings) stageClearing(c, { woods, rng, add, solid, ponds, hearths, clearOfPaths })

  return { boards, solids, ponds, hearths, summit }
}

/** Build one clearing's set piece, after its painting. */
function stageClearing(c, { woods, rng, add, solid, ponds, hearths, clearOfPaths }) {
  const theme = themeOf(c.id)
  const away = largestGapAngle(c)
  const at = (angle, radius) => [c.x + Math.cos(angle) * radius, c.z + Math.sin(angle) * radius]
  const ring = (n, radius, place, jitter = 0) => {
    for (let i = 0; i < n; i += 1) {
      const a = away + (i / n) * Math.PI * 2 + rng.range(-jitter, jitter)
      const [x, z] = at(a, typeof radius === 'function' ? radius() : radius)
      place(x, z, i)
    }
  }
  const scatter = (n, lo, hi, place) => ring(n, () => rng.range(lo, hi) * c.r, place, Math.PI)
  const ifClear = (fn, gap) => (x, z, i) => clearOfPaths(x, z, gap) && fn(x, z, i)
  const mists = (n, lo = 0.2, hi = 1.1) =>
    scatter(n, lo, hi, (x, z) => add('mist', x, z, rng.range(6, 10), { y: rng.range(0, 0.4), opacity: rng.range(0.3, 0.45) }))
  const hearth = (x, z) => hearths.push({ clearing: c.id, x, z, focal: theme.focal })

  // markers either side of every path into the clearing, just past the rim
  for (const m of c.mouths || []) {
    const e = woods.edges.find((edge) => edge.id === m.edge)
    if (!e) continue
    const pts = e.a === c.id ? e.points : [...e.points].reverse()
    const cum = cumulative(pts)
    const p = pointAt(pts, cum, Math.min(c.r + 1.6, cum[cum.length - 1]))
    for (const side of [-1, 1]) {
      const x = p.x - p.tz * side * 2.9
      const z = p.z + p.tx * side * 2.9
      if (clearOfPaths(x, z, 2.2)) gateway(theme.gateway, x, z, { add, solid, rng })
    }
  }

  switch (c.id) {
    case 'clearing_1': { // Mossy Clearing: a still pool in a hollow of moss, fireflies
      const [px, pz] = at(away, c.r * 0.38)
      const r = c.r * 0.3
      ponds.push({ x: px, z: pz, r })
      hearth(px, pz)
      ring(5, r + 0.5, (x, z, i) => i % 2 && add(`reeds_${i % 2}`, x, z, 1.1), 0.4)
      ring(4, c.r * 0.82, ifClear((x, z) => {
        add(`boulder_${rng.int(0, 1)}`, x, z, 2.6)
        solid(x, z, 0.9)
      }), 0.3)
      scatter(12, 0.5, 1, ifClear((x, z) => add(`fern_${rng.int(0, 1)}`, x, z, 1.7), 1.5))
      mists(theme.mist, 0.1, 0.6)
      break
    }
    case 'clearing_2': { // Fern Hollow: ferns crowd the hollow between giant roots
      hearth(c.x, c.z)
      ring(7, 1.6, (x, z) => add('mushroom', x, z, 0.5), 0)
      scatter(28, 0.3, 0.98, ifClear((x, z) => add('fern_big', x, z, rng.range(2, 2.8)), 1.6))
      ring(6, c.r * 0.98, ifClear((x, z) => add('roots', x, z, 3.6), 2.4), 0.2)
      for (const side of [-0.7, 0.7]) {
        const [x, z] = at(away + side, c.r * 1.05)
        if (clearOfPaths(x, z, 3)) {
          add('hollow', x, z, 5.2)
          solid(x, z, 1.6)
        }
      }
      mists(theme.mist)
      break
    }
    case 'clearing_3': { // Twilight Grove: violet air, figures waiting at the far end
      hearth(c.x, c.z)
      for (const side of [-1, 1]) {
        const [x, z] = at(away + side * 0.28, c.r * 0.78)
        add('hooded', x, z, 1.15)
        solid(x, z, 0.4)
      }
      scatter(30, 0.25, 0.95, ifClear((x, z) => add('flower', x, z, 0.55), 1.2))
      ring(4, c.r * 0.95, ifClear((x, z) => {
        add(`birch_${rng.int(0, 1)}`, x, z, 3.2)
        solid(x, z, 0.45)
      }), 0.3)
      mists(theme.mist, 0.4, 1.1)
      break
    }
    case 'clearing_4': { // Stone Circle: tall stones keeping a small white fire
      hearth(c.x, c.z)
      ring(7, c.r * 0.62, ifClear((x, z) => {
        add(`megalith_${rng.int(0, 1)}`, x, z, 1.7)
        solid(x, z, 0.7)
      }, 2.2))
      scatter(5, 0.8, 1, ifClear((x, z) => add(`boulder_${rng.int(0, 1)}`, x, z, 1.3), 1.8))
      mists(theme.mist, 0.5, 1.1)
      break
    }
    case 'clearing_5': { // Deep Shade: the dark is thickest here
      hearth(c.x, c.z)
      const [x, z] = at(away, c.r * 0.62)
      add('yew', x, z, 10)
      solid(x, z, 1.6)
      ring(5, c.r * 0.95, ifClear((dx, dz) => {
        add(`dead_${rng.int(0, 1)}`, dx, dz, 4.5)
        solid(dx, dz, 0.45)
      }, 2.4), 0.3)
      scatter(8, 0.5, 0.95, ifClear((fx, fz) => add(`bracken_${rng.int(0, 1)}`, fx, fz, 1.6), 1.5))
      mists(theme.mist, 0.2, 1)
      break
    }
    case 'clearing_6': { // Bramble Edge: thorn walls, one lantern hanging in them
      const [lx, lz] = at(away, c.r * 0.3)
      hearth(lx, lz)
      add('lantern_hang', lx, lz, 2.5)
      solid(lx, lz, 0.35)
      scatter(18, 0.72, 0.98, ifClear((x, z) => {
        add(`bramble_${rng.int(0, 1)}`, x, z, 2.8)
        solid(x, z, 0.8)
      }, 2.6))
      ring(5, c.r * 0.9, ifClear((x, z) => {
        add('bramble_tall', x, z, 2.4)
        solid(x, z, 0.7)
      }, 2.6), 0.4)
      mists(theme.mist)
      break
    }
    case 'clearing_7': { // Elder Boughhall: an old tree holds the way open
      const [ex, ez] = at(away, c.r * 0.62)
      add('elder', ex, ez, 13)
      solid(ex, ez, 1.9)
      for (const side of [-1, 1]) {
        const [rx, rz] = at(away + side * 0.5, c.r * 0.55)
        if (clearOfPaths(rx, rz, 2)) add('roots', rx, rz, 3.8)
      }
      const [lx, lz] = at(away, c.r * 0.3)
      hearth(lx, lz)
      add('lantern_ground', lx, lz, 0.6)
      scatter(8, 0.5, 1, ifClear((x, z) => add(`fern_${rng.int(0, 1)}`, x, z, 1.6), 1.5))
      mists(theme.mist)
      break
    }
    case 'clearing_8': { // Veilwood: trees in rows into the mist, one light at the end
      hearth(c.x, c.z)
      add('lantern', c.x, c.z, 0.9)
      solid(c.x, c.z, 0.3)
      scatter(11, 0.4, 0.88, ifClear((x, z) => add('veil', x, z, 0.85, { y: 0.5, opacity: 0.55 }), 1.5))
      ring(8, c.r * 0.98, ifClear((x, z) => {
        add('pole', x, z, 2.4)
        solid(x, z, 0.35)
      }, 2.6), 0.1)
      plantAvenues(c, woods, { add, solid, clearOfPaths })
      mists(theme.mist, 0.3, 1.4)
      break
    }
    case 'clearing_9': { // Dimwater Reach: the water carries the lantern light
      const [px, pz] = at(away, c.r * 0.52)
      const r = c.r * 0.36
      ponds.push({ x: px, z: pz, r })
      const [lx, lz] = at(away, c.r * 0.52 - r - 1.1) // on the near bank, so its light falls on the water
      hearth(lx, lz)
      add('lantern', lx, lz, 0.9)
      solid(lx, lz, 0.3)
      ring(10, r + 0.6, (x, z, i) => add(`reeds_${i % 2}`, x, z, 1.3), 0.2)
      ring(5, r + 1.6, (x, z) => add(`boulder_${rng.int(0, 1)}`, x, z, 1.2), 0.5)
      mists(theme.mist, 0.2, 0.8)
      break
    }
    default:
      hearth(c.x, c.z)
  }
  // every hearth is solid underfoot (you can't walk into a fire or a pool)
  const h = hearths[hearths.length - 1]
  if (theme.focal !== 'pool') solid(h.x, h.z, theme.focal.startsWith('lantern') ? 0.3 : 0.7)
}

function gateway(kind, x, z, { add, solid, rng }) {
  switch (kind) {
    case 'boulder':
      add(`boulder_${rng.int(0, 1)}`, x, z, 2.2)
      solid(x, z, 0.75)
      break
    case 'roots':
      add('roots', x, z, 3)
      break
    case 'hooded':
      add('hooded', x, z, 1.05)
      solid(x, z, 0.35)
      break
    case 'stone':
      add(`stone_${rng.int(0, 2)}`, x, z, 1.15)
      solid(x, z, 0.45)
      break
    case 'deadtree':
      add(`dead_${rng.int(0, 1)}`, x, z, 4)
      solid(x, z, 0.4)
      break
    case 'bramble':
      add('bramble_tall', x, z, 2.2)
      solid(x, z, 0.6)
      break
    case 'lantern':
      add('lantern', x, z, 0.9)
      solid(x, z, 0.25)
      break
    case 'pole':
      add('pole', x, z, 2.3)
      solid(x, z, 0.35)
      break
    case 'reeds':
      add(`reeds_${rng.int(0, 1)}`, x, z, 1.4)
      break
    default:
      break
  }
}

/** Line the paths approaching a clearing with tall straight trees (Veilwood's colonnades). */
function plantAvenues(c, woods, { add, solid, clearOfPaths }) {
  for (const e of woods.edges) {
    if (e.a !== c.id && e.b !== c.id) continue
    const pts = e.a === c.id ? e.points : [...e.points].reverse()
    const cum = cumulative(pts)
    for (let s = c.r + 4; s < Math.min(cum[cum.length - 1] - 4, c.r + 30); s += 4.5) {
      const p = pointAt(pts, cum, s)
      for (const side of [-1, 1]) {
        const x = p.x - p.tz * side * 3.6
        const z = p.z + p.tx * side * 3.6
        if (!clearOfPaths(x, z, 2.4)) continue
        add('pole', x, z, 2.3, { shade: 0.9 })
        solid(x, z, 0.35)
      }
    }
  }
}

function beyondTrailEnd(woods, landmark, distance) {
  const edge = woods.edges.find((e) => e.a === landmark.node || e.b === landmark.node)
  if (!edge) return { x: landmark.x, z: landmark.z }
  const pts = edge.b === landmark.node ? edge.points : [...edge.points].reverse()
  const [ax, az] = pts[Math.max(0, pts.length - 4)]
  const [bx, bz] = pts[pts.length - 1]
  const len = Math.hypot(bx - ax, bz - az) || 1
  return { x: bx + ((bx - ax) / len) * distance, z: bz + ((bz - az) / len) * distance }
}

/** The direction (radians) furthest from every path leaving the clearing. */
export function largestGapAngle(c) {
  const angles = (c.mouths || []).map((m) => m.angle).sort((a, b) => a - b)
  if (!angles.length) return -Math.PI / 2
  let best = { gap: -1, mid: 0 }
  angles.forEach((a, i) => {
    const next = i === angles.length - 1 ? angles[0] + Math.PI * 2 : angles[i + 1]
    if (next - a > best.gap) best = { gap: next - a, mid: (a + next) / 2 }
  })
  return best.mid
}
