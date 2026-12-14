import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DECOR_PADDING } from './map/decor.js'
import { generateWoods } from './map/generator.js'
import { closestPoint, cumulative } from './map/geometry.js'
import { CLEARING_THEMES } from './clearings.js'
import { chooseHill, createTerrain } from './terrain.js'

const SEEDS = ['2026-10-20', 'seed-1', 'seed-7', 'seed-42']

describe('terrain', () => {
  for (const seed of SEEDS) {
    const woods = generateWoods(seed)
    const terrain = createTerrain(woods, { padding: DECOR_PADDING })
    const { hill } = terrain

    it(`${seed}: has one real hill, clear of the clearings and the stream`, () => {
      assert.ok(hill.h >= 10, `hill only ${hill.h.toFixed(1)} high`)
      const top = terrain.height(hill.x, hill.z)
      const foot = terrain.height(hill.x + hill.r + 6, hill.z)
      assert.ok(top - foot > 7, `summit only ${(top - foot).toFixed(1)} above its foot`)
      for (const c of woods.clearings) assert.ok(Math.hypot(hill.x - c.x, hill.z - c.z) > hill.r + c.r, `hill swallows ${c.id}`)
      const d = closestPoint(woods.stream.points, cumulative(woods.stream.points), [hill.x, hill.z]).d
      assert.ok(d > hill.r, 'hill sits on the stream')
    })

    it(`${seed}: keeps glades level (and sinks the hollows, and raises the ridges)`, () => {
      for (const c of woods.clearings) {
        const centre = terrain.height(c.x, c.z)
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
          const edge = terrain.height(c.x + Math.cos(a) * c.r * 0.6, c.z + Math.sin(a) * c.r * 0.6)
          const hollow = CLEARING_THEMES[c.id].hollow > 0 ? terrain.hollowOf(c.id) : CLEARING_THEMES[c.id].hollow
          if (hollow > 0.3) assert.ok(edge > centre, `${c.id} isn't a hollow`)
          else if (hollow < 0) assert.ok(edge < centre, `${c.id} isn't raised`)
          else if (!hollow) assert.ok(Math.abs(edge - centre) < 0.6, `${c.id} is uneven (${(edge - centre).toFixed(2)})`)
        }
      }
    })

    it(`${seed}: runs the stream lower than its banks`, () => {
      woods.stream.points.forEach(([x, z], i) => {
        if (x < 0 || z < 0 || x > woods.size || z > woods.size || i % 5) return
        const bed = terrain.height(x, z)
        assert.ok(terrain.streamLevels[i] > bed, 'water below the bed')
      })
    })

    it(`${seed}: has no cliffs`, () => {
      for (let x = 0; x < woods.size; x += 3) {
        for (let z = 0; z < woods.size; z += 3) {
          const slope = Math.abs(terrain.height(x + 1, z) - terrain.height(x, z))
          assert.ok(slope < 0.9, `slope ${slope.toFixed(2)} at ${x},${z}`)
        }
      }
    })
  }

  it('places the hill deterministically', () => {
    const woods = generateWoods('2026-10-20')
    assert.deepEqual(chooseHill(woods), chooseHill(woods))
  })
})
