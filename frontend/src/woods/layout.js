/**
 * Where everything stands in the twilight woods: trees, undergrowth, the hill's summit, the minor
 * places (sites.js), the beaches round the island (shore.js), and each clearing's set piece (after its painting) with markers at every path
 * into it. Also what blocks walking. Pure data (no Three.js), so the walker's collision and the
 * renderer agree.
 *
 * boards: {sprite, x, z, w (world width; height follows the sprite's aspect), y?, shade?, opacity?,
 *          wet? (stands in the lake: its base just under the surface)}
 */
import { cumulative, makeSpatialHash, pointAt } from './map/geometry.js'
import { makeRng } from './map/rng.js'
import { themeOf } from './clearings.js'
import { createShore } from './shore.js'
import { placeSites } from './sites.js'
import { gateFacing, gateLocal, pillarsOf } from './beyond.js'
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

export function layoutWoods(
  woods,
  decor,
  { hill = chooseHill(woods), shore = createShore(woods, { hill }), sites = placeSites(woods, { hill, shore }) } = {},
) {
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

  // trees, thinned on the hilltop so you can see the sky, and clear of each site's little glade
  const inSite = (x, z, margin) => sites.some((st) => Math.hypot(x - st.x, z - st.z) < st.clear + margin)
  for (const t of decor.trees) {
    if (Math.hypot(t.x - summit.x, t.z - summit.z) < summit.r) continue
    if (inSite(t.x, t.z, t.r * 0.35)) continue
    // the forest thins out towards the beach, and stops short of it
    const edge = shore.edge(t.x, t.z)
    if (edge > -1 - t.r * 0.25 || (edge > -7 && rng.chance((edge + 7) / 12))) continue
    let roll = rng.next()
    const spec = TREE_KINDS.find((k) => (roll -= k.weight) < 0) || TREE_KINDS[0]
    add(`${spec.kind}_${rng.int(0, spec.variants - 1)}`, t.x, t.z, t.r * spec.width, { shade: 0.82 + t.tone * 0.3 })
    solid(t.x, t.z, 0.35 + t.r * 0.07)
  }
  const inHollow = (x, z) =>
    woods.clearings.some((c) => themeOf(c.id).hollow && Math.hypot(x - c.x, z - c.z) < c.r * 1.3)
  for (const f of decor.ferns) {
    if (inSite(f.x, f.z, 0) || shore.edge(f.x, f.z) > -0.5) continue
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

  stageShore(shore, { rng, add, solid })

  // where a trail just ends at the water
  for (const l of woods.landmarks) {
    if (l.kind !== 'bank') continue
    for (let i = 0; i < 4; i += 1) add(`reeds_${i % 2}`, l.x + rng.range(-2, 2), l.z + rng.range(-2, 2), 1.2)
  }
  // the minor places, at trail ends and out in the woods
  for (const site of sites) stageSite(site, { rng, add, solid, ponds, seed: woods.seed })

  for (const c of woods.clearings) stageClearing(c, { woods, rng, add, solid, ponds, hearths, clearOfPaths })

  return { boards, solids, ponds, hearths, summit, sites, shore }
}

/**
 * The beaches: dune grass and driftwood on the sand, boulders on the rocky stretches (some out in
 * the shallows, half under the water), a mix of both on the shingle between.
 */
function stageShore(shore, { rng, add, solid }) {
  for (const s of shore.ring(2.6)) {
    const [fx, fz] = s.forest
    const [wx, wz] = s.waterline
    const across = (u) => [fx + (wx - fx) * u + rng.range(-1, 1), fz + (wz - fz) * u + rng.range(-1, 1)]
    const boulder = (u, size) => {
      const [x, z] = across(u)
      // past the waterline it stands just under the surface, so it breaks the water
      add(`boulder_${rng.int(0, 1)}`, x, z, size, u > 1 ? { wet: true } : {})
      if (u < 1) solid(x, z, size * 0.3)
    }
    if (s.kind === 'sand') {
      if (rng.chance(0.3)) add(`reeds_${rng.int(0, 1)}`, ...across(rng.range(0, 0.3)), rng.range(1, 1.5)) // dune grass
      if (rng.chance(0.035)) {
        const [x, z] = across(rng.range(0.35, 0.75))
        add('log', x, z, rng.range(2.6, 4)) // driftwood
        solid(x, z, 0.6)
      }
      if (rng.chance(0.03)) boulder(rng.range(0.4, 1.2), rng.range(0.8, 1.4))
    } else if (s.kind === 'shingle') {
      if (rng.chance(0.35)) boulder(rng.range(0.1, 1.1), rng.range(0.7, 1.6))
      if (rng.chance(0.08)) add(`reeds_${rng.int(0, 1)}`, ...across(rng.range(0, 0.2)), 1.1)
    } else {
      const n = rng.int(1, 2)
      for (let i = 0; i < n; i += 1) boulder(rng.range(0.05, 1.35), rng.range(1, 3.2))
    }
  }
}

/** One minor place's props (see SITE_KINDS in sites.js). */
function stageSite(site, { rng, add, solid, ponds, seed }) {
  const { kind, x, z } = site
  const around = (n, r, place, start = rng.range(0, Math.PI * 2)) => {
    for (let i = 0; i < n; i += 1) {
      const a = start + (i / n) * Math.PI * 2
      place(x + Math.cos(a) * r, z + Math.sin(a) * r, i)
    }
  }
  const near = (spread) => [x + rng.range(-spread, spread), z + rng.range(-spread, spread)]
  switch (kind) {
    case 'stone':
      add(`stone_${rng.int(0, 2)}`, x, z, 1.3)
      solid(x, z, 0.6)
      break
    case 'mushrooms':
      around(9, 1.7, (mx, mz) => add('mushroom', mx, mz, 0.45), 0)
      break
    case 'hollow':
      add('hollow', x, z, 4.4)
      solid(x, z, 1.4)
      break
    case 'shrine':
      add('shrine', x, z, 1.6)
      solid(x, z, 0.8)
      break
    case 'log':
      add('log', x, z, 4)
      solid(x - 1, z, 0.7)
      solid(x + 1, z, 0.7)
      add(`fern_${rng.int(0, 1)}`, x + 1.6, z + 1.2, 1.3)
      break
    case 'well':
      add('well', x, z, 2.5)
      solid(x, z, 1.2)
      break
    case 'arch': {
      // real stone now (drawn by gateway.js), standing the way it faces today: walk through its
      // opening, or round it, but not through its pillars
      site.yaw = gateFacing(seed, site.id)
      for (const p of pillarsOf(site)) solid(p.x, p.z, p.r)
      for (let i = 0; i < 2; i += 1) {
        // a boulder or two, kept clear of the way through
        const [bx, bz] = near(3)
        const { along, across } = gateLocal(site, bx, bz)
        const side = across < 0 ? -1 : 1
        const out = Math.max(Math.abs(across), 2.8) * side
        add(`boulder_${i}`, x + along * Math.cos(site.yaw) - out * Math.sin(site.yaw), z + along * Math.sin(site.yaw) + out * Math.cos(site.yaw), 0.9)
      }
      break
    }
    case 'chimney':
      add('chimney', x, z, 2.2)
      solid(x, z, 0.8)
      // what's left of the walls: stones in a square round it
      for (let i = 0; i < 7; i += 1) {
        const side = i % 4
        const t = rng.range(-2.6, 2.6)
        const [sx, sz] = side === 0 ? [x - 2.8, z + t] : side === 1 ? [x + 2.8, z + t] : side === 2 ? [x + t, z - 2.8] : [x + t, z + 2.8]
        add(`boulder_${i % 2}`, sx, sz, rng.range(0.7, 1.1))
      }
      break
    case 'graves':
      for (let i = -1; i <= 1; i += 1) {
        const gx = x + i * 1.5 + rng.range(-0.2, 0.2)
        const gz = z + rng.range(-0.4, 0.4)
        add(`grave_${(i + 1) % 2}`, gx, gz, 0.95)
        solid(gx, gz, 0.3)
      }
      add('flower', x + rng.range(-1, 1), z + 1.1, 0.5)
      break
    case 'signpost':
      add('signpost', x, z, 1.9)
      solid(x, z, 0.25)
      break
    case 'bench':
      add('bench', x, z, 2.3)
      solid(x, z, 0.6)
      add(`bush_${rng.int(0, 1)}`, x + 2.3, z - 1.2, 1.6)
      break
    case 'bell':
      add('belltree', x, z, 7)
      solid(x, z, 0.5)
      break
    case 'ribbons':
      add('ribbontree', x, z, 7)
      solid(x, z, 0.5)
      break
    case 'owl':
      add('owltree', x, z, 5.5)
      solid(x, z, 0.45)
      break
    case 'scarecrow':
      add('scarecrow', x, z, 1.9)
      solid(x, z, 0.3)
      // the field gone to dry stalks
      for (let i = 0; i < 10; i += 1) add(`bracken_${i % 2}`, ...near(5.5), rng.range(1.2, 1.7))
      break
    case 'mirror': {
      const r = 2.6
      ponds.push({ x, z, r })
      around(7, r + 0.9, (bx, bz, i) => add(`boulder_${i % 2}`, bx, bz, rng.range(0.8, 1.2)))
      around(3, r + 0.5, (rx, rz, i) => add(`reeds_${i % 2}`, rx, rz, 1.1))
      break
    }
    case 'lantern':
      add('stumplantern', x, z, 0.95)
      solid(x, z, 0.4)
      break
    case 'birches':
      around(7, 4.4, (bx, bz, i) => {
        add(`birch_${i % 2}`, bx, bz, 3)
        solid(bx, bz, 0.4)
      })
      for (let i = 0; i < 4; i += 1) add('flower', ...near(1.4), 0.5)
      break
    default:
      break
  }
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
    case 'clearing_10': { // Tamarack Fen: gold tamaracks, a boardwalk over black water (ground.js)
      const [lx, lz] = at(away, c.r * 0.45)
      hearth(lx, lz)
      add('lantern', lx, lz, 0.9)
      solid(lx, lz, 0.3)
      // pools of black water either side of the boardwalk
      for (const side of [-1, 1]) {
        for (const k of [0.32, 0.66]) {
          const [px, pz] = at(away + side * (0.95 + k * 0.4), c.r * k)
          const r = c.r * 0.15
          if (clearOfPaths(px, pz, r + 1)) ponds.push({ x: px, z: pz, r })
        }
      }
      ring(9, () => rng.range(0.78, 1.0) * c.r, ifClear((x, z) => {
        add(`tamarack_${rng.int(0, 1)}`, x, z, rng.range(2.8, 3.6))
        solid(x, z, 0.4)
      }, 2.4), 0.25)
      scatter(10, 0.3, 0.95, ifClear((x, z) => ponds.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 0.4) && add(`reeds_${rng.int(0, 1)}`, x, z, 1), 1.4))
      mists(theme.mist, 0.2, 1)
      break
    }
    case 'clearing_11': { // The Drowned Wood: grey trunks standing in a beaver pond, a fire on the dam
      const [px, pz] = at(away, c.r * 0.5)
      const r = c.r * 0.42
      ponds.push({ x: px, z: pz, r })
      for (let i = 0; i < 7; i += 1) {
        const a = rng.range(0, Math.PI * 2)
        const d = Math.sqrt(rng.next()) * r * 0.85
        add(`dead_${rng.int(0, 1)}`, px + Math.cos(a) * d, pz + Math.sin(a) * d, rng.range(2.4, 3.2))
      }
      // the dam along the near shore, and the fire on it
      const toMiddle = away + Math.PI
      const [hx, hz] = [px + Math.cos(toMiddle) * (r + 0.9), pz + Math.sin(toMiddle) * (r + 0.9)]
      hearth(hx, hz)
      for (const k of [-0.6, -0.32, 0.32, 0.6]) {
        const a = toMiddle + k
        add('log', px + Math.cos(a) * (r + 0.5), pz + Math.sin(a) * (r + 0.5), 2.2)
      }
      add('lodge', px + Math.cos(away + 0.6) * r * 0.45, pz + Math.sin(away + 0.6) * r * 0.45, 3.4)
      add('heron', px + Math.cos(toMiddle + 0.95) * r * 0.85, pz + Math.sin(toMiddle + 0.95) * r * 0.85, 0.8) // it doesn't move
      scatter(8, 0.15, 0.95, ifClear((x, z) => Math.hypot(x - px, z - pz) > r + 1 && add('stump', x, z, 0.7), 1.4))
      mists(theme.mist, 0.3, 1)
      break
    }
    case 'clearing_12': { // The Carried Stone: a boulder the size of a cottage, alone in the bracken
      const [ex, ez] = at(away, c.r * 0.4)
      add('erratic', ex, ez, 9)
      solid(ex, ez, 3.8)
      const [hx, hz] = at(away, c.r * 0.4 - 4.6) // a fire in its lee
      hearth(hx, hz)
      for (let k = 1; k <= 4; k += 1) {
        // smaller stones trailing off the way the ice went
        const [x, z] = at(away + 0.12 * k, c.r * 0.4 + 3.6 + k * 2.2)
        if (clearOfPaths(x, z, 1.8)) {
          add(`boulder_${rng.int(0, 1)}`, x, z, 2.2 - k * 0.3)
          solid(x, z, 0.8 - k * 0.1)
        }
      }
      scatter(20, 0.2, 0.98, ifClear((x, z) => Math.hypot(x - ex, z - ez) > 4.5 && add(`bracken_${rng.int(0, 1)}`, x, z, rng.range(1.5, 2)), 1.4))
      mists(theme.mist, 0.4, 1)
      break
    }
    case 'clearing_13': { // Ghost Forest: silver snags standing out of the sand, roots in the air
      hearth(c.x, c.z)
      scatter(9, 0.5, 0.95, ifClear((x, z, i) => {
        add(`snag_${i % 2}`, x, z, rng.range(3.4, 4.4))
        solid(x, z, 0.4)
      }, 2.2))
      scatter(22, 0.2, 1.0, ifClear((x, z) => add('marram', x, z, rng.range(0.9, 1.3)), 1.2))
      for (let i = 0; i < 3; i += 1) {
        const [x, z] = at(rng.range(0, Math.PI * 2), rng.range(1.6, 2.4))
        add('log', x, z, 1.4) // driftwood round the fire
      }
      mists(theme.mist, 0.5, 1)
      break
    }
    case 'clearing_14': { // Cedar Tangle: crooked cedars closing in, smoke over a stone hearth
      hearth(c.x, c.z)
      ring(7, 1.5, (x, z) => add(`hearthstone_${rng.int(0, 1)}`, x, z, 0.6), 0.2)
      scatter(22, 0.55, 1.0, ifClear((x, z) => {
        add(`cedar_${rng.int(0, 1)}`, x, z, rng.range(4, 5))
        solid(x, z, 0.6)
      }, 2.4))
      scatter(10, 0.3, 0.8, ifClear((x, z) => add(`fern_${rng.int(0, 1)}`, x, z, 1.4), 1.4))
      mists(theme.mist, 0.1, 0.9)
      break
    }
    case 'clearing_15': { // Hemlock Falls: a brook drops into a pool in a hemlock ravine
      const [fx, fz] = at(away, c.r * 0.98)
      add('falls', fx, fz, 4.6)
      solid(fx, fz, 2)
      const pr = c.r * 0.22
      const [px, pz] = at(away, c.r * 0.98 - pr - 0.6)
      ponds.push({ x: px, z: pz, r: pr })
      for (let i = 0; i < 6; i += 1) {
        const a = away + Math.PI * (0.42 + i * 0.23)
        add(`boulder_${i % 2}`, px + Math.cos(a) * (pr + 0.9), pz + Math.sin(a) * (pr + 0.9), 1.3)
      }
      const [hx, hz] = at(away + 0.75, c.r * 0.5) // a fire on a ledge beside the falls
      hearth(hx, hz)
      const [gx, gz] = at(away + 0.75, c.r * 0.5 + 1.3)
      add('ledge', gx, gz, 2.6)
      ring(11, () => rng.range(0.84, 1.03) * c.r, ifClear((x, z) => {
        if (Math.hypot(x - fx, z - fz) < 4.5) return
        add(`hemlock_${rng.int(0, 1)}`, x, z, rng.range(4.4, 5.4))
        solid(x, z, 0.5)
      }, 2.6), 0.2)
      scatter(14, 0.3, 0.9, ifClear((x, z) => Math.hypot(x - px, z - pz) > pr + 0.8 && add(`fern_${rng.int(0, 1)}`, x, z, 1.5), 1.4))
      mists(theme.mist, 0.4, 1.1)
      break
    }
    case 'clearing_16': { // Northlight Heath: scarlet blueberry and bare rock, the whole north sky open
      hearth(c.x, c.z)
      ring(8, 1.7, (x, z) => add(`hearthstone_${rng.int(0, 1)}`, x, z, 0.75), 0.15) // the stone hearth
      scatter(7, 0.55, 1.0, ifClear((x, z) => {
        add('jackpine', x, z, rng.range(1.6, 2.2))
        solid(x, z, 0.35)
      }, 2.2))
      scatter(6, 0.55, 0.95, ifClear((x, z) => {
        add(`boulder_${rng.int(0, 1)}`, x, z, rng.range(1, 1.8))
        solid(x, z, 0.5)
      }, 1.8))
      mists(theme.mist, 0.6, 1)
      break
    }
    case 'clearing_17': { // Seedsilk Meadow: milkweed letting go of its silk, goldenrod and asters
      hearth(c.x, c.z)
      add('lantern', c.x, c.z, 0.9)
      solid(c.x, c.z, 0.3)
      scatter(32, 0.15, 1.0, ifClear((x, z) => add('milkweed', x, z, rng.range(1.3, 1.7)), 1.2))
      scatter(26, 0.2, 1.0, ifClear((x, z) => add('goldenrod', x, z, rng.range(1.1, 1.5)), 1.2))
      scatter(22, 0.1, 1.0, ifClear((x, z) => add('aster', x, z, 1.1), 1.0))
      mists(theme.mist, 0.5, 1.1)
      break
    }
    case 'clearing_18': { // Whispering Beeches: smooth grey trunks, pale leaves that never fall
      const [bx, bz] = at(away, c.r * 0.62)
      add('beech_0', bx, bz, 8)
      solid(bx, bz, 0.8)
      const [lx, lz] = at(away, c.r * 0.3)
      hearth(lx, lz)
      add('lantern_hang', lx, lz, 2.5)
      solid(lx, lz, 0.35)
      ring(9, () => rng.range(0.78, 1.0) * c.r, ifClear((x, z) => {
        if (Math.hypot(x - bx, z - bz) < 4) return
        add(`beech_${rng.int(0, 1)}`, x, z, rng.range(5, 6.4))
        solid(x, z, 0.5)
      }, 2.6), 0.3)
      scatter(10, 0.3, 0.9, ifClear((x, z) => add(`bracken_${rng.int(0, 1)}`, x, z, 1.3), 1.4))
      mists(theme.mist)
      break
    }
    case 'clearing_19': { // Coldbreath Sink: a sinkhole in the limestone, a cave mouth breathing mist
      hearth(c.x, c.z)
      const [mx, mz] = at(away, c.r * 0.92)
      add('cave', mx, mz, 6)
      solid(mx, mz, 2.6)
      ring(12, () => rng.range(0.85, 1.05) * c.r, ifClear((x, z) => {
        if (Math.hypot(x - mx, z - mz) < 4) return
        add('ledge', x, z, rng.range(2.2, 3))
        solid(x, z, 0.9)
      }, 2.4), 0.2)
      scatter(16, 0.4, 0.95, ifClear((x, z) => add(`fern_${rng.int(0, 1)}`, x, z, rng.range(1.4, 1.9)), 1.4))
      for (let i = 0; i < 3; i += 1) {
        // mist pouring from the cave mouth, pooling on the floor
        const [x, z] = at(away + rng.range(-0.3, 0.3), c.r * rng.range(0.6, 0.85))
        add('mist', x, z, rng.range(5, 7), { y: 0.05, opacity: 0.35 })
      }
      mists(theme.mist, 0.1, 0.8)
      break
    }
    case 'clearing_20': { // The Old Burn: black snags, fireweed, a stump still glowing inside
      hearth(c.x, c.z)
      scatter(8, 0.5, 1.0, ifClear((x, z, i) => {
        add(`burnt_${i % 2}`, x, z, rng.range(3.2, 4))
        solid(x, z, 0.4)
      }, 2.2))
      scatter(9, 0.5, 0.95, ifClear((x, z) => {
        add('jackpine', x, z, rng.range(0.9, 1.3)) // young ones: their cones open in a fire's heat
        solid(x, z, 0.25)
      }, 1.8))
      scatter(18, 0.2, 1.0, ifClear((x, z) => add('fireweed', x, z, rng.range(0.8, 1)), 1.2))
      mists(theme.mist, 0.4, 1)
      break
    }
    case 'clearing_21': { // Foxfire Clearing: fallen logs glowing green in the dark
      hearth(c.x, c.z)
      scatter(10, 0.55, 0.95, ifClear((x, z) => {
        add(rng.next() < 0.6 ? 'foxlog' : 'log', x, z, rng.range(2, 2.6))
        solid(x, z, 0.6)
      }, 1.8))
      scatter(14, 0.2, 0.9, ifClear((x, z) => add('mushroom', x, z, 0.45), 1))
      ring(5, c.r * 0.97, ifClear((x, z) => {
        add(`dead_${rng.int(0, 1)}`, x, z, 3)
        solid(x, z, 0.4)
      }, 2.4), 0.3)
      mists(theme.mist, 0.3, 1)
      break
    }
    case 'clearing_22': { // Howling Ridge: bare rock and juniper above the woods, a fire in a ring of stones
      hearth(c.x, c.z)
      ring(8, 1.7, (x, z) => add(`hearthstone_${rng.int(0, 1)}`, x, z, 0.75), 0.15)
      scatter(12, 0.35, 1.0, ifClear((x, z) => add('juniper', x, z, rng.range(1.8, 2.4)), 1.6))
      scatter(7, 0.55, 1.0, ifClear((x, z) => {
        add(`boulder_${rng.int(0, 1)}`, x, z, rng.range(1.2, 2.2))
        solid(x, z, 0.6)
      }, 1.8))
      scatter(3, 0.7, 1.0, ifClear((x, z) => {
        add('jackpine', x, z, rng.range(1.4, 1.9))
        solid(x, z, 0.3)
      }, 2.2))
      mists(theme.mist, 0.6, 1)
      break
    }
    default:
      hearth(c.x, c.z)
  }
  // every hearth is solid underfoot (you can't walk into a fire or a pool)
  const h = hearths[hearths.length - 1]
  const hearthR = { pool: 0, stumpfire: 1.2, foxfire: 1.1 }[theme.focal] ?? (theme.focal.startsWith('lantern') ? 0.3 : 0.7)
  if (hearthR) solid(h.x, h.z, hearthR)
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
    case 'tamarack':
      add(`tamarack_${rng.int(0, 1)}`, x, z, 2.8)
      solid(x, z, 0.4)
      break
    case 'stump':
      add('stump', x, z, 0.8)
      solid(x, z, 0.3)
      break
    case 'snag':
      add(`snag_${rng.int(0, 1)}`, x, z, 3.4)
      solid(x, z, 0.4)
      break
    case 'cedar':
      add(`cedar_${rng.int(0, 1)}`, x, z, 4)
      solid(x, z, 0.6)
      break
    case 'jackpine':
      add('jackpine', x, z, 1.8)
      solid(x, z, 0.35)
      break
    case 'goldenrod':
      add('goldenrod', x, z, 1.2)
      break
    case 'beech':
      add(`beech_${rng.int(0, 1)}`, x, z, 4.6)
      solid(x, z, 0.5)
      break
    case 'ledge':
      add('ledge', x, z, 2.4)
      solid(x, z, 0.8)
      break
    case 'burnt':
      add(`burnt_${rng.int(0, 1)}`, x, z, 3.2)
      solid(x, z, 0.4)
      break
    case 'logs':
      add('log', x, z, 2.2)
      solid(x, z, 0.5)
      break
    case 'cairn':
      add('cairn', x, z, 1.2)
      solid(x, z, 0.4)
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
