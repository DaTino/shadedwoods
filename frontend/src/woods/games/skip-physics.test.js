import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createThrow, tiltQuality } from './skip-physics.js'

// open water everywhere past x = 0, at level 0; a beach before it
const lake = { water: (x) => (x > 0 ? 0 : null), ground: () => 0.2 }

function skips(options) {
  const t = createThrow({ x: -1, y: 1, z: 0, heading: 0, ...lake, ...options })
  for (let i = 0; i < 2000 && !t.state.done; i += 1) t.step(1 / 60)
  return t.state
}

describe('skipping stones', () => {
  it('skips best at about 20 degrees', () => {
    assert.equal(tiltQuality(20), 1)
    assert.ok(tiltQuality(10) < 1 && tiltQuality(30) < 1)
    assert.equal(tiltQuality(45), 0)
    const good = skips({ power: 0.8, tilt: 20, spin: 0.8 })
    const poor = skips({ power: 0.8, tilt: 38, spin: 0.8 })
    assert.ok(good.skips > poor.skips, `${good.skips} vs ${poor.skips}`)
  })

  it('goes further with more power and more spin', () => {
    const base = { tilt: 20 }
    assert.ok(skips({ ...base, power: 1, spin: 0.5 }).skips > skips({ ...base, power: 0.2, spin: 0.5 }).skips)
    assert.ok(skips({ ...base, power: 0.7, spin: 1 }).skips >= skips({ ...base, power: 0.7, spin: 0 }).skips)
  })

  it('a stone thrown on edge just goes in', () => {
    const s = skips({ power: 1, tilt: 70, spin: 1 })
    assert.equal(s.skips, 0)
    assert.equal(s.end, 'sank')
  })

  it('a great throw skips a good few times, and always ends', () => {
    const s = skips({ power: 1, tilt: 20, spin: 1, flatness: 1 })
    assert.ok(s.skips >= 8 && s.skips < 60, `${s.skips} skips`)
    assert.ok(s.done)
  })

  it('stops on the land if it reaches the other shore', () => {
    const narrow = { water: (x) => (x > 0 && x < 6 ? 0 : null), ground: () => 0.2 }
    const t = createThrow({ x: -1, y: 1, z: 0, heading: 0, power: 1, tilt: 20, spin: 1, ...narrow })
    for (let i = 0; i < 2000 && !t.state.done; i += 1) t.step(1 / 60)
    assert.equal(t.state.end, 'landed')
  })
})
