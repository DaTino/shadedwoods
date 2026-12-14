/**
 * The woods stand on an island in one of the Great Lakes. Past the map's edge the forest runs on a
 * little way (further in some places than others), then gives way to a beach of varying width
 * (sand along some stretches, boulders along others, pebbles and stones in between), and then the
 * lake, out to the horizon. The shoreline is the same for everyone on a given day.
 *
 * Distances are measured outward from the edge of the map's square ("od": negative inside it), along
 * bearings from the island's middle. Wherever nothing would be lost (no path, clearing, stream or
 * hill nearby) the lake bites into the woods as a bay; elsewhere the forest runs on past the edge.
 * Pure JS (no Three.js, no DOM).
 */
import { makeRng } from './map/rng.js'

// Below the deepest ground anywhere inland (Fern Hollow's floor, Mossy Clearing's pool bed, about
// -3.7), so the lake never shows through the island.
export const LAKE_LEVEL = -4.3
const DESCENT = 10 // the land starts sloping down to the lake this far back inside the forest
/** How far past the map's edge the world reaches (forest, beach, then the lake's shallow shelf). */
export const ISLAND_PADDING = 56
const TABLE = 2048 // samples round the island
const FOREST_BUFFER = 10 // at least this much forest between anything on the map and the beach

const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Smooth, periodic (round the island) noise in [0, 1]. */
function loopNoise(rng, frequencies) {
  const terms = frequencies.map((f) => ({ f, a: rng.range(0.4, 1) / f ** 0.6, p: rng.range(0, Math.PI * 2) }))
  const total = terms.reduce((s, t) => s + t.a, 0)
  return (theta) => 0.5 + (0.5 * terms.reduce((s, t) => s + t.a * Math.sin(t.f * theta + t.p), 0)) / total
}

