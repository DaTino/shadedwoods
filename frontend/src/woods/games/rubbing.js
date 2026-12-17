/**
 * The Rubbing (The Standing Stone): rain in the grooves. The old stone's face is worn into squares,
 * each with a length of groove cut into it, straight or bent. Rain gathers in the cup at the stone's
 * top, and when the cup is full it spills down into the grooves. Turn the squares ahead of the water
 * so it runs through every rune on the stone before it runs off; each rune glows as it fills. Water
 * never runs uphill. The runes are cut too deep to turn, moss holds no water, and a square the water
 * has run through stays as it is. Each stone is bigger, with more runes, and the rain comes harder.
 * Today's stones are the same for everyone; the first stone left with a rune still dry ends the run.
 *
 * Tip the cup early (or, once the water's running, make the rain come harder) for more, at more risk.
 *
 * The haunting: there's a hole worn right through the stone. Once, something looks back through it.
 */
import { banded, clamp, glow, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const TILE = 14
export const CAP = 10000
// sides: 0 up, 1 right, 2 down, 3 left
const DX = [0, 1, 0, -1]
const DY = [-1, 0, 1, 0]
const back = (d) => (d + 2) % 4
const KEYS = ['up', 'right', 'down', 'left']

// the woods' own runes, cut into the stone; nobody knows what they say
export const RUNES = [
  ['..#..', '.###.', '#.#.#', '..#..', '..#..', '.#.#.', '#...#'],
  ['#...#', '.#.#.', '..#..', '..#..', '..#..', '.#.#.', '#...#'],
  ['#....', '##...', '#.#..', '#..#.', '#.#..', '##...', '#....'],
  ['..#..', '..#..', '#.#.#', '.###.', '..#..', '..#..', '..#..'],
  ['#.#..', '#.#..', '###..', '#.#..', '#.##.', '#.#.#', '#.#..'],
  ['..#..', '.#.#.', '#...#', '.#.#.', '..#..', '..#..', '..#..'],
  ['#....', '.#...', '..#..', '...#.', '..#..', '.#...', '#....'],
  ['..#..', '..#..', '.#.#.', '#.#.#', '..#..', '..#..', '.###.'],
  ['#.#.#', '.###.', '..#..', '..#..', '..#..', '..#..', '..#..'],
  ['.###.', '#...#', '#.#.#', '#.##.', '#....', '.#...', '..##.'],
  ['..#..', '..##.', '..#.#', '..##.', '..#..', '.##..', '#.#..'],
  ['..#..', '.#.#.', '#.#.#', '..#..', '#.#.#', '.#.#.', '..#..'],
]
// (an older rubbing may hold one that isn't among them)
const STRANGE = ['.#.#.', '#...#', '..#..', '.#.#.', '#...#', '.#.#.', '..#..']
const glyphOf = (k) => (k >= 0 && k < RUNES.length ? RUNES[k] : STRANGE)

/** Which sides a square's groove opens on. */
export function openings(tile) {
  if (tile.kind === 'line') return tile.rot % 2 ? [1, 3] : [0, 2]
  if (tile.kind === 'bend') return [tile.rot % 4, (tile.rot + 1) % 4]
  return []
}

/** Where water that comes into a square on side `from` runs out, or -1: it can't get in, or it would have to run uphill. */
export function runsOut(tile, from) {
  if (tile.wet) return -1
  const o = openings(tile)
  if (!o.includes(from)) return -1
  const out = o[0] === from ? o[1] : o[0]
  return out === 0 ? -1 : out
}

/** The turn of a square that carries water in on side a and out on side b. */
function turnFor(a, b) {
  if (back(a) === b) return { kind: 'line', rot: a % 2 }
  return { kind: 'bend', rot: (a + 1) % 4 === b ? a : b }
}

/** Stone n (0 the first): how big, how many runes, how soon the rain comes and how fast it runs. */
export function levelOf(n) {
  return {
    cols: Math.min(7, 5 + Math.floor(n / 2)),
    rows: Math.min(6, 4 + Math.floor((n + 1) / 2)),
    runes: Math.min(8, 2 + n),
    gather: Math.max(6, 12 - n * 0.8), // seconds until the cup spills (always long enough to read the stone)
    flow: Math.max(0.45, 2.2 - n * 0.15), // seconds for the water to run through a square
    moss: Math.min(6, n),
  }
}

/**
 * Stone n (0 the first) of the day. Every stone can be done: its runes lie along a way the rain can
 * run (down, and along, never up) from the cup to the foot of the stone; `route` is that way, each
 * square with the turn that carries the water on. Every other square is turned at random.
 */
export function stoneFor(day, n) {
  const L = levelOf(n)
  const r = seeded(day, 'rubbing', n)
  const pick = (k) => Math.floor(r() * k)
  const want = Math.min(Math.floor(L.cols * L.rows * 0.55), 6 + 2 * n)
  let best = null
  for (let tries = 0; tries < 200; tries += 1) {
    const cup = pick(L.cols)
    const way = []
    let x = cup
    for (let y = 0; y < L.rows; y += 1) {
      // along this row a little way (or not), then down
      const room = { 3: x, 1: L.cols - 1 - x }
      const d = room[1] && room[3] ? (r() < 0.5 ? 1 : 3) : room[1] ? 1 : room[3] ? 3 : 0
      const k = d && r() < 0.75 ? 1 + pick(room[d]) : 0
      if (!k) way.push({ x, y, from: 0, to: 2 })
      else {
        way.push({ x, y, from: 0, to: d })
        for (let i = 1; i < k; i += 1) way.push({ x: x + DX[d] * i, y, from: back(d), to: d })
        x += DX[d] * k
        way.push({ x, y, from: back(d), to: 2 })
      }
    }
    if (!best || Math.abs(way.length - want) < Math.abs(best.way.length - want)) best = { way, cup }
    if (Math.abs(way.length - want) <= 1) break
  }
  const { way, cup } = best
  const runes = Math.min(L.runes, way.length)
  const glyphs = RUNES.map((_, i) => i)
  for (let i = glyphs.length - 1; i > 0; i -= 1) {
    const j = pick(i + 1)
    ;[glyphs[i], glyphs[j]] = [glyphs[j], glyphs[i]]
  }
  // one rune in each stretch of the way, so they're spread along it (and never two on one square)
  const at = []
  for (let i = 0; i < runes; i += 1) {
    const raw = Math.floor(((i + 0.15 + r() * 0.7) * way.length) / runes)
    at.push(clamp(raw, (at[i - 1] ?? -1) + 1, way.length - (runes - i)))
  }
  const tiles = Array.from({ length: L.rows }, () => Array.from({ length: L.cols }, () => null))
  const route = []
  way.forEach((w, i) => {
    const t = turnFor(w.from, w.to)
    route.push({ x: w.x, y: w.y, rot: t.rot })
    const rune = at.includes(i) ? glyphs[at.indexOf(i)] : -1
    // every square on the way but the runes starts turned wrong (or, sometimes, a straight one right)
    const rot = rune >= 0 ? t.rot : t.kind === 'line' ? (r() < 0.8 ? t.rot + 1 : t.rot) % 2 : (t.rot + 1 + pick(3)) % 4
    tiles[w.y][w.x] = { kind: t.kind, rot, rune }
  })
  const spare = []
  for (let y = 0; y < L.rows; y += 1) for (let x = 0; x < L.cols; x += 1) if (!tiles[y][x]) spare.push({ x, y })
  for (let i = spare.length - 1; i > 0; i -= 1) {
    const j = pick(i + 1)
    ;[spare[i], spare[j]] = [spare[j], spare[i]]
  }
  spare.forEach(({ x, y }, i) => {
    tiles[y][x] = i < L.moss ? { kind: 'moss', rot: 0, rune: -1 } : { kind: r() < 0.4 ? 'line' : 'bend', rot: pick(4), rune: -1 }
  })
  return { ...L, n, cup, tiles, route, runes, gx: Math.round(80 - (L.cols * TILE) / 2), gy: 112 - L.rows * TILE }
}

/** Run the water all the way through the stone as it's turned now (no clock): which runes fill. */
export function pour(stone) {
  const wet = new Set()
  let x = stone.cup
  let y = 0
  let from = 0
  let full = 0
  let squares = 0
  for (;;) {
    if (x < 0 || x >= stone.cols || y >= stone.rows) break
    const tile = stone.tiles[y][x]
    const out = wet.has(`${x},${y}`) ? -1 : runsOut(tile, from)
    if (out < 0) break
    wet.add(`${x},${y}`)
    squares += 1
    if (tile.rune >= 0) full += 1
    x += DX[out]
    y += DY[out]
    from = back(out)
  }
  return { full, squares, all: full === stone.runes }
}

// ---- the woods, the stone ----

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y >= 113) return banded([[0, '#2e3e24'], [1, '#1a2414']], (y - 113) / 7, x, y)
    const trunk = [7, 19, 29, 131, 143, 152].some((tx, i) => Math.abs(x - tx) < 2 + (i % 3))
    if (trunk) return banded([[0, '#1c2026'], [1, '#14181c']], y / H, x, y)
    return banded([[0, '#3e4656'], [0.6, '#28303c'], [1, '#1c222a']], y / H, x, y, { spread: 0.12 })
  })
}

