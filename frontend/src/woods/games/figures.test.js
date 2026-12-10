import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FIGURES, matchFigures, separation, showerOn } from './figures.js'

const stars = JSON.parse(readFileSync(new URL('../sky/stars.json', import.meta.url), 'utf8')).stars

test('every star in every figure is found in the woods’ catalogue', () => {
  const found = matchFigures(stars)
  const missing = FIGURES.filter((f) => !found.some((m) => m.name === f.name)).map((f) => f.name)
  assert.deepEqual(missing, [])
  for (const fig of found) {
    for (const [k, i] of fig.index.entries()) {
      assert.ok(separation(stars[i], fig.stars[k]) < 0.6, `${fig.name} star ${k}`)
      assert.ok(stars[i][2] <= 5, `${fig.name} star ${k} is bright enough to see`)
    }
    assert.equal(new Set(fig.index).size, fig.index.length, `${fig.name} uses each star once`)
    for (const [a, b] of fig.edges) assert.ok(fig.stars[a] && fig.stars[b], `${fig.name} edge ${a}-${b}`)
  }
})

test('Betelgeuse and Rigel are who they should be', () => {
  const orion = matchFigures(stars).find((f) => f.name === 'Orion')
  assert.ok(stars[orion.index[0]][3] > 1.4, 'Betelgeuse is red')
  assert.ok(stars[orion.index[6]][3] < 0, 'Rigel is blue-white')
})

test('the Geminids are on in mid-December, and nothing much in early March', () => {
  assert.equal(showerOn(new Date(2026, 11, 13, 23)).name, 'the Geminids')
  assert.ok(showerOn(new Date(2026, 11, 13, 23)).strength > 0.6)
  assert.equal(showerOn(new Date(2026, 2, 5, 23)), null)
  assert.equal(showerOn(new Date(2027, 0, 2, 23)).name, 'the Quadrantids')
})
