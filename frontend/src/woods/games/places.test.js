import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findGameAt } from './places.js'

const sites = [
  { id: 'site_1', kind: 'lantern', x: 10, z: 10, clear: 4.5 },
  { id: 'site_2', kind: 'chimney', x: 50, z: 50, clear: 6 },
  { id: 'site_3', kind: 'graves', x: 90, z: 10, clear: 5.5 },
  { id: 'site_4', kind: 'bench', x: 130, z: 10, clear: 4.5 },
]
const summit = { x: 200, z: 200, r: 6 }
const base = { here: null, chatOpen: false, atSummit: false, summit, sites, cairns: [{ place: 'cairn-3', x: 300, z: 300 }] }
const at = (x, z, yaw = 0) => ({ at: { x, z, yaw } })
const NOON = 0.95
const MIDNIGHT = 0.02
const DUSK = 0.5

test('the lantern only lets you play once it is dark', () => {
  assert.equal(findGameAt({ ...base, ...at(11, 10), day: NOON }).available, false)
  assert.deepEqual(
    (({ id, available, place }) => ({ id, available, place }))(findGameAt({ ...base, ...at(11, 10), day: MIDNIGHT })),
    { id: 'moth', available: true, place: 'site_1' },
  )
})

test('the woodpile opens at dusk; the nameless stones any time; the bench at dusk', () => {
  assert.equal(findGameAt({ ...base, ...at(50, 51), day: DUSK }).id, 'woodpile')
  assert.equal(findGameAt({ ...base, ...at(50, 51), day: DUSK }).available, true)
  assert.equal(findGameAt({ ...base, ...at(50, 51), day: NOON }).available, false)
  assert.equal(findGameAt({ ...base, ...at(90, 11), day: NOON }).id, 'statues')
  assert.equal(findGameAt({ ...base, ...at(130, 10), day: NOON }).available, false)
  assert.deepEqual((({ id, available, site }) => [id, available, site.id])(findGameAt({ ...base, ...at(130, 10), day: DUSK - 0.1 })), ['stillness', true, 'site_4'])
})

test('clearing games need you to be in the clearing, and some need the dark', () => {
  const grove = { id: 'clearing_3' }
  assert.equal(findGameAt({ ...base, ...at(0, 0), here: grove, chatOpen: true, day: NOON }).id, 'wisps')
  assert.equal(findGameAt({ ...base, ...at(0, 0), here: grove, chatOpen: false, day: NOON }), null)
  const deep = { id: 'clearing_5' }
  assert.equal(findGameAt({ ...base, ...at(0, 0), here: deep, chatOpen: true, day: NOON }).available, false)
  assert.equal(findGameAt({ ...base, ...at(0, 0), here: deep, chatOpen: true, day: MIDNIGHT }).available, true)
  assert.equal(findGameAt({ ...base, ...at(0, 0), here: { id: 'clearing_9' }, chatOpen: true, day: NOON }), null)
  assert.equal(findGameAt({ ...base, ...at(0, 0), here: { id: 'clearing_8' }, chatOpen: true, day: NOON }).available, false) // the lamps, at dusk
  // the Old Burn's vine and the Drowned Wood's fishing, at any hour
  for (const [id, game] of [['clearing_20', 'embervine'], ['clearing_11', 'fishing']]) {
    const found = findGameAt({ ...base, ...at(0, 0), here: { id }, chatOpen: true, day: NOON })
    assert.deepEqual([found.id, found.available, found.place], [game, true, id])
  }
})

test('the knoll: stars by night; a cairn spot beside it any time', () => {
  assert.equal(findGameAt({ ...base, ...at(201, 200), atSummit: true, day: MIDNIGHT }).available, true)
  assert.equal(findGameAt({ ...base, ...at(201, 200), atSummit: true, day: NOON }).available, false)
  assert.equal(findGameAt({ ...base, ...at(301, 300), day: NOON }).place, 'cairn-3')
})

test('your boat, a bridge, a beach', () => {
  assert.equal(findGameAt({ ...base, ...at(400, 400), myBoat: { x: 401, z: 400 }, day: NOON }).id, 'rowing')
  const leafboats = { spotAt: (x) => (x === 500 ? { place: 'bridge-2', bridge: {} } : null) }
  assert.equal(findGameAt({ ...base, ...at(500, 0), leafboats, day: NOON }).place, 'bridge-2')
  const skipping = { spotAt: (x) => (x === 600 ? { place: 'beach-4' } : null) }
  assert.equal(findGameAt({ ...base, ...at(600, 0), skipping, leafboats, day: NOON }).place, 'beach-4')
  assert.equal(findGameAt({ ...base, ...at(700, 0), skipping, leafboats, day: NOON }), null)
})
