/**
 * The Last Planks (Tamarack Fen). The boardwalk gives out, and the rest of the way is hummocks of
 * sphagnum in black water. Each sinks slowly while you stand on it and rises again once you've
 * stepped off. Hop hummock to hummock to the far tamarack, picking cranberries on the way. Some are
 * firm, some soft, and some only look like hummocks. Make it across and the fen goes on; go in, and
 * the round is over.
 *
 * Together: each crossing's hummocks come from the day, so everyone crosses the same fen.
 * The haunting: wet footprints appear on the hummocks just ahead of you, then fade.
 */
import { banded, clamp, glow, note, paint, px, seeded, shadeFigure } from './kit.js'

const W = 160
const H = 120
const COLS = 7
const ROWS = 8 // row 0 the far bank, row ROWS-1 the boardwalk's end
const CW = 20
const CH = 12
const X0 = 10
const Y0 = 14
const SINK = { firm: 3.2, soft: 1.5, fake: 0.08 }

const cellXY = (c, r) => ({ x: X0 + c * CW + CW / 2, y: Y0 + r * CH + CH / 2 })

/** A crossing's hummocks: a way across, always, and others to tempt you. */
export function makeFen(day, n) {
  const r = seeded(day, 'lastplanks', n)
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null))
  const softness = Math.min(0.6, 0.15 + n * 0.08)
  const fakes = Math.min(0.3, 0.05 + n * 0.05)
  // a way across: a wandering walk from the boardwalk to the bank
  let c = Math.floor(COLS / 2)
  const path = [[c, ROWS - 2]]
  for (let row = ROWS - 2; row >= 1; ) {
    const u = r()
    if (u < 0.3 && c > 0 && !grid[row][c - 1]) c -= 1
    else if (u < 0.6 && c < COLS - 1 && !grid[row][c + 1]) c += 1
    else row -= 1
    if (row >= 1) {
      grid[row][c] = { kind: r() < softness ? 'soft' : 'firm' }
      path.push([c, row])
    }
  }
  grid[ROWS - 2][path[0][0]] = { kind: 'firm' }
  for (let row = 1; row < ROWS - 1; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      if (grid[row][col] || r() > 0.38) continue
      grid[row][col] = { kind: r() < fakes / 0.38 ? 'fake' : r() < softness ? 'soft' : 'firm' }
    }
  }
  for (const row of grid) for (const h of row) if (h && h.kind !== 'fake' && r() < 0.22) h.berry = true
  return { grid, path: path.filter(([, row]) => row >= 1 && row < ROWS - 1) }
}

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y < Y0 + CH) return banded([[0, '#1a2016'], [1, '#26301e']], (y - 2) / 22, x, y) // the far bank
    if (y >= Y0 + (ROWS - 1) * CH) return (x + y * 3) % 9 === 0 ? [40, 30, 22] : banded([[0, '#4a3a2a'], [1, '#2e2418']], (x % 20) / 20, x, y) // the boardwalk's end
    return banded([[0, '#080a0c'], [1, '#0e1216']], ((x * 7 + y * 3) % 17) / 17, x, y, { spread: 0.05 })
  })
}

