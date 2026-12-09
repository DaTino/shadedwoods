import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateWoods } from './map/generator.js'
import { createShore, ISLAND_PADDING, LAKE_LEVEL, runStreamToLake } from './shore.js'
import { chooseHill, createTerrain } from './terrain.js'

const SEEDS = Array.from({ length: 16 }, (_, i) => `isle-${i}`)
const grown = new Map()
function grow(seed) {
  if (!grown.has(seed)) {
    const woods = generateWoods(seed)
    const hill = chooseHill(woods)
    const shore = createShore(woods, { hill })
    woods.stream = runStreamToLake(woods.stream, shore)
    grown.set(seed, { woods, hill, shore })
  }
  return grown.get(seed)
}

describe('the island', () => {
  it('keeps everything on the map in the forest, well back from the beach', () => {
    for (const seed of SEEDS) {
      const { woods, hill, shore } = grow(seed)
      const check = (x, z, margin, what) => assert.ok(shore.edge(x, z) < -margin, `${seed}: ${what} at ${x.toFixed(0)},${z.toFixed(0)} is by the shore`)
      woods.edges.forEach((e) => e.points.forEach(([x, z]) => check(x, z, 5, e.id)))
      woods.clearings.forEach((c) => check(c.x, c.z, c.r + 5, c.id))
      woods.landmarks.forEach((l) => check(l.x, l.z, 4, l.kind))
      check(hill.x, hill.z, hill.r * 0.5, 'the hill')
    }
  })

  it('lets the lake into bays where nothing would be lost, and runs the forest out elsewhere', () => {
    let bays = 0
    for (const seed of SEEDS) {
      const { shore } = grow(seed)
      let inside = 0
      let furthest = -Infinity
      for (let k = 0; k < 360; k += 1) {
        const p = shore.profile((k / 360) * Math.PI * 2)
        if (p.water < 0) inside += 1
        furthest = Math.max(furthest, p.land)
      }
      if (inside > 20) bays += 1
      assert.ok(furthest > 8, `${seed}: the forest never runs out past the edge`)
    }
    assert.ok(bays >= SEEDS.length * 0.75, `only ${bays} of ${SEEDS.length} islands have a bay`)
  })

  it('has sand, shingle and boulder shores, in stretches, with beaches of different widths', () => {
    for (const seed of SEEDS) {
      const { shore } = grow(seed)
      const ring = shore.ring(3)
      const kinds = new Set(ring.map((s) => s.kind))
      assert.deepEqual([...kinds].sort(), ['boulders', 'sand', 'shingle'], `${seed}: ${[...kinds]}`)
      let runs = 1
      for (let i = 1; i < ring.length; i += 1) if (ring[i].kind !== ring[i - 1].kind) runs += 1
      assert.ok(runs >= 4 && runs < ring.length / 4, `${seed}: ${runs} stretches`)
      const widths = ring.map((s) => Math.hypot(s.waterline[0] - s.forest[0], s.waterline[1] - s.forest[1]))
      assert.ok(Math.min(...widths) >= 2, `${seed}: a beach under 2 wide`)
      assert.ok(Math.max(...widths) - Math.min(...widths) > 6, `${seed}: beaches all the same width`)
    }
  })

  it('lets you walk the beach to the water, but not into the lake', () => {
    for (const seed of SEEDS.slice(0, 6)) {
      const { shore } = grow(seed)
      for (const s of shore.ring(9)) {
        const [fx, fz] = s.forest
        const [wx, wz] = s.waterline
        assert.ok(shore.walkable(fx + (wx - fx) * 0.5, fz + (wz - fz) * 0.5), `${seed}: can't stand on the beach`)
        const len = Math.hypot(wx - fx, wz - fz)
        const out = [wx + ((wx - fx) / len) * 8, wz + ((wz - fz) / len) * 8]
        assert.ok(!shore.walkable(...out), `${seed}: walked into the lake`)
      }
    }
  })

  it('runs the land down into the lake without cliffs', () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const { woods, hill, shore } = grow(seed)
      const terrain = createTerrain(woods, { padding: ISLAND_PADDING, hill, shore })
      for (const s of shore.ring(6)) {
        const [wx, wz] = s.waterline
        const [fx, fz] = s.forest
        const len = Math.hypot(wx - fx, wz - fz)
        const ux = (wx - fx) / len
        const uz = (wz - fz) / len
        // just up the beach from the water's edge (except where the stream cuts through to the lake)
        const [bx, bz] = shore.pointAt(s.theta, shore.profile(s.theta).water - 1.5)
        const nearStream = woods.stream.points.some(([qx, qz]) => Math.hypot(qx - bx, qz - bz) < woods.stream.width / 2 + 6)
        if (!nearStream) assert.ok(terrain.height(bx, bz) > LAKE_LEVEL, `${seed}: the beach is under water at ${bx.toFixed(0)},${bz.toFixed(0)}`)
        assert.ok(terrain.height(wx + ux * 8, wz + uz * 8) < LAKE_LEVEL, `${seed}: dry land out in the lake`)
      }
      const lo = -ISLAND_PADDING + 2
      const hi = woods.size + ISLAND_PADDING - 2
      for (let x = lo; x < hi; x += 3) {
        for (let z = lo; z < hi; z += 3) {
          if (shore.od(x, z) < shore.inland) continue
          const slope = Math.abs(terrain.height(x + 1, z) - terrain.height(x, z))
          assert.ok(slope < 0.9, `${seed}: slope ${slope.toFixed(2)} at ${x},${z}`)
        }
      }
    }
  })

  it('carries the stream out into the lake', () => {
    for (const seed of SEEDS) {
      const { woods, shore } = grow(seed)
      for (const [x, z] of [woods.stream.points[0], woods.stream.points[woods.stream.points.length - 1]]) {
        const s = shore.at(x, z)
        assert.ok(s.od > s.water, `${seed}: the stream stops short of the lake`)
      }
    }
  })
})

describe('the lake', () => {
  it('never shows through the island: all the land stands above it', () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const { woods, hill, shore } = grow(seed)
      const terrain = createTerrain(woods, { padding: ISLAND_PADDING, hill, shore })
      for (let x = 0; x <= woods.size; x += 2) {
        for (let z = 0; z <= woods.size; z += 2) {
          const s = shore.at(x, z)
          if (s.od > s.water - 1) continue
          assert.ok(terrain.height(x, z) > LAKE_LEVEL + 0.05, `${seed}: ${x},${z} is under the lake`)
        }
      }
    }
  })
})

describe('landing by boat', () => {
  it('pulls every boat up on a beach, at the water, clear of the stream, within reach of the server', async () => {
    const { landingAt, SHORE_REACH } = await import('./shore.js')
    for (const seed of SEEDS.slice(0, 8)) {
      const { woods, shore } = grow(seed)
      for (let k = 0; k < 48; k += 1) {
        const boat = landingAt(shore, woods.stream, (k / 48) * Math.PI * 2)
        const s = shore.at(boat.x, boat.z)
        assert.ok(s.od > s.land && s.od < s.water, `${seed}: boat ${k} isn't on the beach`)
        assert.ok(s.od > -SHORE_REACH.inner && s.od < SHORE_REACH.outer, `${seed}: boat ${k} is out of the server's reach`)
        assert.ok(shore.walkable(boat.stand.x, boat.stand.z), `${seed}: you'd step out of boat ${k} into the lake`)
        const near = woods.stream.points.some(([x, z]) => Math.hypot(x - boat.x, z - boat.z) < woods.stream.width / 2 + 2)
        assert.ok(!near, `${seed}: boat ${k} is in the stream`)
      }
    }
  })
})
