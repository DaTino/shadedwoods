import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ARCH,
  BLUFF,
  BLUFF_GATE,
  bluffFor,
  createBluffWalk,
  crossed,
  findFor,
  findScore,
  findSpot,
  FINDS,
  gateFacing,
  gateLocal,
  momentWords,
  otherMoment,
  pillarsOf,
  seasonOf,
  toBluff,
  toWoods,
} from './beyond.js'
import { makeRng } from './map/rng.js'

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps

test('over there, it is half a year and half a day on', () => {
  const here = new Date(2026, 11, 17, 21, 30) // a December night
  const there = otherMoment(here)
  assert.equal(there.getMonth(), 5) // June
  assert.equal(there.getDate(), 18) // (twelve hours on, past midnight)
  assert.equal(there.getHours(), 9)
  assert.equal(seasonOf(here), 'winter')
  assert.equal(seasonOf(there), 'summer')
})

test('the seasons, by the calendar', () => {
  const at = (m, d) => seasonOf(new Date(2027, m - 1, d, 12))
  assert.deepEqual([at(2, 28), at(3, 1), at(5, 31), at(6, 1), at(8, 31), at(9, 1), at(11, 30), at(12, 1), at(1, 10)], ['winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter', 'winter'])
})

test('the other moment, in a few words', () => {
  assert.equal(momentWords(new Date(2027, 5, 18, 9), 30), 'a June morning')
  assert.equal(momentWords(new Date(2027, 0, 3, 23), -40), 'a January night')
  assert.equal(momentWords(new Date(2027, 2, 3, 18), 0), 'a March dusk')
})

test('through the gate and back again comes out where you went in', () => {
  const gate = { x: 300, z: 410, yaw: 1.1 }
  for (const [x, z, yaw] of [[299, 409.2, 1.1], [302, 412, -0.4], [296, 405, 3]]) {
    const there = toBluff(gate, x, z, yaw)
    const back = toWoods(gate, there.x, there.z, there.yaw)
    assert.ok(near(back.x, x) && near(back.z, z) && near(back.yaw, yaw))
  }
  // just behind the woods' gate is just behind the bluff's; facing through it, you face north
  const behind = toBluff(gate, gate.x - Math.cos(gate.yaw) * 2, gate.z - Math.sin(gate.yaw) * 2, gate.yaw)
  assert.ok(near(behind.x, 0) && near(behind.z, 2) && near(behind.yaw, -Math.PI / 2))
})

test('you cross only through the opening, and only the one way', () => {
  const gate = { x: 0, z: 0, yaw: 0 } // its front faces +x
  const step = (ax, az, bx, bz, way) => crossed(gate, { x: ax, z: az }, { x: bx, z: bz }, way)
  assert.ok(step(-0.2, 0, 0.1, 0, 1)) // from behind, through the middle
  assert.ok(step(-0.2, 0.8, 0.1, 0.8, 1))
  assert.ok(!step(-0.2, 1.3, 0.1, 1.3, 1), 'round the side, not through it')
  assert.ok(!step(0.2, 0, -0.1, 0, 1), 'from the front: just through an arch')
  assert.ok(step(0.2, 0, -0.1, 0, -1))
  const pillars = pillarsOf(gate)
  assert.ok(pillars.every((p) => near(Math.abs(p.z), ARCH.pillar) && near(p.x, 0)))
  assert.ok(ARCH.pillar - ARCH.pillarR > ARCH.opening - 0.1, 'the opening is between the pillars')
})

test('the gate stands its own way each day', () => {
  const a = gateFacing('2026-12-17', 'site_3')
  assert.equal(a, gateFacing('2026-12-17', 'site_3'))
  assert.notEqual(a, gateFacing('2026-12-18', 'site_3'))
})