export const LAST_PLANKS = {
  id: 'lastplanks',
  title: 'The Last Planks',
  size: [W, H],
  controls: 'dirs',
  help: '↑ ↓ ← → hop to the next hummock · they sink while you stand on them · some only look like hummocks',
  fieldNote: 'Sphagnum moss can hold many times its own weight in water.',
  sounds: ['splash', 'leaf', 'lapping'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('lapping', { volume: 0.2 })

    function newFen(n) {
      const fen = makeFen(day, n)
      for (const row of fen.grid) for (const h of row) if (h) Object.assign(h, { sink: 0 })
      return fen
    }

    function reset() {
      s = {
        n: 0,
        fen: newFen(0),
        at: [Math.floor(COLS / 2), ROWS - 1],
        hop: 0,
        from: null,
        t: 0,
        crossT: 0,
        crossings: 0,
        berries: 0,
        score: 0,
        steps: [],
        fastest: null,
        over: false,
        sinking: 0,
        prints: null,
        printsAt: rng() < 0.6 ? 5 + rng() * 20 : Infinity,
        message: '',
      }
    }
    reset()

    const here = () => (s.at[1] >= ROWS - 1 || s.at[1] <= 0 ? null : s.fen.grid[s.at[1]][s.at[0]])

    function fallIn(why) {
      s.over = true
      s.sinking = 0.01
      sound.play('splash', { volume: 0.6 })
      s.message = why
      finish({ score: s.score, keepsake: s.fastest ?? { steps: s.steps, time: null }, message: `${why} ${s.crossings} crossing${s.crossings === 1 ? '' : 's'}, ${s.berries} cranberries.` })
    }

    function arrive() {
      s.crossings += 1
      const time = s.crossT
      s.score += 100 + Math.max(0, Math.round((30 - time) * 3))
      if (!s.fastest || time < s.fastest.time) s.fastest = { steps: s.steps.slice(), time: Math.round(time * 10) / 10 }
      ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + s.crossings), { volume: 0.05, delay: i * 0.1 }))
      s.n += 1
      s.fen = newFen(s.n)
      s.at = [Math.floor(COLS / 2), ROWS - 1]
      s.steps = []
      s.crossT = 0
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.crossT += dt
        s.hop = Math.max(0, s.hop - dt)
        // the hummocks: the one you're on sinks; the rest rise back
        s.fen.grid.forEach((row, r) =>
          row.forEach((h, c) => {
            if (!h) return
            const on = s.at[0] === c && s.at[1] === r
            h.sink = on ? h.sink + dt / SINK[h.kind] : Math.max(0, h.sink - dt * 0.5)
          }),
        )
        const h = here()
        if (h && h.sink >= 1) return fallIn(h.kind === 'fake' ? 'It was only floating moss.' : 'The hummock went under.')
        let move = null
        for (const [d, dc, dr] of [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]) if (input.taps.has(d)) move = [dc, dr]
        if (!move && input.pressed && input.pointer) {
          // a tap beside you: hop that way
          const me = cellXY(...s.at)
          const dx = input.pointer.x - me.x
          const dy = input.pointer.y - me.y
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) move = Math.abs(dx) / CW > Math.abs(dy) / CH ? [Math.sign(dx), 0] : [0, Math.sign(dy)]
        }
        if (move && s.hop <= 0) {
          const c = s.at[0] + move[0]
          const r = s.at[1] + move[1]
          if (c < 0 || c >= COLS || r > ROWS - 1) return
          s.from = s.at
          s.at = [c, r]
          s.hop = 0.14
          s.steps.push([c, r])
          if (r <= 0) return arrive()
          if (r >= ROWS - 1) return
          const next = s.fen.grid[r][c]
          if (!next) return fallIn('Only black water there.')
          sound.play('leaf', { volume: 0.2, rate: 0.8 + rng() * 0.3 })
          if (next.berry) {
            next.berry = false
            s.berries += 1
            s.score += 15
            sound.chime(note(3 + (s.berries % 5)), { volume: 0.04, duration: 0.3 })
          }
        }
        // the haunting: wet footprints just ahead, on the way across
        if (!s.prints && s.t > s.printsAt) {
          const ahead = s.fen.path.filter(([, r]) => r < s.at[1]).slice(0, 3)
          if (ahead.length) s.prints = { cells: ahead, t: 2.2 }
          s.printsAt = Infinity
        }
        if (s.prints && (s.prints.t -= dt) <= 0) s.prints = null
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the far tamarack
        px(g, 78, 0, '#3a2e22', 2, 14)
        for (let k = 0; k < 6; k += 1) px(g, 74 - k + (k % 2), 2 + k * 2, '#b8a040', 10 + k * 2 - (k % 2) * 4, 1)
        s.fen.grid.forEach((row, r) =>
          row.forEach((h, c) => {
            if (!h) return
            const { x, y } = cellXY(c, r)
            const sink = clamp(h.sink, 0, 1)
            const top = Math.round(sink * 3)
            const tone = h.kind === 'fake' ? ['#4a6a34', '#3a5428'] : h.kind === 'soft' ? ['#6a8a3a', '#4a6a2a'] : ['#7a9a44', '#5a7a30']
            px(g, x - 7, y - 3 + top, tone[0], 14, 6 - top)
            px(g, x - 6, y - 4 + top, tone[0], 12, 1)
            px(g, x - 7, y + 2, tone[1], 14, 1)
            if (sink > 0.1) px(g, x - 7, y + 2 - Math.round(sink * 4), 'rgba(10,14,18,0.6)', 14, Math.round(sink * 4)) // the water coming up
            if (h.berry) px(g, x + 3, y - 3 + top, '#c8202a', 2, 2)
          }),
        )
        if (s.prints)
          for (const [c, r] of s.prints.cells) {
            const { x, y } = cellXY(c, r)
            g.globalAlpha = Math.min(1, s.prints.t)
            px(g, x - 3, y - 1, '#1a2a30', 2, 3)
            px(g, x + 1, y - 2, '#1a2a30', 2, 3)
            g.globalAlpha = 1
          }
        // you, mid-hop or standing
        const to = cellXY(...s.at)
        const from = s.from ? cellXY(...s.from) : to
        const u = 1 - s.hop / 0.14
        const x = from.x + (to.x - from.x) * u
        const y = from.y + (to.y - from.y) * u - Math.sin(u * Math.PI) * 4
        const h = here()
        const sunk = s.over ? 6 : h ? Math.round(clamp(h.sink, 0, 1) * 3) : 0
        shadeFigure(g, Math.round(x), Math.round(y + 2 + sunk), { alpha: s.over ? 0.4 : 1 })
        if (h && h.sink > 0.6 && Math.floor(time * 8) % 2) px(g, x - 1, y - 10, '#c8e0f0')
        glow(g, 80, 6, 10, [220, 200, 120], 0.15)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over ? s.message : `Crossing ${s.crossings + 1} · ${s.berries} cranberries`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('lapping')
      },
    }
  },

  /** The keepsake: your fastest crossing, as a line of steps over the water. */
  drawKeepsake(g, { steps = [], time = null }, w, h) {
    g.fillStyle = '#1a2026'
    g.fillRect(2, 2, w - 4, h - 4)
    g.fillStyle = '#c8d8e0'
    for (const [c, r] of steps) g.fillRect(4 + c * 6, 4 + r * 5, 3, 2)
    if (time != null) {
      g.fillStyle = '#e8e0c8'
      g.font = '8px Georgia, serif'
      g.fillText(`${time}s`, 48, h - 6)
    }
  },
}
