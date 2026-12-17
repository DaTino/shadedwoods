import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CELLS, cellAt, createLocalPond, createToadstools, KINDS, kindsFor, LIVES, MAX_ROUNDS, warningFor, wayTo } from './toadstool-sim.js'

/** A pond with fixed randomness, and a run-until-phase helper. */
function pond(ids = ['a'], seed = 7) {
  let a = seed
  const p = createToadstools(() => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  })
  p.startGame(ids)
  const until = (phase, limit = 30) => {
    const events = []
    for (let t = 0; p.phase !== phase && t < limit; t += 0.05) events.push(...p.step(0.05))
    assert.equal(p.phase, phase, `reached ${phase}`)
    return events
  }
  return { p, until }
}

const ofKind = (p, kind, other = false) => p.caps.findIndex((k) => (other ? k !== kind : k === kind))

test('mirrors the server: 21 toadstools, four kinds (then seven), three lives, forty rounds, the same warnings', () => {
  assert.equal(CELLS.length, 21)
  for (const [c, r] of [[0, 0], [4, 0], [0, 4], [4, 4]]) assert.equal(cellAt(c, r), null)
  assert.deepEqual(KINDS, ['red', 'brown', 'violet', 'pale', 'gold', 'blue', 'green'])
  assert.deepEqual([1, 5, 6, 11, 12, 19, 20, 40].map((n) => kindsFor(n).length), [4, 4, 5, 5, 6, 6, 7, 7])
  assert.equal(LIVES, 3)
  assert.equal(MAX_ROUNDS, 40)
  ;[3, 2.9, 2, 1, 1].forEach((want, i) => assert.ok(Math.abs(warningFor([1, 2, 11, 21, 30][i]) - want) < 1e-9))
})

test('the kinds start even, and frogs start apart, from the middle', () => {
  const { p } = pond(['a', 'b'])
  const counts = kindsFor(1).map((k) => p.caps.filter((c) => c === k).length).sort()
  assert.deepEqual(counts, [5, 5, 5, 6])
  assert.ok(p.caps.every((k) => kindsFor(1).includes(k)), 'four kinds to begin with')
  assert.equal(p.frogs.get('a').cell, cellAt(2, 2))
  assert.notEqual(p.frogs.get('b').cell, p.frogs.get('a').cell)
})

test('a frog hops one neighbour at a time, never into open water', () => {
  const { p } = pond()
  assert.ok(p.hop('a', 'up'))
  assert.equal(p.hop('a', 'up'), false, 'still in the air')
  p.step(0.25)
  p.frogs.get('a').cell = cellAt(1, 0)
  assert.equal(p.hop('a', 'left'), false, 'the corner is water')
  assert.equal(p.hop('a', 'up'), false, 'off the edge')
})

test('the other kinds sink, and a frog on one goes in, loses a life, and climbs out onto one that stayed up', () => {
  const { p, until } = pond(['dry', 'wet'])
  until('call')
  const safe = p.safe
  p.frogs.get('dry').cell = ofKind(p, safe)
  p.frogs.get('wet').cell = ofKind(p, safe, true)
  const events = until('under')
  assert.ok(events.some((e) => e.e === 'splash' && e.who === 'wet'))
  assert.equal(p.frogs.get('wet').lives, LIVES - 1)
  assert.equal(p.frogs.get('dry').score, 1)
  const stayed = p.caps.map((k, i) => (k === safe ? i : -1)).filter((i) => i >= 0)
  until('rise')
  assert.ok(stayed.includes(p.frogs.get('wet').cell))
  assert.ok(!p.sunk.some(Boolean))
})

test('three splashes and you are out; when everyone is out the game is over', () => {
  const { p, until } = pond(['a'])
  let events = []
  for (let n = 0; n < LIVES; n += 1) {
    until('call')
    p.frogs.get('a').cell = ofKind(p, p.safe, true)
    events = until(n < LIVES - 1 ? 'under' : 'over')
  }
  assert.ok(events.some((e) => e.e === 'out' && e.who === 'a' && e.score === 0))
  assert.deepEqual(events.at(-1), { e: 'over', rested: false, scores: {} })
})

test('as the rounds go on, new kinds come up: gold at round 6, blue at 12, green at 20; fewer of each stay up', () => {
  const { p, until } = pond(['dry'])
  const news = []
  const seen = {}
  while (p.round < 21) {
    news.push(...until('call').filter((e) => e.e === 'new'))
    p.frogs.get('dry').cell = ofKind(p, p.safe) // (kept dry)
    news.push(...until('rise').filter((e) => e.e === 'new'))
    seen[p.round + 1] = new Set(p.caps)
  }
  assert.deepEqual(news.map((e) => [e.kind, e.round]), [['gold', 6], ['blue', 12], ['green', 20]])
  for (const [n, kinds] of Object.entries(seen)) assert.deepEqual([...kinds].sort(), [...kindsFor(Number(n))].sort(), `round ${n}`)
})

test('the way across: the first hop of the shortest path over toadstools still up', () => {
  const sunk = CELLS.map(() => false)
  assert.equal(wayTo(cellAt(2, 2), [cellAt(2, 0)], sunk), 'up')
  assert.equal(wayTo(cellAt(2, 2), [cellAt(2, 2)], sunk), null, 'already there')
  sunk[cellAt(2, 1)] = true // the way straight up is under water: go round
  assert.ok(['left', 'right'].includes(wayTo(cellAt(2, 2), [cellAt(2, 0)], sunk)))
})

test('on this device: the pond runs, the other frogs make for the right kind, and a game ends and another begins', () => {
  const pondHere = createLocalPond('me', { bots: 3, day: '2026-12-15' })
  const seen = []
  let last = null
  pondHere.onState((s) => {
    last = s
    seen.push(...s.events)
  })
  pondHere.open()
  for (let i = 0; i < 60 * 240; i += 1) pondHere.tick(1 / 60) // (you never move)
  assert.equal(last.role, 'player')
  assert.equal(last.frogs.length, 4)
  assert.ok(seen.some((e) => e.e === 'out' && e.who === 'me'), 'standing still, you go in, sooner or later')
  const dry = seen.filter((e) => e.e === 'splash').length
  assert.ok(dry > 0)
  assert.ok(seen.some((e) => e.e === 'over'), 'the game ends')
  assert.ok(seen.filter((e) => e.e === 'call' && e.round === 1).length >= 2, 'and another begins')
  // the other frogs mostly get it right
  const outs = seen.filter((e) => e.e === 'out' && e.who !== 'me')
  assert.ok(outs.every((e) => e.score >= 1) || outs.length === 0, 'they last a while')
})
