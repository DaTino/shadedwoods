import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeRoom } from './labels.js'

const overlap = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y > b.y - b.h && a.y - a.h < b.y

test('labels move up until none covers another; the lowest stays put', () => {
  const labels = [
    { x: 100, y: 200, w: 80, h: 14 },
    { x: 120, y: 206, w: 160, h: 34 },
    { x: 90, y: 190, w: 80, h: 14 },
    { x: 130, y: 180, w: 60, h: 34 },
    { x: 400, y: 203, w: 80, h: 14 },
  ]
  makeRoom(labels)
  for (const a of labels) for (const b of labels) assert.ok(a === b || !overlap(a, b), JSON.stringify([a, b]))
  assert.equal(labels[1].y, 206)
  assert.equal(labels[4].y, 203) // off to the side: left alone
})
