import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { byAGlade, createFarLights, farAlpha, FAR, GREETINGS, greetingLabel, greetingWords, INVITE, nearestKnown } from './road.js'

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`)

describe('greetings', () => {
  it('mirror the server: six of them, and the invitation is the fifth', () => {
    assert.deepEqual(GREETINGS, ['wave', 'good_day', 'over_here', 'follow_me', 'come_sit', 'safe_wandering'])
    assert.equal(INVITE, 4)
  })

  it('a wave says nothing', () => {
    assert.equal(greetingWords(0), null)
    assert.equal(greetingLabel(0), 'Wave')
  })

  it('good day follows the hour', () => {
    assert.equal(greetingWords(1, { hour: 8 }), 'Good morning.')
    assert.equal(greetingWords(1, { hour: 14 }), 'Good afternoon.')
    assert.equal(greetingWords(1, { hour: 21 }), 'Good evening.')
    assert.equal(greetingWords(1, { hour: 2 }), 'Good evening.')
  })

  it('the invitation names a clearing if it can', () => {
    assert.equal(greetingWords(INVITE, { clearing: 'Fern Hollow' }), 'Come and sit at Fern Hollow.')
    assert.equal(greetingWords(INVITE), 'Come and sit by a fire.')
  })

  it('anything else says nothing', () => {
    assert.equal(greetingWords(9), null)
  })
})

describe('distant lights', () => {
  it('fade out far away, and again up close', () => {
    assert.equal(farAlpha(FAR.min - 1), 0)
    assert.equal(farAlpha(FAR.max + 1), 0)
    assert.equal(farAlpha(80), 1)
  })

  it('drift to where the server says, rather than jump', () => {
    const lights = createFarLights()
    lights.set([{ x: 80, z: 0 }])
    lights.step(1)
    const [first] = lights.visible({ x: 0, z: 0 })
    assert.equal(first.x, 80)
    close(first.alpha, 1)
    lights.set([{ x: 84, z: 0 }]) // the same light, a little further on
    lights.step(0.05)
    const [l] = lights.visible({ x: 0, z: 0 })
    assert.ok(l.x > 80 && l.x < 84)
    close(l.alpha, 1) // no flicker
  })

  it('fade in when new and out when gone', () => {
    const lights = createFarLights()
    lights.set([{ x: 80, z: 0 }])
    lights.step(0.2)
    close(lights.visible({ x: 0, z: 0 })[0].alpha, 0.3)
    lights.set([])
    lights.step(0.1)
    close(lights.visible({ x: 0, z: 0 })[0].alpha, 0.15)
    lights.step(1)
    assert.deepEqual(lights.visible({ x: 0, z: 0 }), [])
  })

  it('two lights far apart stay two lights', () => {
    const lights = createFarLights()
    lights.set([{ x: 80, z: 0 }])
    lights.step(1)
    lights.set([
      { x: 80, z: 0 },
      { x: -90, z: 0 },
    ])
    lights.step(1)
    assert.equal(lights.visible({ x: 0, z: 0 }).length, 2)
  })
})

describe('places', () => {
  const clearings = [
    { id: 'a', name: 'Fern Hollow', x: 0, z: 0, r: 12 },
    { id: 'b', name: 'Deep Shade', x: 100, z: 0, r: 12 },
  ]

  it('know when you are by a glade', () => {
    assert.equal(byAGlade(clearings, 20, 0), true)
    assert.equal(byAGlade(clearings, 50, 0), false)
  })

  it('invite you to the nearest clearing whose name you know', () => {
    assert.equal(nearestKnown(clearings, new Set(['a', 'b']), { x: 70, z: 0 }).name, 'Deep Shade')
    assert.equal(nearestKnown(clearings, new Set(['a']), { x: 70, z: 0 }).name, 'Fern Hollow')
    assert.equal(nearestKnown(clearings, new Set(), { x: 70, z: 0 }), null)
  })
})
