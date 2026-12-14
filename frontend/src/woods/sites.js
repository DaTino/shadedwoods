/**
 * The woods' minor places: small discoveries between the clearings. Some stand where trails end
 * (the generator's landmarks); the rest are set in the emptiest stretches of woods, well off the
 * paths, as a reward for wandering. Every day's woods have between 6 and 8 of them, each a
 * different kind. Pure data (no Three.js, no DOM), so it's testable in Node.
 *
 * A kind: name and line (shown when you find it), clear (radius kept free of trees), floor (how
 * the ground looks there), and optionally light (a glow in the dark: [r, g, b] and reach) and
 * particles (as clearings.js).
 */
import { closestPoint, cumulative, makeSpatialHash } from './map/geometry.js'
import { makeRng } from './map/rng.js'

export const SITE_COUNT = [6, 8] // (was 9–12: fewer, further apart, so each is more of a find)

export const SITE_KINDS = {
  // these also turn up where trails end (map/generator.js)
  stone: { name: 'The Standing Stone', line: 'furred with moss, and older than the paths', clear: 4, floor: 'moss' },
  mushrooms: { name: 'The Mushroom Ring', line: 'pale caps in a perfect circle', clear: 4.5, floor: 'moss' },
  hollow: { name: 'The Hollow Oak', line: 'wide enough to sit inside, out of the wind', clear: 5, floor: 'leaves' },
  shrine: {
    name: 'The Little Shrine',
    line: 'someone still keeps one candle lit',
    clear: 4,
    floor: 'earth',
    light: { color: [1.5, 0.95, 0.45], radius: 6 },
  },
  log: { name: 'The Fallen Oak', line: 'soft with moss, and full of small lives', clear: 5, floor: 'moss' },
  well: { name: 'The Old Well', line: 'still holding water, and the moon in it', clear: 4.5, floor: 'earth' },
  // only out in the woods, off the paths
  arch: { name: 'The Gate to Nowhere', line: 'a stone arch, standing alone', clear: 5.5, floor: 'earth' },
  chimney: { name: 'The Lone Chimney', line: 'it stands where a cottage was', clear: 6, floor: 'hearth' },
  graves: {
    name: 'The Nameless Stones',
    line: 'three leaning stones, their names worn away',
    clear: 5.5,
    floor: 'moss',
    particles: [{ kind: 'wisps', count: 3, color: '#a9c4ff', radius: 2.2, height: [0.6, 1.6] }],
  },
  signpost: { name: 'The Blank Signpost', line: 'its arms have weathered blank; the paths here move', clear: 4, floor: 'leaves' },
  bench: { name: 'A Quiet Bench', line: 'weathered grey, facing nothing in particular', clear: 4.5, floor: 'leaves' },
  bell: { name: 'The Bell Oak', line: 'a bell hangs from a bough; no one rings it', clear: 5, floor: 'leaves' },
  ribbons: { name: 'The Wishing Tree', line: 'tied all over with faded ribbons', clear: 5, floor: 'leaves' },
  owl: { name: "The Owl's Pine", line: 'something up there watches, and does not blink', clear: 4.5, floor: 'needles' },
  scarecrow: { name: 'The Scarecrow', line: 'still keeping a field the woods took back', clear: 7.5, floor: 'heath' },
  mirror: {
    name: 'The Mirror Pool',
    line: 'a small black pool that holds the whole sky',
    clear: 7,
    floor: 'moss',
    flat: true,
    particles: [{ kind: 'fireflies', count: 14, color: '#e6ff9e', radius: 4, height: [0.3, 1.6] }],
  },
  lantern: {
    name: 'The Left Lantern',
    line: 'someone set it down here, and it is still burning',
    clear: 4.5,
    floor: 'leaves',
    light: { color: [1.7, 1.15, 0.55], radius: 9 },
    particles: [{ kind: 'moths', count: 12, color: '#fff0c8', radius: 1.1, height: [0.5, 1.7] }],
  },
  birches: { name: 'The Birch Ring', line: 'seven birches in a circle, white as bone', clear: 8, floor: 'moss' },
}

const EDGE_MARGIN = 16 // keep sites well inside the woods
const PATH_GAP = 6 // a site's own little glade stays this far from any path
const STREAM_GAP = 4
const CLEARING_GAP = 14
const SPACING = [40, 28] // between sites (relaxed if the woods are crowded)

