/**
 * The forest floor as one pixel-art texture (Doom's "flats"): autumn leaf litter scattered with
 * fallen rust and gold leaves, moss along the water, dry heath on the hill, worn paths, and a
 * floor of its own for every clearing (lush moss, violet moss, worn earth, black soil, pebbles…),
 * and round the island the beaches: sand, shingle or bare rock, wet and foamy at the water's edge.
 */
import { makeRng } from './map/rng.js'
import { themeOf } from './clearings.js'
import { largestGapAngle } from './layout.js'
import { PALETTE as P, rgb } from './palette.js'

export const GROUND_PX = 3 // texels per world unit

export function paintGround(woods, padding, { hill, ponds = [], sites = [], shore = null, hearths = [] } = {}) {
  const rng = makeRng(`${woods.seed}/ground`)
  const span = woods.size + padding * 2
  const W = Math.ceil(span * GROUND_PX)
  const img = new ImageData(W, W)
  const d = img.data
  const cache = new Map()
  const put = (px, pz, hex) => {
    if (px < 0 || pz < 0 || px >= W || pz >= W) return
    if (!cache.has(hex)) cache.set(hex, rgb(hex))
    const [r, g, b] = cache.get(hex)
    const i = (pz * W + px) * 4
    d[i] = r
    d[i + 1] = g
    d[i + 2] = b
    d[i + 3] = 255
  }
  const toPx = (u) => Math.round((u + padding) * GROUND_PX)
  const pick = (pal, t) => pal[Math.max(0, Math.min(pal.length - 1, Math.floor(t * pal.length)))]

  // coarse random patches, bilinearly blended
  const CELL = 7
  const n = Math.ceil(span / CELL) + 2
  const patches = Array.from({ length: n * n }, () => rng.next())
  const patch = (u, v) => {
    const gx = u / CELL
    const gz = v / CELL
    const ix = Math.floor(gx)
    const iz = Math.floor(gz)
    const fx = gx - ix
    const fz = gz - iz
    const at = (a, b) => patches[Math.min(n - 1, b) * n + Math.min(n - 1, a)]
    return at(ix, iz) * (1 - fx) * (1 - fz) + at(ix + 1, iz) * fx * (1 - fz) + at(ix, iz + 1) * (1 - fx) * fz + at(ix + 1, iz + 1) * fx * fz
  }

  // leaf litter, with fallen leaves strewn through it
  for (let pz = 0; pz < W; pz += 1) {
    for (let px = 0; px < W; px += 1) {
      const t = patch(px / GROUND_PX, pz / GROUND_PX) * 0.75 + rng.next() * 0.35
      const leaf = rng.next()
      put(px, pz, leaf < 0.07 ? pick(P.fallen, rng.next()) : pick(P.litter, t))
    }
  }

  // the beaches
  if (shore) {
    for (let pz = 0; pz < W; pz += 1) {
      const v = pz / GROUND_PX - padding
      for (let px = 0; px < W; px += 1) {
        const u = px / GROUND_PX - padding
        if (shore.od(u, v) < shore.inland) continue // well inland
        const s = shore.at(u, v)
        const e = s.od - s.land
        if (e < -3) continue
        if (e < 0) {
          // where the trees give out, sand drifts in among the leaves
          if (rng.next() < ((e + 3) / 3) * 0.75) put(px, pz, pick(P.sand, rng.range(0.2, 0.7)))
          continue
        }
        const t = e / (s.water - s.land) // 0 where the trees end, 1 at the water
        const grain = patch(px / GROUND_PX, pz / GROUND_PX) * 0.55 + rng.next() * 0.45
        let c
        if (t > 1.02) c = t > 1.4 ? '#08121d' : pick(P.wetSand, grain * 0.6)
        else if (t > 0.94 && rng.next() < 0.45) c = P.foam // the lake's lace along the edge
        else if (s.kind === 'sand') c = rng.next() < 0.02 ? pick(P.stone, rng.range(0.2, 0.6)) : t > 0.72 ? pick(P.wetSand, grain) : pick(P.sand, 0.25 + grain * 0.75)
        else if (s.kind === 'shingle') c = rng.next() < 0.45 ? pick(P.stone, rng.range(0.05, 0.6)) : t > 0.7 ? pick(P.wetSand, grain) : pick(P.sand, grain * 0.7)
        else c = rng.next() < 0.68 ? pick(P.stone, rng.range(0.02, 0.5)) : pick(P.wetSand, grain)
        put(px, pz, c)
      }
    }
  }

  const disc = (cx, cz, radius, color, ragged = 0.12) => {
    const r = radius * GROUND_PX
    const x0 = toPx(cx)
    const z0 = toPx(cz)
    for (let dz = -Math.ceil(r); dz <= r; dz += 1) {
      for (let dx = -Math.ceil(r); dx <= r; dx += 1) {
        const dd = Math.hypot(dx, dz) / r
        if (dd > 1 - ragged * rng.next()) continue
        const c = typeof color === 'function' ? color(dd) : color
        if (c) put(x0 + dx, z0 + dz, c)
      }
    }
  }

  // moss creeps along the stream; dry heath on the hill
  for (let i = 0; i < woods.stream.points.length; i += 2) {
    const [x, z] = woods.stream.points[i]
    disc(x, z, woods.stream.width / 2 + 5, (dd) => (rng.next() < 1 - dd * 0.9 ? pick(P.moss, rng.next()) : null), 0.3)
  }
  if (hill) disc(hill.x, hill.z, hill.r * 0.7, (dd) => (rng.next() < 1.15 - dd ? pick(P.heath, (1 - dd) * 0.6 + rng.next() * 0.5) : null), 0.4)

  // every clearing's own floor, some flecked with something of their own
  const FLECKS = {
    fen: [0.14, () => '#06090a'], // black water between the sphagnum
    mud: [0.1, () => pick(P.bark, rng.next())], // sticks
    bracken: [0.12, () => pick(P.bracken, rng.range(0.4, 1))],
    dune: [0.08, () => pick(P.sand, rng.range(0.6, 1))],
    cedar: [0.06, () => pick(P.fernGreen, rng.next())],
    wetrock: [0.18, () => pick(P.stone, rng.range(0.1, 0.6))],
    blueberry: [0.1, () => pick(P.stone, rng.range(0.1, 0.5))], // bare rock through the heath
    meadow: [0.09, () => (rng.next() < 0.5 ? pick(P.goldenrod, rng.range(0.3, 1)) : pick(P.aster, rng.next()))],
    beech: [0.12, () => pick(P.beechLeaf, rng.range(0.5, 1))], // pale leaves
    limestone: [0.15, () => (rng.next() < 0.6 ? '#5c626a' : pick(P.fernGreen, rng.next()))],
    ash: [0.12, () => (rng.next() < 0.85 ? pick(['#3a3436', '#4a4446'], rng.next()) : pick(P.fireweed, rng.next()))],
    rotwood: [0.025, () => pick(P.foxfire, rng.range(0.7, 1))],
    rock: [0.1, () => pick(P.juniper, rng.next())],
  }
  for (const c of woods.clearings) {
    const style = themeOf(c.id).ground
    const pal = P.glade[style] || P.glade.moss
    const fleck = FLECKS[style]
    disc(c.x, c.z, c.r * 1.25, (dd) => {
      if (dd > 0.85 && rng.next() < (dd - 0.85) * 5) return null // ragged edge into the litter
      if (fleck && rng.next() < fleck[0]) return fleck[1]()
      if (style === 'shore' || style === 'earth') return rng.next() < 0.12 ? pick(P.stone, rng.range(0.2, 0.8)) : pick(pal, rng.next())
      if (style === 'thorn') return rng.next() < 0.1 ? pick(P.fallen, rng.next()) : pick(pal, rng.next())
      if (style === 'goldleaf') return rng.next() < 0.14 ? pick(P.gold, rng.range(0.55, 1)) : pick(pal, (1 - dd) * 0.6 + rng.next() * 0.5)
      return pick(pal, (1 - dd) * 0.7 + rng.next() * 0.45)
    }, 0.15)
  }
  // the fen's boardwalk: grey planks out to the lantern, and a few past it, toward nothing
  for (const c of woods.clearings) {
    if (themeOf(c.id).ground !== 'fen') continue
    const a = largestGapAngle(c)
    const dx = Math.cos(a)
    const dz = Math.sin(a)
    for (let s = -c.r * 0.15; s < c.r * 0.97; s += 1 / GROUND_PX) {
      const plank = Math.floor(s / 0.55)
      if (s > c.r * 0.82 && plank % 3 === 0) continue // the last few, missing
      for (let w = -0.75; w <= 0.75; w += 1 / GROUND_PX) {
        const gap = (s / 0.55 - plank) < 0.18
        const edge = Math.abs(w) > 0.6
        put(toPx(c.x + dx * s - dz * w), toPx(c.z + dz * s + dx * w), gap ? '#100d0c' : edge ? '#3a3632' : plank % 2 ? '#4a4540' : '#55504a')
      }
    }
  }
  for (const l of woods.landmarks) if (l.kind === 'bank') disc(l.x, l.z, 3.2, () => pick(P.moss, rng.next() * 0.8), 0.3)

  // each minor place's own patch of ground (sites.js)
  const FLOORS = {
    moss: () => pick(P.moss, 0.3 + rng.next() * 0.7),
    earth: () => pick(P.glade.earth, rng.next()),
    heath: (dd) => (rng.next() < 1.1 - dd ? pick(P.heath, rng.next()) : null),
    needles: () => pick(P.bracken, rng.next() * 0.6),
    leaves: () => (rng.next() < 0.3 ? pick(P.fallen, rng.next()) : pick(P.litter, 0.5 + rng.next() * 0.5)),
    hearth: (dd) => (dd < 0.55 ? (rng.next() < 0.25 ? pick(P.stone, rng.range(0.1, 0.5)) : pick(P.glade.earth, rng.next())) : pick(P.litter, rng.next())),
  }
  for (const site of sites) disc(site.x, site.z, site.clear * 0.85, FLOORS[site.floor] || FLOORS.leaves, 0.35)

  // paths and trails: worn earth, lighter down the middle
  for (const e of woods.edges) {
    const main = e.kind === 'path'
    const half = main ? 1.9 : 1.3
    const pal = main ? P.path : P.trail
    for (let i = 0; i < e.points.length; i += 1) {
      const [x, z] = e.points[i]
      disc(x, z, half, (dd) => (rng.next() < 0.05 ? pick(P.fallen, rng.next()) : pick(pal, (1 - dd) * 0.8 + rng.next() * 0.45)), 0.25)
    }
  }

  // ash under the fires, pebbles round the ponds, the stream bed
  for (const c of woods.clearings) {
    const focal = themeOf(c.id).focal
    if (focal === 'whitefire' || focal === 'bluefire' || focal === 'campfire' || focal === 'stumpfire') {
      const h = hearths.find((x) => x.clearing === c.id) || c
      disc(h.x, h.z, 1.5, () => (rng.next() < 0.5 ? '#120e16' : '#1b1520'), 0.3)
    }
  }
  for (const p of ponds) disc(p.x, p.z, p.r + 1.4, (dd) => (dd > 0.7 ? pick(P.stone, rng.range(0.1, 0.6)) : P.streambed), 0.2)
  for (const [x, z] of woods.stream.points) disc(x, z, woods.stream.width / 2 + 0.6, P.streambed, 0.05)

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = W
  canvas.getContext('2d').putImageData(img, 0, 0)
  return canvas
}