export function createShore(woods, { hill = null } = {}) {
  const rng = makeRng(`${woods.seed}/shore`)
  const half = woods.size / 2
  const cx = half
  const cz = half
  const outside = (x, z) => {
    const dx = Math.abs(x - cx) - half
    const dz = Math.abs(z - cz) - half
    if (dx <= 0 && dz <= 0) return Math.max(dx, dz) // inside: minus the distance to the nearest edge
    return Math.hypot(Math.max(0, dx), Math.max(0, dz))
  }
  const angle = (x, z) => Math.atan2(z - cz, x - cx)
  const index = (theta) => ((Math.round((theta / (Math.PI * 2)) * TABLE) % TABLE) + TABLE) % TABLE

  // how far out the forest must reach along each bearing, to keep everything on the map on land
  const keep = new Float32Array(TABLE).fill(-Infinity)
  const feature = (x, z, r = 0) => {
    const sd = outside(x, z) + r
    if (sd < -60) return // far inland: no bay could reach it
    const theta = angle(x, z)
    const spread = (r + 16) / Math.max(60, Math.hypot(x - cx, z - cz))
    const di = Math.ceil((spread / (Math.PI * 2)) * TABLE)
    const i0 = index(theta)
    for (let d = -di; d <= di; d += 1) {
      const i = (i0 + d + TABLE) % TABLE
      keep[i] = Math.max(keep[i], sd + FOREST_BUFFER)
    }
  }
  woods.edges.forEach((e) => e.points.forEach(([x, z]) => feature(x, z)))
  woods.stream.points.forEach(([x, z]) => outside(x, z) < 0 && feature(x, z))
  woods.clearings.forEach((c) => feature(c.x, c.z, c.r + 4))
  woods.landmarks.forEach((l) => feature(l.x, l.z, 4))
  woods.bridges.forEach((b) => feature(b.x, b.z, b.span / 2))
  if (hill) feature(hill.x, hill.z, hill.r * 0.6)

  const reach = loopNoise(rng, [1, 2, 3, 5, 7])
  const width = loopNoise(rng, [2, 3, 5, 8, 12, 17])
  const stones = loopNoise(rng, [3, 4, 6, 9, 14])

  // tabulate round the island once; look up with interpolation
  const land = new Float32Array(TABLE + 1)
  const water = new Float32Array(TABLE + 1)
  const stony = new Float32Array(TABLE + 1)
  for (let i = 0; i <= TABLE; i += 1) {
    const theta = (i / TABLE) * Math.PI * 2
    const s = Math.max(0, Math.min(1, (stones(theta) - 0.5) * 1.8 + 0.5)) // longer runs of each kind
    // rocky shores are narrow and steep; sandy ones wide
    const beach = (2.5 + 15 * width(theta) ** 1.3) * (1.25 - 0.7 * s)
    // left to itself the coast wanders from deep bays to long forested points...
    land[i] = -34 + 58 * reach(theta)
    water[i] = beach
    stony[i] = s
  }
  // ...but never cuts into anything on the map. Widen each such stretch first, then smooth: the
  // smoothing can't dip below what's needed (every neighbour it averages is at least that), and
  // the coast has no sudden steps.
  const BLUR = 24
  const need = new Float32Array(TABLE)
  for (let i = 0; i < TABLE; i += 1) {
    let m = -Infinity
    for (let d = -BLUR - 2; d <= BLUR + 2; d += 1) m = Math.max(m, keep[(i + d + TABLE) % TABLE])
    need[i] = m
  }
  const raw = Array.from({ length: TABLE }, (_, i) => Math.max(land[i], need[i]))
  for (let i = 0; i <= TABLE; i += 1) {
    let sum = 0
    for (let d = -BLUR; d <= BLUR; d += 1) sum += raw[(i + d + TABLE) % TABLE]
    land[i] = sum / (BLUR * 2 + 1)
    water[i] = land[i] + Math.max(2.5, water[i])
  }
  const lookup = (table, theta) => {
    const u = ((((theta / (Math.PI * 2)) % 1) + 1) % 1) * TABLE
    const i = Math.floor(u)
    return table[i] + (table[i + 1] - table[i]) * (u - i)
  }


  /** Where (x, z) is, relative to the shore. */
  function at(x, z) {
    const theta = angle(x, z)
    const s = lookup(stony, theta)
    return {
      od: outside(x, z),
      theta,
      land: lookup(land, theta), // the forest ends here...
      water: lookup(water, theta), // ...the beach runs to here
      stony: s,
      kind: kindOf(s),
    }
  }

  /** The point at distance `od` outside the map along the bearing theta from the island's middle. */
  function pointAt(theta, od) {
    const dx = Math.cos(theta)
    const dz = Math.sin(theta)
    let lo = 0 // the middle, about -half
    let hi = half * 2 + Math.max(0, od) + 10
    for (let k = 0; k < 40; k += 1) {
      const mid = (lo + hi) / 2
      if (outside(cx + dx * mid, cz + dz * mid) < od) lo = mid
      else hi = mid
    }
    return [cx + dx * lo, cz + dz * lo]
  }

  /**
   * Samples round the shore, about `step` world units apart along the waterline:
   * {theta, kind, stony, forest: [x, z] where the trees end, waterline: [x, z]}.
   */
  function ring(step = 3) {
    const out = []
    let prev = null
    for (let i = 0; i < TABLE; i += 1) {
      const theta = (i / TABLE) * Math.PI * 2
      const waterline = pointAt(theta, water[i])
      if (prev && Math.hypot(waterline[0] - prev[0], waterline[1] - prev[1]) < step) continue
      prev = waterline
      out.push({ theta, kind: kindOf(stony[i]), stony: stony[i], forest: pointAt(theta, land[i]), waterline })
    }
    return out
  }

  /**
   * The ground's height given what it would be inland (h): down across the beach to just above the
   * lake at the waterline, then a shallow shelf under the water.
   */
  function shape(x, z, h) {
    const s = at(x, z)
    if (s.od <= s.land - DESCENT) return h
    if (s.od <= s.water) return h + (LAKE_LEVEL + 0.08 - h) * smoothstep(s.land - DESCENT, s.water, s.od)
    return Math.max(LAKE_LEVEL - 4, LAKE_LEVEL + 0.08 - (s.od - s.water) * 0.32)
  }

  /** The shore along the bearing theta: {land, water, stony, kind}. */
  function profile(theta) {
    const s = lookup(stony, theta)
    return { land: lookup(land, theta), water: lookup(water, theta), stony: s, kind: kindOf(s) }
  }

  let minLand = Infinity
  for (let i = 0; i < TABLE; i += 1) minLand = Math.min(minLand, land[i])

  return {
    at,
    profile,
    /** Nothing further in than this (in od) is touched by the shore. */
    inland: minLand - DESCENT - 1,
    /** Distance outside the map's square (negative inside it). */
    od: outside,
    pointAt,
    ring,
    shape,
    /** Negative in the forest, 0 where the trees end, positive across the beach and out on the lake. */
    edge: (x, z) => {
      const s = at(x, z)
      return s.od - s.land
    },
    /** Can you stand here? Anywhere up to the water's edge. */
    walkable: (x, z) => {
      const s = at(x, z)
      return s.od < s.water - 0.4
    },
  }
}

