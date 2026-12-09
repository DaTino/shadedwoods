import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateDecor } from './map/decor.js'
import { cumulative, closestPoint, makeSpatialHash } from './map/geometry.js'
import { generateWoods } from './map/generator.js'
import { layoutWoods } from './layout.js'
import { placeSites, SITE_COUNT, SITE_KINDS } from './sites.js'
import { createShore } from './shore.js'
import { chooseHill } from './terrain.js'

const SEEDS = Array.from({ length: 40 }, (_, i) => `sites-${i}`)

const grown = new Map()
function grow(seed) {
  if (!grown.has(seed)) {
    const woods = generateWoods(seed)
    const hill = chooseHill(woods)
    const shore = createShore(woods, { hill })
    grown.set(seed, { woods, hill, shore, sites: placeSites(woods, { hill, shore }) })
  }
  return grown.get(seed)
}

describe('minor places', () => {
  it('gives every day 9 to 12, each a different kind', () => {
    for (const seed of SEEDS) {
      const { sites } = grow(seed)
      assert.ok(sites.length >= SITE_COUNT[0] && sites.length <= SITE_COUNT[1], `${seed}: ${sites.length} sites`)
      assert.equal(new Set(sites.map((s) => s.kind)).size, sites.length, `${seed}: a kind repeats`)
      for (const s of sites) {
        assert.ok(SITE_KINDS[s.kind], `${seed}: unknown kind ${s.kind}`)
        assert.ok(s.name && s.line, `${seed}: ${s.kind} has no words`)
      }
    }
  })

  it('sets the ones out in the woods well away from paths, water, clearings and the summit', () => {
    for (const seed of SEEDS) {
      const { woods, hill, sites } = grow(seed)
      const paths = makeSpatialHash(8)
      woods.edges.forEach((e) => e.points.forEach((p) => paths.add(p)))
      const streamCum = cumulative(woods.stream.points)
      for (const s of sites.filter((x) => !x.trail)) {
        const where = `${seed}: ${s.kind} at ${s.x.toFixed(0)},${s.z.toFixed(0)}`
        assert.ok(paths.nearest([s.x, s.z], 60) >= s.clear + 6, `${where} is on a path`)
        assert.ok(closestPoint(woods.stream.points, streamCum, [s.x, s.z]).d > woods.stream.width / 2 + s.clear, `${where} is in the stream`)
        for (const c of woods.clearings) assert.ok(Math.hypot(s.x - c.x, s.z - c.z) > c.r + 14, `${where} crowds ${c.id}`)
        assert.ok(Math.hypot(s.x - hill.x, s.z - hill.z) > hill.r * 0.3 + 8, `${where} is on the summit`)
        assert.ok(s.x > 10 && s.z > 10 && s.x < woods.size - 10 && s.z < woods.size - 10, `${where} is off the edge`)
        if (s.flat) assert.ok(Math.hypot(s.x - hill.x, s.z - hill.z) > hill.r, `${where} sits on the hill's slope`)
      }
    }
  })

  it('keeps every place on dry land, back from the beach', () => {
    for (const seed of SEEDS) {
      const { shore, sites } = grow(seed)
      for (const s of sites) assert.ok(shore.edge(s.x, s.z) < -s.clear, `${seed}: ${s.kind} is on the beach or in the lake`)
    }
  })

  it('spreads them out to fill the empty stretches', () => {
    for (const seed of SEEDS) {
      const { sites } = grow(seed)
      const loose = sites.filter((s) => !s.trail)
      for (const a of loose) {
        for (const b of sites) {
          if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 17.9, `${seed}: ${a.kind} and ${b.kind} too close`)
        }
      }
    }
  })

  it('is the same every time for the same day', () => {
    const once = () => {
      const woods = generateWoods('same-day')
      return placeSites(woods, { hill: chooseHill(woods) })
    }
    const a = once()
    const b = once()
    assert.deepEqual(a, b)
  })

  it('keeps trees out of each place and no prop on a path', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const { woods, hill, shore, sites } = grow(seed)
      const layout = layoutWoods(woods, generateDecor(woods), { hill, shore, sites })
      const trees = layout.boards.filter((b) => /^(pine|oak|maple|bare|dead)_/.test(b.sprite))
      for (const s of sites) {
        for (const t of trees) assert.ok(Math.hypot(t.x - s.x, t.z - s.z) >= s.clear, `${seed}: a tree stands in ${s.kind}`)
      }
      const paths = makeSpatialHash(8)
      woods.edges.forEach((e) => e.points.forEach((p) => paths.add(p)))
      for (const s of sites.filter((x) => !x.trail)) {
        const near = layout.solids.filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < s.clear + 1)
        for (const o of near) assert.ok(paths.nearest([o.x, o.z], 20) > 2.5, `${seed}: ${s.kind} blocks a path`)
      }
    }
  })
})
