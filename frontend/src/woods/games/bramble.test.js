import assert from 'node:assert/strict'
import { test } from 'node:test'
import { growThicket, THICKETS } from './bramble.js'

const days = ['2026-12-09', '2026-12-10', '2027-01-01', '2026-06-21']

test('each day grows four thickets', () => {
  assert.equal(THICKETS.length, 4)
})

test("today's thickets are the same for everyone, and change tomorrow", () => {
  for (let n = 0; n < 4; n += 1) {
    assert.deepEqual(growThicket('2026-12-09', n), growThicket('2026-12-09', n))
    assert.notDeepEqual(growThicket('2026-12-09', n), growThicket('2026-12-10', n))
  }
})

test("a day's four thickets are four different mazes", () => {
  for (const day of days) {
    const mazes = [0, 1, 2, 3].map((n) => JSON.stringify(growThicket(day, n)))
    assert.equal(new Set(mazes).size, 4, day)
  }
})

test('the first thicket is the maze the day has always grown', () => {
  // (so keepsakes kept before there were four still draw the right maze)
  assert.deepEqual(growThicket('2026-12-09'), growThicket('2026-12-09', 0))
  assert.equal(growThicket('2026-12-09', 0).map((row) => row.join('')).join('|'), FIRST_OF_2026_12_09)
})

for (const day of days) {
  for (let n = 0; n < 4; n += 1) {
    test(`every run in thicket ${n + 1} of ${day} can be reached, and none is a dead end`, () => {
      const tiles = growThicket(day, n)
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
      // the border is all brambles, and the wren, the lantern's nook and the rose hips are on runs
      tiles[0].forEach((t) => assert.equal(t, 1))
      tiles[tiles.length - 1].forEach((t) => assert.equal(t, 1))
      tiles.forEach((row) => assert.ok(row[0] === 1 && row[row.length - 1] === 1))
      for (const [x, y] of [[9, 11], [9, 6], [1, 1], [17, 1], [1, 11], [17, 11]]) assert.ok(open(x, y), `(${x}, ${y}) is open`)
    })
  }
}

const FIRST_OF_2026_12_09 = '1111111111111111111|1000000000000000001|1010111010111110101|1010000010000010001|1011111111101011101|1010000000101010001|1010111110101010111|1010100010100010001|1010101010101111101|1010001010100000101|1011111010101110101|1000000010000000001|1111111111111111111'