/** Where the stone's edges and the hole worn through it are. */
function shapeOf(st) {
  const left = st.gx - 8
  const right = st.gx + st.cols * TILE + 8
  const r = seeded('rubbing-shape', st.n, st.cup)
  const tilt = (r() - 0.5) * 8
  const top = Math.max(4, st.gy - 22 + Math.abs(tilt) / 2)
  const R = 12
  const topAt = (x) => {
    const u = x - left
    const v = right - 1 - x
    const shoulder = u < R ? R - Math.sqrt(R * R - (R - u) ** 2) : v < R ? R - Math.sqrt(R * R - (R - v) ** 2) : 0
    return top + (tilt * (x - left)) / (right - left) - tilt / 2 + shoulder + Math.round(Math.sin(x * 0.8 + st.n) * 0.7)
  }
  const hole = { x: st.cup < st.cols / 2 ? right - 20 : left + 20, y: Math.round(topAt(st.cup < st.cols / 2 ? right - 20 : left + 20) + 8) }
  return { left, right, topAt, hole }
}

function stoneCanvas(st, shape) {
  const { left, right, topAt, hole } = shape
  return paint(W, H, (x, y) => {
    if (x < left || x >= right || y < topAt(x) || y >= 116) return null
    const hx = (x - hole.x) / 3.6
    const hy = (y - hole.y) / 2.6
    if (hx * hx + hy * hy <= 1) return banded([[0, '#0a0e18'], [1, '#141a26']], (y - hole.y + 3) / 6, x, y) // the woods beyond
    if (hx * hx + hy * hy <= 1.7 && y > hole.y) return [96, 98, 104] // the worn lip
    const h = (x * 73 + y * 151 + st.n * 17) % 97
    if (y - topAt(x) < 2 && h % 3) return [76, 104, 58] // moss on its crown
    if (y > 108 && h % 4 === 0) return [70, 96, 52] // and at its foot
    if (h === 3 || h === 41) return [138, 150, 120] // lichen
    return banded([[0, '#7a7a82'], [0.5, '#5e5e66'], [1, '#46464e']], (x - left) / (right - left) * 0.7 + (y / H) * 0.3, x, y, { spread: 0.16 })
  })
}

