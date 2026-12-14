/**
 * The lie of the land: gently rolling ground, one larger hill, a channel the stream runs in,
 * level glades (two of them sunk into hollows, after their paintings), dished ponds, and all round
 * the island, beaches running down into the lake (shore.js).
 * A height grid sampled once; height(x, z) interpolates it, so the walker, the ground mesh and
 * everything standing on it agree exactly. Pure JS (no Three.js).
 */
import { closestPoint, cumulative, makeSpatialHash } from './map/geometry.js'
import { makeRng } from './map/rng.js'
import { themeOf } from './clearings.js'
import { LAKE_LEVEL } from './shore.js'

const STEP = 1 // grid spacing, world units
const ROLL = 1.35 // rolling ground amplitude
const CHANNEL_DEPTH = 1.25
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function makeNoise2D(rng) {
  const perm = rng.shuffle(Array.from({ length: 256 }, (_, i) => i))
  const vals = Array.from({ length: 256 }, () => rng.range(-1, 1))
  const at = (ix, iz) => vals[perm[(perm[ix & 255] + iz) & 255]]
  return (x, z) => {
    const ix = Math.floor(x)
    const iz = Math.floor(z)
    const fx = x - ix
    const fz = z - iz
    const sx = fx * fx * (3 - 2 * fx)
    const sz = fz * fz * (3 - 2 * fz)
    const a = at(ix, iz) + (at(ix + 1, iz) - at(ix, iz)) * sx
    const b = at(ix, iz + 1) + (at(ix + 1, iz + 1) - at(ix, iz + 1)) * sx
    return a + (b - a) * sz
  }
}

/** The one big hill: wherever there's most room between clearings, the stream and the edge. */
export function chooseHill(woods) {
  const stream = woods.stream.points
  const streamCum = cumulative(stream)
  let best = null
  for (let x = 30; x <= woods.size - 30; x += 6) {
    for (let z = 30; z <= woods.size - 30; z += 6) {
      const fromClearings = Math.min(...woods.clearings.map((c) => Math.hypot(x - c.x, z - c.z) - c.r - 10))
      const fromStream = closestPoint(stream, streamCum, [x, z]).d - woods.stream.width / 2 - 10
      const fromEdge = Math.min(x, z, woods.size - x, woods.size - z) + 12
      const room = Math.min(fromClearings, fromStream, fromEdge)
      if (!best || room > best.room) best = { x, z, room }
    }
  }
  const r = Math.max(26, Math.min(44, best.room))
  return { x: best.x, z: best.z, r, h: 8 + r * 0.14 }
}

export function createTerrain(woods, { padding, ponds = [], hill = chooseHill(woods), shore = null }) {
  const rng = makeRng(`${woods.seed}/terrain`)
  const broad = makeNoise2D(rng)
  const fine = makeNoise2D(rng)
  const lo = -padding
  const n = Math.ceil((woods.size + padding * 2) / STEP) + 1

  const rolling = (x, z) => ROLL * (0.72 * broad(x / 36, z / 36) + 0.28 * fine(x / 12, z / 12))
  const hillAt = (x, z) => {
    const d = Math.hypot(x - hill.x, z - hill.z)
    return d < hill.r ? hill.h * (0.5 + 0.5 * Math.cos((Math.PI * d) / hill.r)) : 0
  }
  const natural = (x, z) => rolling(x, z) + hillAt(x, z)

  // glades: level, or sunk into a bowl
  const glades = woods.clearings.map((c) => {
    const level = natural(c.x, c.z)
    const wanted = themeOf(c.id).hollow || 0
    // a hollow never sinks a glade down to the lake (the water would show through the island)
    const hollow = shore && wanted > 0 ? Math.min(wanted, Math.max(0, level - (LAKE_LEVEL + 1.2))) : wanted
    return { c, level, hollow }
  })
  const gladeShape = (x, z, h) => {
    for (const { c, level, hollow } of glades) {
      const d = Math.hypot(x - c.x, z - c.z)
      const reach = c.r * 1.9
      if (d > reach) continue
      const bowl = hollow ? hollow * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, d / (c.r * 1.25)))) : 0
      const w = 1 - smoothstep(c.r * 0.85, reach, d)
      h = h + (level - bowl - h) * w
    }
    return h
  }

  // ponds: water sits a little below the ground around it
  const pondShapes = ponds.map((p) => ({ ...p, level: gladeShape(p.x, p.z, natural(p.x, p.z)) - 0.15 }))
  const pondShape = (x, z, h) => {
    for (const p of pondShapes) {
      const d = Math.hypot(x - p.x, z - p.z)
      if (d > p.r + 2) continue
      const bed = p.level - 0.5 * (1 - Math.min(1, d / p.r))
      const w = 1 - smoothstep(p.r - 0.4, p.r + 2, d)
      h = Math.min(h, h + (Math.min(bed, p.level - 0.05) - h) * w)
    }
    return h
  }

  // the stream: a channel with sloping banks
  const streamHash = makeSpatialHash(6)
  woods.stream.points.forEach((p) => streamHash.add(p))
  const half = woods.stream.width / 2
  const channel = (x, z) => {
    const d = streamHash.nearest([x, z], half + 6)
    return d > half + 5 ? 0 : CHANNEL_DEPTH * (1 - smoothstep(half - 0.3, half + 4.5, d))
  }

  const grid = new Float32Array(n * n)
  for (let iz = 0; iz < n; iz += 1) {
    for (let ix = 0; ix < n; ix += 1) {
      const x = lo + ix * STEP
      const z = lo + iz * STEP
      const inland = pondShape(x, z, gladeShape(x, z, natural(x, z))) - channel(x, z)
      grid[iz * n + ix] = shore ? shore.shape(x, z, inland) : inland
    }
  }

  function height(x, z) {
    const gx = Math.max(0, Math.min(n - 1.001, (x - lo) / STEP))
    const gz = Math.max(0, Math.min(n - 1.001, (z - lo) / STEP))
    const ix = Math.floor(gx)
    const iz = Math.floor(gz)
    const fx = gx - ix
    const fz = gz - iz
    const i = iz * n + ix
    const a = grid[i] + (grid[i + 1] - grid[i]) * fx
    const b = grid[i + n] + (grid[i + n + 1] - grid[i + n]) * fx
    return a + (b - a) * fz
  }

  // water surface along the stream: just below the land it cuts through
  // (down across the beach to the lake, then out of sight under it)
  const streamLevels = woods.stream.points.map(([x, z]) => {
    const banks = gladeShape(x, z, natural(x, z))
    const level = (shore ? shore.shape(x, z, banks) : banks) - CHANNEL_DEPTH * 0.45
    return shore ? Math.max(level, LAKE_LEVEL - 0.12) : level
  })

  return {
    height,
    hill,
    streamLevels,
    pondLevel: (p) => pondShapes.find((s) => s.x === p.x && s.z === p.z)?.level ?? height(p.x, p.z),
    /** How deep a clearing's glade was actually sunk (less than its theme asks, near the lake). */
    hollowOf: (id) => glades.find((gl) => gl.c.id === id)?.hollow ?? 0,
    gladeLevel: (id) => {
      const g = glades.find((gl) => gl.c.id === id)
      return g ? g.level - g.hollow : 0
    },
  }
}
