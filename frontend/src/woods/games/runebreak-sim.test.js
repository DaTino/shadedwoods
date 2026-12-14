import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { COUNTDOWN, createRunebreak, LIVES, RELAUNCH, runesFor, speedFor, stoneAt, TAU } from './runebreak-sim.js'

// The same cases as backend/tests/test_runebreak.py: the two simulations must agree.

function game(...ids) {
  let seed = 1
  const sim = createRunebreak(() => ((seed = (seed * 16807) % 2147483647) / 2147483647))
  sim.startGame(ids)
  sim.step(COUNTDOWN + 0.01)
  assert.equal(sim.phase, 'playing')
  return sim
}
const aim = (sim, x, y, angle, speed = 0.8) => (sim.sparks = [[x, y, Math.cos(angle) * speed, Math.sin(angle) * speed]])
function run(sim, seconds) {
  const events = []
  for (let t = 0; t < seconds && sim.phase === 'playing'; t += 1 / 30) events.push(...sim.step(1 / 30))
  return events
}
const close = (a, b) => Math.abs(a - b) < 1e-6

describe('Runebreak (offline copy)', () => {
  it('gives one player the whole rim', () => {
    const sim = game('a')
    sim.setPaddle('a', 2.5)
    assert.ok(close(sim.players.a.angle, 2.5))
    assert.equal(sim.ownerOf(-3), 'a')
  })

  it('shares the rim out in arcs and keeps each lantern in its own', () => {
    const sim = game('a', 'b', 'c')
    assert.ok(close(Object.values(sim.players).reduce((s, p) => s + p.width, 0), TAU))
    for (const [pid, p] of Object.entries(sim.players)) {
      assert.equal(sim.ownerOf(p.start + p.width / 2), pid)
      sim.setPaddle(pid, p.start - 1)
      const offset = (((p.angle - p.start) % TAU) + TAU) % TAU
      assert.ok(offset >= p.half - 1e-9 && offset <= p.width - p.half + 1e-9)
    }
  })

  it('sends the spark back in off a lantern', () => {
    const sim = game('a')
    sim.setPaddle('a', 0)
    aim(sim, 0.8, 0, 0)
    assert.ok(run(sim, 0.5).some((e) => e.e === 'paddle'))
    const [x, y, vx, vy] = sim.sparks[0]
    assert.ok(x * vx + y * vy < 0)
  })

  it('loses a spark past the lanterns, and three end the game', () => {
    const sim = game('a')
    let events = []
    for (const left of [2, 1, 0]) {
      sim.setPaddle('a', Math.PI)
      aim(sim, 0.8, 0, 0)
      events = run(sim, 1)
      assert.ok(events.some((e) => e.e === 'lost' && e.lives === left))
      if (left) sim.step(RELAUNCH + 0.01)
    }
    assert.equal(sim.phase, 'over')
    assert.equal(LIVES, 3)
  })

  it('lights runes on the stones, and clears the level when all are lit', () => {
    const sim = game('a')
    const [sx, sy] = stoneAt(0)
    aim(sim, sx, sy + 0.25, -Math.PI / 2)
    assert.ok(run(sim, 0.4).some((e) => e.e === 'rune' && e.stone === 0 && e.n === 1))
    assert.equal(sim.score, 10)
    sim.lit = new Array(7).fill(runesFor(1))
    sim.lit[3] = runesFor(1) - 1
    const [tx, ty] = stoneAt(3)
    aim(sim, tx + 0.25 * Math.cos(1), ty + 0.25 * Math.sin(1), 1 + Math.PI)
    assert.ok(run(sim, 0.5).some((e) => e.e === 'cleared'))
  })

  it('makes later levels harder', () => {
    assert.ok(runesFor(1) < runesFor(3))
    assert.ok(speedFor(1) < speedFor(4) && speedFor(4) <= 1)
  })
})