/**
 * One arm of a square's groove, from the middle out to side d (or, on a rune square, just its end at
 * the edge), drawn to a fraction f of its length: from the edge in, or from the middle out.
 */
function arm(g, tx, ty, d, color, { f = 1, inward = false, stub = false } = {}) {
  const long = d === 0 || d === 3 ? 9 : 8 // (the middle is a pixel off-centre: up and left arms are a pixel longer)
  const full = stub ? 3 : long
  const n = Math.round(full * f)
  if (n <= 0) return
  // where the arm's ends are: at the edge, and towards the middle
  const edge = { 0: [tx + 6, ty], 1: [tx + 13, ty + 6], 2: [tx + 6, ty + 13], 3: [tx, ty + 6] }[d]
  const inStep = [DX[back(d)], DY[back(d)]]
  // the run of pixels along the arm: from the edge inward n of them, or from (edge + full - 1) back to the edge
  const start = inward ? 0 : full - n
  for (let i = start; i < start + n; i += 1) {
    const x = edge[0] + inStep[0] * i
    const y = edge[1] + inStep[1] * i
    if (d % 2) px(g, x, y, color, 1, 3)
    else px(g, x, y, color, 3, 1)
  }
}

// ---- the game ----

export const THE_RUBBING = {
  id: 'rubbing',
  title: 'The Rubbing',
  size: [W, H],
  controls: 'dirs',
  help: '↑ ↓ ← → to pick a square, Space (or tap it) to turn it · lead the rain through every rune before it runs off the stone · water never runs uphill',
  fieldNote: 'Rain is very slightly acidic: over the centuries, it softens the edges of even granite.',
  sounds: ['night', 'strike', 'knock', 'splash'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const woods = backdrop()
    sound.loop('night', { volume: 0.16 })
    let s

    function reset() {
      s = {
        score: 0,
        cleared: 0,
        rubbed: [], // the runes you've filled, for the keepsake
        over: false,
        message: '',
        said: '',
        saidT: 0,
        repeat: null,
        lastPointer: null,
        // the haunting: on some visits, on one of the first stones, something looks back through the hole
        watcher: rng() < 0.5 ? { stone: Math.floor(rng() * 3), at: 3 + rng() * 8, done: false } : null,
        watching: 0,
      }
      newStone(0)
    }

    function newStone(n) {
      const st = stoneFor(day, n)
      st.shape = shapeOf(st)
      st.canvas = stoneCanvas(st, st.shape)
      Object.assign(s, {
        stone: st,
        time: 0,
        gather: 0,
        water: null,
        hurried: false,
        filled: 0,
        result: null,
        resultT: 0,
        spill: null,
        cursor: { x: st.cup, y: 0 },
        drops: Array.from({ length: Math.min(50, 16 + 4 * n) }, () => ({ x: rng() * (W + 30), y: rng() * H, v: 110 + rng() * 50 })),
      })
    }

    function say(text) {
      s.said = text
      s.saidT = 1.8
    }

    const tileAt = (x, y) => s.stone.tiles[y]?.[x]
    const centre = (x, y) => ({ x: s.stone.gx + x * TILE + 7, y: s.stone.gy + y * TILE + 7 })

    /** The square (or the cup) under a point on the screen. */
    function squareAt(p) {
      const st = s.stone
      const cupX = st.gx + st.cup * TILE + 7
      if (Math.abs(p.x - cupX) <= 7 && p.y >= st.gy - 12 && p.y < st.gy) return { x: st.cup, y: -1 }
      const x = Math.floor((p.x - st.gx) / TILE)
      const y = Math.floor((p.y - st.gy) / TILE)
      return x >= 0 && y >= 0 && x < st.cols && y < st.rows ? { x, y } : null
    }

    function move(d) {
      const c = s.cursor
      const st = s.stone
      if (c.y === -1) {
        if (d === 2) c.y = 0
        return
      }
      if (d === 0 && c.y === 0) {
        if (c.x === st.cup) c.y = -1
        return
      }
      c.x = clamp(c.x + DX[d], 0, st.cols - 1)
      c.y = clamp(c.y + DY[d], 0, st.rows - 1)
    }

    function act() {
      const c = s.cursor
      if (c.y === -1) {
        if (!s.water && !s.result) {
          // tip the cup: the water comes now, and you get something for the time you didn't need
          s.score += Math.ceil(s.stone.gather - s.gather) * 3
          sound.play('splash', { volume: 0.08, rate: 1.5 })
          say('You tipped the cup.')
          pourIn()
        } else if (s.water && !s.hurried) {
          s.hurried = true
          say('The rain comes harder.')
        }
        return
      }
      const tile = tileAt(c.x, c.y)
      if (tile.kind === 'moss') return say('Moss: no groove here to turn.')
      if (tile.rune >= 0) {
        sound.play('knock', { volume: 0.12, rate: 1.4 })
        return say('The runes are cut too deep to turn.')
      }
      if (tile.wet || (s.water && s.water.x === c.x && s.water.y === c.y)) {
        sound.play('knock', { volume: 0.1, rate: 1.6 })
        return say('The water’s run through it.')
      }
      tile.rot = (tile.rot + 1) % 4
      sound.play('strike', { volume: 0.07, rate: 1.5 + rng() * 0.3 })
    }

    function pourIn() {
      s.gather = s.stone.gather
      const c = centre(s.stone.cup, 0)
      enter(s.stone.cup, 0, 0, { x: c.x, y: c.y - 7 })
    }

    /** The water comes into square (x, y) on side `from`, over the edge at `edge`: on it goes, or it spills. */
    function enter(x, y, from, edge) {
      const st = s.stone
      const tile = tileAt(x, y)
      const out = tile ? runsOut(tile, from) : -1
      if (out < 0) return spill(edge)
      s.water = { x, y, from, out, t: 0 }
    }

    function spill(edge) {
      const st = s.stone
      s.water = null
      s.spill = { ...edge, t: 0 }
      sound.play('splash', { volume: 0.12, rate: 1.2 })
      if (s.filled >= st.runes) {
        s.result = 'clear'
        s.cleared += 1
        s.score += 25 + 10 * st.n
        ;[0, 2, 4, 7].forEach((k, i) => sound.chime(note(k + 3), { volume: 0.045, delay: i * 0.12, duration: 0.9 }))
      } else s.result = 'lost'
      s.resultT = 0
    }

    function flow(dt) {
      const st = s.stone
      const w = s.water
      const speed = (s.filled >= st.runes ? 5 : 1) * (s.hurried ? 2.2 : 1)
      w.t += (dt * speed) / st.flow
      const tile = tileAt(w.x, w.y)
      if (tile.rune >= 0 && !tile.full && w.t >= 0.5) {
        tile.full = true
        s.filled += 1
        s.score += 15
        s.rubbed.push(tile.rune)
        sound.chime(note(s.filled + 2), { volume: 0.05, duration: 0.8 })
      }
      if (w.t < 1) return
      tile.wet = { from: w.from, out: w.out }
      s.score += s.hurried ? 4 : 2
      const c = centre(w.x, w.y)
      enter(w.x + DX[w.out], w.y + DY[w.out], back(w.out), { x: c.x + DX[w.out] * 7, y: c.y + DY[w.out] * 7 })
    }

    function end() {
      s.over = true
      const n = s.cleared
      s.message = `The rain ran off the stone with a rune still dry. ${n} stone${n === 1 ? '' : 's'} filled.`
      finish({ score: Math.min(CAP, s.score), keepsake: { runes: s.rubbed.slice(-8), stones: n }, message: s.message })
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        const st = s.stone
        s.time += dt
        s.saidT = Math.max(0, s.saidT - dt)
        for (const d of s.drops) {
          d.y += d.v * dt
          d.x -= d.v * 0.18 * dt
          if (d.y > H) {
            d.y -= H + 4
            d.x = rng() * (W + 30)
          }
        }
        // the haunting
        const hole = st.shape.hole
        const w = s.watcher
        if (w && !w.done && st.n === w.stone && s.time >= w.at) {
          w.done = true
          s.watching = 2.6
        }
        const p = input.pointer
        if (s.watching > 0 && p?.active && Math.hypot(p.x - hole.x, p.y - hole.y) < 10) s.watching = 0 // when you look, it's gone
        s.watching = Math.max(0, s.watching - dt)
        if (s.spill) s.spill.t += dt

        if (s.result) {
          s.resultT += dt
          if (s.resultT > 1.8) {
            if (s.result === 'clear') newStone(st.n + 1)
            else end()
          }
          return
        }

        // picking a square: the arrows (held, they repeat), or the pointer
        KEYS.forEach((k, d) => {
          if (input.taps.has(k)) {
            move(d)
            s.repeat = { d, t: 0.32 }
          }
        })
        if (s.repeat) {
          if (!input[KEYS[s.repeat.d]]) s.repeat = null
          else if ((s.repeat.t -= dt) <= 0) {
            move(s.repeat.d)
            s.repeat.t = 0.11
          }
        }
        const tap = input.pressed && p && !input.taps.has('button')
        const moved = p && s.lastPointer && (p.x !== s.lastPointer.x || p.y !== s.lastPointer.y)
        if (p && (tap || moved)) {
          const at = squareAt(p)
          if (at) s.cursor = at
          if (tap && at) act()
        }
        s.lastPointer = p ? { x: p.x, y: p.y } : null
        if (input.taps.has('button')) act()

        if (!s.water && !s.result) {
          s.gather += dt
          if (s.gather >= st.gather) pourIn()
        } else if (s.water) flow(dt)
      },

      draw(g, time) {
        const st = s.stone
        const { hole } = st.shape
        g.drawImage(woods, 0, 0)
        g.drawImage(st.canvas, 0, 0)
        if (s.watching > 0) {
          // something on the far side, looking back
          const a = Math.min(1, s.watching * 2, (2.6 - s.watching) * 3)
          px(g, hole.x - 2, hole.y - 1, `rgba(214,220,230,${(0.22 * a).toFixed(2)})`, 5, 3)
          if (s.watching > 0.5 || Math.floor(time * 12) % 2) {
            px(g, hole.x - 1, hole.y, `rgba(236,240,246,${a.toFixed(2)})`)
            px(g, hole.x + 1, hole.y, `rgba(236,240,246,${a.toFixed(2)})`)
          }
        }
        // the cup, filling, and its spout down to the first square
        const cup = centre(st.cup, 0)
        const level = s.water || s.result ? 1 : s.gather / st.gather
        px(g, cup.x - 5, st.gy - 9, '#2a2a30', 11, 5)
        px(g, cup.x - 4, st.gy - 10, '#3a3a42', 9, 1)
        px(g, cup.x - 4, st.gy - 5 - Math.round(level * 3), '#8eb0d4', 9, Math.max(1, Math.round(level * 3)))
        px(g, cup.x - 1, st.gy - 4, s.water || s.result ? '#8eb0d4' : '#2a2a30', 3, 4)
        // the squares
        for (let y = 0; y < st.rows; y += 1) {
          for (let x = 0; x < st.cols; x += 1) {
            const tile = st.tiles[y][x]
            const tx = st.gx + x * TILE
            const ty = st.gy + y * TILE
            px(g, tx + TILE - 1, ty, 'rgba(30,30,36,0.55)', 1, TILE) // the worn seams between squares
            px(g, tx, ty + TILE - 1, 'rgba(30,30,36,0.55)', TILE, 1)
            if (tile.kind === 'moss') {
              px(g, tx + 1, ty + 1, '#3e5a2e', 12, 12)
              for (let k = 0; k < 6; k += 1) px(g, tx + 2 + ((k * 5) % 10), ty + 2 + ((k * 7) % 10), '#5a7a3e', 2, 1)
              continue
            }
            const wet = !!tile.wet
            const water = s.water && s.water.x === x && s.water.y === y ? s.water : null
            if (tile.rune >= 0) px(g, tx + 2, ty + 2, '#76767e', 10, 10)
            const stub = tile.rune >= 0
            // the groove, from the square's middle out to each side it opens on (on a rune square, just the ends)
            for (const d of openings(tile)) arm(g, tx, ty, d, wet ? '#8eb0d4' : '#24242a', { stub })
            if (water) {
              // the water partway through: in from one side to the middle, then out to the other
              arm(g, tx, ty, water.from, '#a6c6e6', { f: Math.min(1, water.t * 2), inward: true, stub })
              if (water.t > 0.5) arm(g, tx, ty, water.out, '#a6c6e6', { f: (water.t - 0.5) * 2, stub })
            }
            if (tile.rune >= 0) {
              const lit = tile.full
              if (lit) glow(g, tx + 7, ty + 7, 9, [200, 226, 255], 0.7 + Math.sin(time * 3 + x + y) * 0.15)
              glyphOf(tile.rune).forEach((row, ry) => [...row].forEach((b, rx) => b === '#' && px(g, tx + 5 + rx, ty + 4 + ry, lit ? '#eef6ff' : '#1c1c22')))
            }
          }
        }
        // where it spilled: a dark wet streak down the stone, and a splash
        if (s.spill) {
          const sp = s.spill
          const len = Math.min(116 - sp.y, sp.t * 70)
          px(g, sp.x - 1, sp.y, 'rgba(60,80,110,0.55)', 2, Math.max(0, len))
          for (let k = 0; k < 4; k += 1) {
            const a = sp.t * 18
            if (sp.t < 0.5) px(g, sp.x + Math.cos(k * 1.6) * a, sp.y - Math.abs(Math.sin(k * 1.6)) * a * 0.6, '#a6c6e6')
          }
        }
        // which square you're on
        if (!s.result) {
          const c = s.cursor
          const on = Math.floor(time * 3) % 3 ? '#f2ead6' : 'rgba(242,234,214,0.55)'
          if (c.y === -1) {
            px(g, cup.x - 7, st.gy - 12, on, 15, 1)
            px(g, cup.x - 7, st.gy - 2, on, 15, 1)
          } else {
            const tx = st.gx + c.x * TILE
            const ty = st.gy + c.y * TILE
            px(g, tx - 1, ty - 1, on, TILE + 1, 1)
            px(g, tx - 1, ty + TILE - 1, on, TILE + 1, 1)
            px(g, tx - 1, ty - 1, on, 1, TILE + 1)
            px(g, tx + TILE - 1, ty - 1, on, 1, TILE + 1)
          }
        }
        // the rain
        for (const d of s.drops) px(g, d.x, d.y, 'rgba(150,170,200,0.45)', 1, 3)
        // how many runes are full
        for (let k = 0; k < st.runes; k += 1) px(g, 4 + k * 5, 4, k < s.filled ? '#dceaff' : '#2a2e36', 3, 3)
      },

      status: () => {
        const st = s.stone
        let message
        if (s.over) message = s.message
        else if (s.saidT > 0) message = s.said
        else if (s.result === 'clear') message = 'Every rune is full.'
        else if (s.result === 'lost') message = 'The rain ran off the stone with a rune still dry.'
        else if (!s.water) message = `Stone ${st.n + 1} · the rain is gathering in the cup. Turn the squares so it runs through every rune.`
        else message = `Stone ${st.n + 1} · ${s.filled} of ${st.runes} rune${st.runes === 1 ? '' : 's'} full${s.hurried ? ' · the rain comes harder' : ''}`
        return { score: Math.min(CAP, s.score), over: s.over, message }
      },
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: a rubbing of the runes you filled, pale where the stone is cut, charcoal round them. */
  drawKeepsake(g, { runes = [] }, w, h) {
    g.fillStyle = '#ece4ce'
    g.fillRect(2, 2, w - 4, h - 4)
    for (let y = 4; y < h - 4; y += 1) {
      for (let x = 4; x < w - 4; x += 1) {
        g.fillStyle = `rgba(34,34,38,${(0.5 + (((x * 7 + y * 13) % 5) - 2) * 0.06).toFixed(2)})`
        g.fillRect(x, y, 1, 1)
      }
    }
    runes.slice(0, 8).forEach((k, i) => {
      const ox = 6 + (i % 4) * 16
      const oy = 6 + Math.floor(i / 4) * 20
      g.fillStyle = '#ece4ce'
      glyphOf(k).forEach((row, ry) => [...row].forEach((b, rx) => b === '#' && g.fillRect(ox + rx * 2, oy + ry * 2, 2, 2)))
    })
  },
}