test('the bluff: a promontory, clear round the gate and ahead of it, out to the tip', () => {
  for (const seed of ['2026-12-17', '2026-12-18', 'x']) {
    const b = bluffFor(seed)
    assert.ok(b.inside(0, -5) && b.inside(0, BLUFF.thicket - BLUFF.reach + 3), 'you can walk out to the tip')
    assert.ok(!b.inside(0, BLUFF.thicket - BLUFF.reach - 4) && !b.inside(BLUFF.half + 3, -10), 'and no further')
    for (const t of b.trees.filter((t) => !t.edge)) {
      assert.ok(Math.hypot(t.x, t.z) > 5.5, 'nothing crowds the gate')
      assert.ok(!(t.z < 0 && Math.abs(t.x) < 3.2), 'the way out is open: you see the valley as you step through')
      assert.ok(b.inside(t.x, t.z))
    }
    assert.ok(b.trees.length > 20 && b.rocks.length > 4)
    assert.ok(b.heightAt(0, 0) === 0 && Math.abs(b.heightAt(5, -20)) < 1.5)
    assert.ok(b.rimDist(b.head.x, b.head.z) < 0.01, 'the falls come over the rim')
  }
  assert.deepEqual(bluffFor('a').rim, bluffFor('a').rim)
  assert.notDeepEqual(bluffFor('a').rim, bluffFor('b').rim)
})

test('walking the bluff: out to the edge and over it; back through the gate; held in by the thicket', () => {
  const b = bluffFor('2026-12-17')
  const go = (walk, input, seconds) => {
    for (let i = 0; i < seconds * 60; i += 1) {
      const st = walk.update(1 / 60, input)
      if (st.event) return st.event
    }
    return null
  }
  // straight out from the gate, north, to the tip and off it
  const out = createBluffWalk(b, { x: 0, z: -0.3, yaw: -Math.PI / 2 })
  assert.equal(go(out, { forward: 1 }, 12), 'fall')
  assert.ok(out.state.z < BLUFF.thicket - BLUFF.reach + 6)
  // back south, through the opening
  const back = createBluffWalk(b, { x: 0, z: -4, yaw: Math.PI / 2 })
  assert.equal(go(back, { forward: 1 }, 3), 'gate')
  // into a pillar: stopped short
  const pillar = createBluffWalk(b, { x: ARCH.pillar, z: -3, yaw: Math.PI / 2 })
  go(pillar, { forward: 1 }, 2)
  assert.ok(pillar.state.z < -ARCH.pillarR || Math.abs(pillar.state.x - ARCH.pillar) > ARCH.pillarR, 'round the pillar, not through it')
  // the thicket, behind
  const south = createBluffWalk(b, { x: 0.2, z: 3, yaw: Math.PI / 2 })
  go(south, { forward: 1 }, 4)
  assert.ok(south.state.z <= BLUFF.thicket - 0.5)
})

test('one thing to find a visit, of the season over there (and some only by night)', () => {
  const rng = makeRng('finds')
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const seen = new Set()
    for (let i = 0; i < 300; i += 1) seen.add(findFor(season, false, () => rng.next()))
    assert.ok([...seen].every((k) => FINDS[k].season === season && !FINDS[k].night), `${season} by day`)
    assert.equal(seen.size, 3)
    const night = new Set()
    for (let i = 0; i < 300; i += 1) night.add(findFor(season, true, () => rng.next()))
    assert.ok([...night].some((k) => FINDS[k].night), `${season} by night`)
  }
  const b = bluffFor('2026-12-17')
  for (const kind of Object.keys(FINDS)) {
    const at = findSpot(b, kind, () => rng.next())
    assert.ok(b.inside(at.x, at.z) && Math.hypot(at.x, at.z) >= 9, kind)
    assert.ok(!b.solids.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < s.r + 0.6))
  }
  // the journal page keeps every kind: the more kinds ever, the better the round
  assert.ok(findScore(3, 'acorn') > findScore(2, 'firefly'))
})

test('the bluff gate faces north', () => {
  assert.equal(gateLocal(BLUFF_GATE, 0, -5).along, 5)
})
