import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateDecor } from './map/decor.js'
import { generateWoods } from './map/generator.js'
import { cumulative, pointAt } from './map/geometry.js'
import { createController, PLAYER_RADIUS } from './controller.js'
import { layoutWoods } from './layout.js'
import { CLEARING_POOL } from './map/rooms.js'

const woods = generateWoods('2026-10-20')
const decor = generateDecor(woods)
const layout = layoutWoods(woods, decor)

/** Walk from (x, z) towards a heading for `seconds`; returns the controller. */
function walk(from, yaw, seconds, extra = {}) {
  const c = createController(woods, layout, { start: { ...from, yaw } })
  for (let t = 0; t < seconds; t += 0.05) c.update(0.05, { forward: 1, ...extra })
  return c
}

describe('layout', () => {
  it('gives every clearing a campfire and keeps the glades walkable', () => {
    assert.equal(layout.hearths.length, 9)
    for (const c of woods.clearings) {
      const blocked = layout.solids.filter((s) => Math.hypot(s.x - c.x, s.z - c.z) < c.r * 0.5 && !(s.x === c.x && s.z === c.z))
      assert.ok(blocked.length <= 2, `${c.id} is crowded with ${blocked.length} solids`)
    }
  })

  it('stages every clearing in the pool, keeping each one walkable and its props off the paths', () => {
    // three days' worth of nine that between them cover all twenty-two
    for (const [k, rooms] of [CLEARING_POOL.slice(0, 9), CLEARING_POOL.slice(9, 18), CLEARING_POOL.slice(13, 22)].entries()) {
      const w = generateWoods(`pool-${k}`, { rooms })
      const l = layoutWoods(w, generateDecor(w))
      assert.equal(l.hearths.length, 9)
      for (const c of w.clearings) {
        const blocked = l.solids.filter((s) => Math.hypot(s.x - c.x, s.z - c.z) < c.r * 0.5 && !(s.x === c.x && s.z === c.z))
        assert.ok(blocked.length <= 2, `${c.id} is crowded with ${blocked.length} solids`)
      }
      for (const s of l.solids) {
        for (const e of w.edges) {
          const cum = cumulative(e.points)
          for (let d = 0; d < cum[cum.length - 1]; d += 1.5) {
            const p = pointAt(e.points, cum, d)
            const isHearth = l.hearths.some((h) => h.x === s.x && h.z === s.z)
            if (Math.hypot(p.x - s.x, p.z - s.z) < s.r * 0.5 && !isHearth) assert.fail(`pool-${k}: solid at ${s.x.toFixed(1)},${s.z.toFixed(1)} sits on ${e.id}`)
          }
        }
      }
    }
  })

  it('keeps solid props off the paths', () => {
    for (const s of layout.solids) {
      for (const e of woods.edges) {
        const cum = cumulative(e.points)
        for (let d = 0; d < cum[cum.length - 1]; d += 1.5) {
          const p = pointAt(e.points, cum, d)
          if (Math.hypot(p.x - s.x, p.z - s.z) < s.r * 0.5) {
            const isHearth = layout.hearths.some((h) => h.x === s.x && h.z === s.z)
            if (!isHearth) assert.fail(`solid at ${s.x.toFixed(1)},${s.z.toFixed(1)} sits on ${e.id}`)
          }
        }
      }
    }
  })
})

describe('controller', () => {
  it('walks forward on open ground', () => {
    const c = woods.clearings[0]
    const ctrl = walk({ x: c.x + 3, z: c.z }, 0, 0.5)
    assert.ok(ctrl.state.x > c.x + 5, 'did not move east')
  })

  it('cannot walk through a tree trunk', () => {
    const tree = decor.trees.find((t) => t.x > 40 && t.z > 40 && layout.solids.some((s) => s.x === t.x && s.z === t.z))
    const ctrl = walk({ x: tree.x - 3, z: tree.z }, 0, 2)
    const d = Math.hypot(ctrl.state.x - tree.x, ctrl.state.z - tree.z)
    assert.ok(d >= 0.35 + tree.r * 0.07 + PLAYER_RADIUS - 0.01, `ended ${d.toFixed(2)} from the trunk`)
  })

  it('cannot wade into the stream away from a crossing', () => {
    const ctrl = createController(woods, layout)
    // find a stretch of bank well away from any bridge
    const cum = cumulative(woods.stream.points)
    const total = cum[cum.length - 1]
    let spot = null
    for (let s = 40; s < total - 40 && !spot; s += 3) {
      const p = pointAt(woods.stream.points, cum, s)
      if (woods.bridges.every((b) => Math.hypot(b.x - p.x, b.z - p.z) > 18)) spot = p
    }
    assert.ok(spot)
    // stand on the bank, facing the water
    const nx = -spot.tz
    const nz = spot.tx
    const bank = { x: spot.x + nx * (woods.stream.width / 2 + 3), z: spot.z + nz * (woods.stream.width / 2 + 3) }
    const yaw = Math.atan2(-nz, -nx)
    assert.ok(!ctrl.wet(bank.x, bank.z))
    const walker = walk(bank, yaw, 3)
    assert.ok(!walker.wet(walker.state.x, walker.state.z))
    const startSide = Math.sign((bank.x - spot.x) * nx + (bank.z - spot.z) * nz)
    const endSide = Math.sign((walker.state.x - spot.x) * nx + (walker.state.z - spot.z) * nz)
    assert.equal(endSide, startSide, 'crossed the water without a bridge')
  })

  it('crosses the stream on a bridge', () => {
    const b = woods.bridges.find((br) => br.kind === 'bridge')
    const back = b.span / 2 + 4
    const from = { x: b.x - Math.cos(b.angle) * back, z: b.z - Math.sin(b.angle) * back }
    const ctrl = walk(from, b.angle, 2.5)
    const along = (ctrl.state.x - b.x) * Math.cos(b.angle) + (ctrl.state.z - b.z) * Math.sin(b.angle)
    assert.ok(along > b.span / 2, `stopped ${along.toFixed(1)} along the bridge`)
  })

  it('stays inside the woods', () => {
    const ctrl = walk({ x: 10, z: 10 }, Math.PI * 1.25, 30, { run: true })
    assert.ok(ctrl.state.x > -30 && ctrl.state.z > -30)
  })
})
