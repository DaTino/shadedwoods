// Run: npm test (node --test, no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateWoods } from './generator.js'
import { CLEARING_POOL, ROOMS } from './rooms.js'
import { closestPoint, cumulative, dist, polylineIntersections } from './geometry.js'

const SEEDS = Array.from({ length: 120 }, (_, i) => `seed-${i}`)
const woodsBySeed = new Map(SEEDS.map((s) => [s, generateWoods(s)]))

function reachableFrom(woods, start) {
  const seen = new Set([start])
  const queue = [start]
  while (queue.length) {
    const id = queue.pop()
    for (const { to } of woods.roomGraph[id]) {
      if (!seen.has(to)) {
        seen.add(to)
        queue.push(to)
      }
    }
  }
  return seen
}

describe('generateWoods', () => {
  it('is deterministic for a seed', () => {
    assert.deepEqual(generateWoods('2026-10-20'), generateWoods('2026-10-20'))
  })

  it('grows different woods for different seeds', () => {
    const a = generateWoods('2026-10-20')
    const b = generateWoods('2026-10-21')
    assert.notDeepEqual(a.edges, b.edges)
    // each day's nine come from the pool, one in every cell of the grid
    for (const w of [a, b]) {
      assert.equal(w.clearings.length, 9)
      assert.deepEqual(new Set(w.clearings.map((c) => `${c.col},${c.row}`)).size, 9)
      for (const c of w.clearings) assert.ok(CLEARING_POOL.some((r) => r.id === c.id && r.name === c.name))
    }
    // ...and given the same nine, they keep their names and grid places
    const c = generateWoods('2026-10-21', { rooms: ROOMS })
    const d = generateWoods('2026-10-22', { rooms: ROOMS })
    assert.deepEqual(
      c.clearings.map((x) => [x.id, x.name, x.col, x.row]),
      d.clearings.map((x) => [x.id, x.name, x.col, x.row]),
    )
  })

  it('connects every clearing to every other', () => {
    for (const [seed, woods] of woodsBySeed) {
      assert.equal(reachableFrom(woods, woods.clearings[0].id).size, 9, `seed ${seed}`)
    }
  })

  it('has symmetric clearing-to-clearing walking distances', () => {
    for (const [seed, woods] of woodsBySeed) {
      for (const [from, links] of Object.entries(woods.roomGraph)) {
        for (const { to, distance } of links) {
          const back = woods.roomGraph[to].find((l) => l.to === from)
          assert.ok(back, `seed ${seed}: ${to} -> ${from} missing`)
          assert.ok(Math.abs(back.distance - distance) < 0.05, `seed ${seed}: asymmetric ${from}/${to}`)
        }
      }
    }
  })

  it('builds a consistent graph', () => {
    for (const [seed, woods] of woodsBySeed) {
      const ids = new Set(woods.nodes.map((n) => n.id))
      const degree = new Map()
      for (const e of woods.edges) {
        assert.ok(ids.has(e.a) && ids.has(e.b), `seed ${seed}: ${e.id} has a dangling end`)
        assert.ok(e.length >= 1.5, `seed ${seed}: ${e.id} is too short`)
        const [first, last] = [e.points[0], e.points[e.points.length - 1]]
        const [na, nb] = [woods.nodes.find((n) => n.id === e.a), woods.nodes.find((n) => n.id === e.b)]
        assert.ok(dist(first, [na.x, na.z]) < 0.05 && dist(last, [nb.x, nb.z]) < 0.05, `seed ${seed}: ${e.id} ends off its nodes`)
        degree.set(e.a, (degree.get(e.a) || 0) + 1)
        degree.set(e.b, (degree.get(e.b) || 0) + 1)
      }
      for (const n of woods.nodes) {
        if (n.kind === 'end') assert.equal(degree.get(n.id), 1, `seed ${seed}: dead end ${n.id} isn't a dead end`)
        if (n.kind === 'clearing') assert.ok(degree.get(n.id) >= 1, `seed ${seed}: ${n.id} has no paths`)
      }
    }
  })

  it('never routes a path through a clearing it does not lead to', () => {
    for (const [seed, woods] of woodsBySeed) {
      for (const e of woods.edges) {
        for (const c of woods.clearings) {
          if (c.id === e.a || c.id === e.b) continue
          const closest = Math.min(...e.points.map((p) => dist(p, [c.x, c.z])))
          assert.ok(closest > c.r + 2, `seed ${seed}: ${e.id} cuts through ${c.id}`)
        }
      }
    }
  })

  it('bridges every stream crossing, roughly head-on', () => {
    for (const [seed, woods] of woodsBySeed) {
      const stream = woods.stream.points
      const streamCum = cumulative(stream)
      for (const e of woods.edges) {
        const hits = polylineIntersections(e.points, cumulative(e.points), stream, streamCum)
        assert.equal(hits.length, e.bridges.length, `seed ${seed}: ${e.id} crosses water without a bridge`)
        for (const h of hits) assert.ok(h.angle >= 25, `seed ${seed}: ${e.id} crosses the stream at ${h.angle.toFixed(0)}°`)
      }
      assert.ok(woods.bridges.length >= 1, `seed ${seed}: no way across the stream`)
    }
  })

  it('keeps junctions on dry land', () => {
    for (const [seed, woods] of woodsBySeed) {
      const stream = woods.stream.points
      const cum = cumulative(stream)
      for (const n of woods.nodes) {
        if (n.kind === 'clearing') continue
        const d = closestPoint(stream, cum, [n.x, n.z]).d
        assert.ok(d > woods.stream.width / 2 + 1, `seed ${seed}: ${n.id} is ${d.toFixed(1)} from the water`)
      }
    }
  })

  it('usually has crossings, trails and landmarks to find', () => {
    const avg = (f) => SEEDS.reduce((sum, s) => sum + f(woodsBySeed.get(s)), 0) / SEEDS.length
    assert.ok(avg((w) => w.stats.crossings) >= 3, 'too few path crossings')
    assert.ok(avg((w) => w.stats.trails) >= 4, 'too few trails')
    assert.ok(avg((w) => w.stats.deadEnds) >= 2.5, 'too few dead ends')
  })

  it('is quick enough to generate on the fly', () => {
    const t0 = performance.now()
    for (let i = 0; i < 20; i += 1) generateWoods(`perf-${i}`)
    const avgMs = (performance.now() - t0) / 20
    assert.ok(avgMs < 60, `took ${avgMs.toFixed(1)} ms per map`)
  })
})