function kindOf(stony) {
  return stony < 0.38 ? 'sand' : stony > 0.62 ? 'boulders' : 'shingle'
}

/**
 * The map's stream stops a little past the map's edge; carry it on, straight, across the beach and
 * out into the lake, so it always meets the water.
 */
export function runStreamToLake(stream, shore) {
  const pts = stream.points
  const onward = (before, end) => {
    const dx = end[0] - before[0]
    const dz = end[1] - before[1]
    const len = Math.hypot(dx, dz) || 1
    const out = []
    let [x, z] = end
    for (let i = 0; i < 40; i += 1) {
      x += (dx / len) * 2
      z += (dz / len) * 2
      out.push([x, z])
      const s = shore.at(x, z)
      if (s.od > s.water + 8) break
    }
    return out
  }
  const head = onward(pts[1], pts[0]).reverse()
  const tail = onward(pts[pts.length - 2], pts[pts.length - 1])
  return { ...stream, points: [...head, ...pts, ...tail] }
}

/** How far a boat can be into the map's square (deepest bay) and out past it (longest point). The
 * server's walking-time floor from a landing assumes these (backend woods_service.SHORE_INNER/OUTER). */
export const SHORE_REACH = { inner: 34, outer: 46 }

/**
 * Where a boat landed at this bearing lies: pulled up on the beach at the water's edge, bow up the
 * beach, nudged along the shore if the stream comes out there. Everyone's woods put it in the same
 * place. Returns {x, z, inland (angle its bow points, up the beach), stand: {x, z, yaw} (where its
 * rower steps out), parts: [{x, z, r}] (what you bump into)}.
 */
export function landingAt(shore, stream, bearing) {
  const wet = (x, z) => stream.points.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < stream.width / 2 + 4)
  let spot = null
  for (let k = 0; k <= 30 && !spot; k += 1) {
    const theta = bearing + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.012
    const p = shore.profile(theta)
    const [x, z] = shore.pointAt(theta, p.water - 1.3)
    if (k < 30 && wet(x, z)) continue
    const [ix, iz] = shore.pointAt(theta, p.water - 6)
    spot = { x, z, inland: Math.atan2(iz - z, ix - x) }
  }
  const ax = Math.cos(spot.inland)
  const az = Math.sin(spot.inland)
  return {
    ...spot,
    stand: { x: spot.x + ax * 2.8 - az * 1.4, z: spot.z + az * 2.8 + ax * 1.4, yaw: spot.inland },
    parts: [-0.8, 0.8].map((d) => ({ x: spot.x + ax * d, z: spot.z + az * d, r: 0.75 })),
  }
}