/** Every minor place in these woods: [{id, kind, name, line, x, z, clear, trail}]. */
export function placeSites(woods, { hill, shore = null, want = null }) {
  const rng = makeRng(`${woods.seed}/sites`)
  const sites = []
  const make = (id, kind, x, z, trail) => ({ id, kind, ...SITE_KINDS[kind], x, z, trail })

  // where trails end, just past the end, so the trail leads up to it
  for (const l of woods.landmarks) {
    if (!SITE_KINDS[l.kind]) continue // e.g. a trail that just ends at the water
    const at = beyondTrailEnd(woods, l, l.kind === 'mushrooms' ? 1.2 : 2.2)
    sites.push(make(l.node, l.kind, at.x, at.z, true))
  }

  // the emptiest stretches of woods, away from paths, water, clearings, the summit and each other
  const target = rng.int(...SITE_COUNT)
  const unused = rng.shuffle(Object.keys(SITE_KINDS).filter((k) => !sites.some((s) => s.kind === k)))
  if (want && unused.includes(want)) unused.unshift(...unused.splice(unused.indexOf(want), 1)) // (the arcade, carrying you to one)
  const free = freeGround(woods, hill, rng, shore)
  const anchors = [
    ...woods.clearings.map((c) => ({ x: c.x, z: c.z, r: c.r })),
    { x: hill.x, z: hill.z, r: hill.r * 0.3 },
    ...sites.map((s) => ({ x: s.x, z: s.z, r: 0 })),
  ]
  for (const spacing of SPACING) {
    while (sites.length < target) {
      let best = null
      for (const p of free) {
        if (p.taken) continue
        const room = Math.min(...anchors.map((a) => Math.hypot(p.x - a.x, p.z - a.z) - a.r))
        if (room >= spacing && (!best || room > best.room)) best = { p, room }
      }
      if (!best) break
      const onHill = Math.hypot(best.p.x - hill.x, best.p.z - hill.z) < hill.r * 1.05
      const kind = unused.find((k) => best.p.gap >= SITE_KINDS[k].clear + PATH_GAP && !(SITE_KINDS[k].flat && onHill))
      best.p.taken = true
      if (!kind) continue
      unused.splice(unused.indexOf(kind), 1)
      sites.push(make(`site_${sites.length}`, kind, best.p.x, best.p.z, false))
      anchors.push({ x: best.p.x, z: best.p.z, r: 0 })
    }
  }
  return sites
}

/** Candidate spots for sites: open woods, with how far each is from the nearest path. */
function freeGround(woods, hill, rng, shore) {
  const paths = makeSpatialHash(8)
  woods.edges.forEach((e) => e.points.forEach((p) => paths.add(p)))
  const streamCum = cumulative(woods.stream.points)
  const out = []
  for (let x = EDGE_MARGIN; x <= woods.size - EDGE_MARGIN; x += 5) {
    for (let z = EDGE_MARGIN; z <= woods.size - EDGE_MARGIN; z += 5) {
      const p = [x + rng.range(-1.5, 1.5), z + rng.range(-1.5, 1.5)]
      const gap = paths.nearest(p, 48)
      if (gap < PATH_GAP + 4) continue
      const water = closestPoint(woods.stream.points, streamCum, p).d - woods.stream.width / 2
      if (water < STREAM_GAP + 8) continue
      if (woods.clearings.some((c) => Math.hypot(p[0] - c.x, p[1] - c.z) < c.r + CLEARING_GAP + 8)) continue
      if (Math.hypot(p[0] - hill.x, p[1] - hill.z) < hill.r * 0.3 + 12) continue
      if (shore && shore.edge(p[0], p[1]) > -12) continue // the lake has this bit (or nearly)
      out.push({ x: p[0], z: p[1], gap: Math.min(gap, water + PATH_GAP) })
    }
  }
  return out
}

export function beyondTrailEnd(woods, landmark, distance) {
  const edge = woods.edges.find((e) => e.a === landmark.node || e.b === landmark.node)
  if (!edge) return { x: landmark.x, z: landmark.z }
  const pts = edge.b === landmark.node ? edge.points : [...edge.points].reverse()
  const [ax, az] = pts[Math.max(0, pts.length - 4)]
  const [bx, bz] = pts[pts.length - 1]
  const len = Math.hypot(bx - ax, bz - az) || 1
  return { x: bx + ((bx - ax) / len) * distance, z: bz + ((bz - az) / len) * distance }
}
