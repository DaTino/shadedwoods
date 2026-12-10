import assert from 'node:assert/strict'
import { test } from 'node:test'
import { growThicket } from './bramble.js'

const days = ['2026-12-09', '2026-12-10', '2027-01-01', '2026-06-21']

test("today's thicket is the same for everyone, and changes tomorrow", () => {
  assert.deepEqual(growThicket('2026-12-09'), growThicket('2026-12-09'))
  assert.notDeepEqual(growThicket('2026-12-09'), growThicket('2026-12-10'))
})

for (const day of days) {
  test(`every run in the thicket of ${day} can be reached, and none is a dead end`, () => {
    const tiles = growThicket(day)
    const open = (x, y) => tiles[y]?.[x] === 0
    const seen = new Set(['9,11'])
    const queue = [[9, 11]]
    while (queue.length) {
      const [x, y] = queue.pop()
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${y + dy}`
        if (open(x + dx, y + dy) && !seen.has(k)) {
          seen.add(k)
          queue.push([x + dx, y + dy])
        }
      }
    }
    let runs = 0
    tiles.forEach((row, y) =>
      row.forEach((t, x) => {
        if (t !== 0) return
        runs += 1
        assert.ok(seen.has(`${x},${y}`), `(${x}, ${y}) is reachable`)
        const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(x + dx, y + dy)).length
        assert.ok(ways >= 2, `(${x}, ${y}) has another way out`)
      }),
    )
    assert.ok(runs > 100, 'plenty of runs to eat along')
    // the border is all brambles
    tiles[0].forEach((t) => assert.equal(t, 1))
    tiles[tiles.length - 1].forEach((t) => assert.equal(t, 1))
  })
}
