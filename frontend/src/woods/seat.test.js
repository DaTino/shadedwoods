import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bearingOf, pointName } from './compass.js'
import { layoutWoods } from './layout.js'
import { generateDecor } from './map/decor.js'
import { generateWoods } from './map/generator.js'
import { CLEARING_POOL } from './map/rooms.js'
import { seatedView } from './seat.js'

test('the compass agrees with the map: up is north, right is east', () => {
  assert.equal(bearingOf(0, -1), 0)
  assert.equal(bearingOf(1, 0), 90)
  assert.equal(bearingOf(0, 1), 180)
  assert.equal(bearingOf(-1, 0), 270)
  assert.equal(pointName(44), 'north-east')
  assert.equal(pointName(350), 'north')
})

test('a seat looks at the fire from the side with nothing in the way', () => {
  const hearth = { x: 0, z: 0 }
  const clearing = { x: 0, z: 0, r: 12 }
  // boulders all round, but for a gap to the east
  const boards = []
  for (let i = 2; i <= 22; i += 1) {
    const a = (i / 24) * Math.PI * 2
    boards.push({ sprite: 'boulder_0', x: Math.cos(a) * 6.5, z: Math.sin(a) * 6.5, w: 2.6 })
  }
  const view = seatedView({ hearth, clearing, boards, height: () => 0, tallOf: () => 2 })
  assert.ok(view.from[0] > 6 && Math.abs(view.from[2]) < 3, `sits to the east (${view.from})`)
  assert.equal(view.blocked, 0)
})

test('mist and low plants never push a seat aside', () => {
  const boards = [
    { sprite: 'mist', x: 5, z: 0, w: 9 },
    { sprite: 'fern_0', x: -5, z: 0, w: 1.7 },
  ]
  const view = seatedView({ hearth: { x: 0, z: 0 }, clearing: { x: 0, z: 0, r: 12 }, boards, height: () => 0, tallOf: (b) => (b.sprite === 'mist' ? 4 : 0.6) })
  assert.equal(view.blocked, 0)
})

test('every clearing has a seat inside its glade, with a clear view of the circle', () => {
  const ids = CLEARING_POOL.map((c) => c.id)
  for (let k = 0; k < ids.length; k += 9) {
    const rooms = [...CLEARING_POOL.slice(k), ...CLEARING_POOL].slice(0, 9)
    const woods = generateWoods(`seat-${k}`, { rooms })
    const layout = layoutWoods(woods, generateDecor(woods))
    for (const c of woods.clearings) {
      const hearth = layout.hearths.find((h) => h.clearing === c.id)
      const view = seatedView({ hearth, clearing: c, boards: layout.boards, height: () => 0, tallOf: (b) => b.w * 1.4 })
      assert.ok(Math.hypot(view.from[0] - c.x, view.from[2] - c.z) <= c.r + 0.5, `${c.name}: the seat is in the glade`)
      assert.ok(view.blocked < 0.6, `${c.name}: nothing much in the way (${view.blocked.toFixed(2)})`)
    }
  }
})
