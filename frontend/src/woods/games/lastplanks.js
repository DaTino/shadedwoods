/**
 * The Last Planks (Tamarack Fen). The boardwalk gives out, and the rest of the way is hummocks of
 * sphagnum in black water. Each sinks slowly while you stand on it and rises again once you've
 * stepped off. Hop hummock to hummock to the far tamarack, picking cranberries on the way. Some are
 * firm, some soft, and some only look like hummocks. Make it across and the fen goes on.
 *
 * Some of the moss floats. From the second crossing, a few clumps drift slowly along their row and
 * back, carrying you with them. From the fourth, whole rows of loose moss drift one way, coming round
 * again from the other side; ride one too long and it carries you off into the dark. More of them,
 * and quicker, the further you go.
 *
 * Every cranberry can be reached (and you can go on from it); pick every one on a crossing for a
 * bonus. Go in the water and you climb back onto the boardwalk, wet, and try that crossing again;
 * the third time, the round is over.
 *
 * Together: each crossing's fen comes from the day, so everyone crosses the same one.
 * The haunting: wet footprints appear on the hummocks just ahead of you, then fade.
 */
import { banded, clamp, glow, note, paint, px, seeded, shadeFigure } from './kit.js'

const W = 160
const H = 120
export const COLS = 7
export const ROWS = 8 // row 0 the far bank, row ROWS-1 the boardwalk's end
const CW = 20
const CH = 12
const X0 = 10
const Y0 = 14
const SINK = { tussock: 6.5, firm: 3.2, soft: 1.5, fake: 0.08 }
const REACH = 8 // how near a floating clump's middle you have to land
export const FALLS = 3
const LANE = { from: -20, span: W + 40 } // loose moss drifts round this stretch, partly out of sight

export const colX = (c) => X0 + c * CW + CW / 2
const rowY = (r) => Y0 + r * CH + CH / 2
const nearestCol = (x) => clamp(Math.round((x - X0 - CW / 2) / CW), 0, COLS - 1)

/** Which rows float on crossing n (0 the first), and how: none at first, then to and fro, then lanes. */
export function floatsFor(n) {
  const lanes = n >= 3 ? Math.min(2, 1 + Math.floor((n - 3) / 2)) : 0
  const sways = n >= 1 ? (n === 2 ? 2 : 1) : 0
  return {
    sways,
    lanes,
    period: Math.max(5, 8 - 0.6 * n), // seconds for a swaying clump to go and come back
    speed: Math.min(16, 9 + 1.2 * Math.max(0, n - 3)), // a lane's drift, px a second
  }
}

/** Where a floating clump is at time t. */
export function clumpX(h, t) {
  if (h.sway) return colX(h.base) + h.amp * CW * Math.sin((t / h.period) * Math.PI * 2 + h.phase)
  const u = (((h.x0 - LANE.from + h.dir * h.speed * t) % LANE.span) + LANE.span) % LANE.span
  return LANE.from + u
}

/**
 * Which places on the fen can be reached from the boardwalk, as "row,col" keys, given the floating
 * rows: a swaying clump reaches the columns it passes over, either way; a lane carries you
 * downstream only. `from` starts somewhere else instead.
 */
export function reachable(fen, from = null) {
  const key = (r, c) => `${r},${c}`
  const at = (r, c) => {
    if (r <= 0 || r >= ROWS - 1) return true
    const row = fen.rows[r]
    if (row.mode === 'still') return !!row.cells[c] && row.cells[c].kind !== 'fake'
    if (row.mode === 'lane') return true
    return row.clumps.some((h) => Math.abs(h.base - c) <= h.amp + 1e-9)
  }
  const seen = new Set()
  const queue = from ? [from] : Array.from({ length: COLS }, (_, c) => [ROWS - 1, c])
  for (const [r, c] of queue) seen.add(key(r, c))
  const visit = (r, c) => {
    if (r < 0 || r > ROWS - 1 || c < 0 || c >= COLS || seen.has(key(r, c)) || !at(r, c)) return
    seen.add(key(r, c))
    queue.push([r, c])
  }
  while (queue.length) {
    const [r, c] = queue.shift()
    if (r === 0) continue // across: no going back from the bank
    visit(r - 1, c)
    visit(r + 1, c)
    const row = fen.rows[r]
    if (r === ROWS - 1 || row.mode === 'still') {
      visit(r, c - 1)
      visit(r, c + 1)
    } else if (row.mode === 'lane') visit(r, c + row.dir)
    else for (const h of row.clumps) if (Math.abs(h.base - c) <= h.amp + 1e-9) for (let k = Math.ceil(h.base - h.amp - 1e-9); k <= h.base + h.amp + 1e-9; k += 1) visit(r, k)
  }
  return seen
}

/** A crossing's fen: a way across, always, others to tempt you, and cranberries you can all reach. */
export function makeFen(day, n) {
  for (let attempt = 0; ; attempt += 1) {
    const fen = tryFen(seeded(day, 'lastplanks', n, attempt), n)
    const reach = reachable(fen)
    if (![...reach].some((k) => k.startsWith('0,'))) continue
    // cranberries only where you can get to them, and go on across from
    const across = (r, c) => [...reachable(fen, [r, c])].some((k) => k.startsWith('0,'))
    const r = seeded(day, 'lastplanks-berries', n, attempt)
    for (let row = 1; row < ROWS - 1; row += 1) {
      const line = fen.rows[row]
      if (line.mode === 'still') {
        line.cells.forEach((h, c) => {
          if (h && h.kind !== 'fake' && reach.has(`${row},${c}`) && across(row, c) && r() < 0.22) h.berry = true
        })
      } else {
        const cols = Array.from({ length: COLS }, (_, c) => c).filter((c) => reach.has(`${row},${c}`) && across(row, c))
        for (const h of line.clumps) if (cols.some((c) => line.mode === 'lane' || Math.abs(h.base - c) <= h.amp + 1e-9) && r() < 0.25) h.berry = true
      }
    }
    return fen
  }
}

function tryFen(r, n) {
  const floats = floatsFor(n)
  const softness = Math.min(0.6, 0.15 + n * 0.08)
  const fakes = Math.min(0.3, 0.05 + n * 0.05)
  // which rows float: never two side by side
  const floating = new Map()
  const free = [1, 2, 3, 4, 5, 6]
  for (const mode of [...Array(floats.lanes).fill('lane'), ...Array(floats.sways).fill('sway')]) {
    const open = free.filter((row) => !floating.has(row) && !floating.has(row - 1) && !floating.has(row + 1))
    if (!open.length) break
    floating.set(open[Math.floor(r() * open.length)], mode)
  }
  const rows = Array.from({ length: ROWS }, (_, row) => {
    const mode = row > 0 && row < ROWS - 1 ? floating.get(row) || 'still' : 'bank'
    return { mode, cells: Array(COLS).fill(null), clumps: [] }
  })
  // a way across: wandering through the still rows, straight over the floating ones
  let c = Math.floor(COLS / 2)
  const path = []
  for (let row = ROWS - 2; row >= 1; row -= 1) {
    const line = rows[row]
    path.push([c, row])
    if (line.mode !== 'still') continue
    // where the way meets floating moss, a grassy tussock that holds you while you wait for it
    const floats = (other) => other?.mode === 'sway' || other?.mode === 'lane'
    const kind = () => (r() >= softness ? 'firm' : 'soft')
    line.cells[c] = { kind: floats(rows[row + 1]) ? 'tussock' : kind() }
    // and it wanders a little, one way, before going on up
    const step = c === 0 ? 1 : c === COLS - 1 ? -1 : r() < 0.5 ? -1 : 1
    for (let k = 0; k < 2 && r() < 0.45 && c + step >= 0 && c + step < COLS; k += 1) {
      c += step
      line.cells[c] = { kind: kind() }
      path.push([c, row])
    }
    if (floats(rows[row - 1])) line.cells[c].kind = 'tussock'
  }
  // others to tempt you, in the still rows
  for (let row = 1; row < ROWS - 1; row += 1) {
    const line = rows[row]
    if (line.mode !== 'still') continue
    for (let col = 0; col < COLS; col += 1) {
      if (line.cells[col] || r() > 0.38) continue
      line.cells[col] = { kind: r() < fakes / 0.38 ? 'fake' : r() < softness ? 'soft' : 'firm' }
    }
  }
  // the floating rows
  const wayAt = (row) => path.find(([, pr]) => pr === row)[0]
  for (let row = 1; row < ROWS - 1; row += 1) {
    const line = rows[row]
    if (line.mode === 'sway') {
      // one clump swings over the way across; sometimes another, further along
      const amp = 0.8 + r() * 0.7
      const base = clamp(wayAt(row), amp, COLS - 1 - amp)
      const period = floats.period * (0.85 + r() * 0.3)
      line.clumps.push({ sway: true, base, amp, period, phase: r() * Math.PI * 2, kind: 'firm' })
      const other = base + (base < COLS / 2 ? 3.2 : -3.2)
      if (r() < 0.6 && other >= amp && other <= COLS - 1 - amp) line.clumps.push({ sway: true, base: other, amp, period, phase: r() * Math.PI * 2, kind: r() < softness ? 'soft' : 'firm' })
    } else if (line.mode === 'lane') {
      line.dir = r() < 0.5 ? -1 : 1
      line.speed = floats.speed * (0.85 + r() * 0.3)
      // loose moss, close enough that one comes by every couple of seconds
      const count = 7
      const gap = LANE.span / count
      const offset = r() * gap
      for (let k = 0; k < count; k += 1) line.clumps.push({ lane: true, x0: LANE.from + offset + k * gap, dir: line.dir, speed: line.speed, kind: r() < softness * 0.6 ? 'soft' : 'firm' })
    }
  }
  return { rows, path }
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
  help: '↑ ↓ ← → hop to the next hummock · they sink while you stand on them · some only look like hummocks · floating moss carries you · grassy tussocks hold you longer',
  fieldNote: 'Sphagnum moss can hold many times its own weight in water.',
  sounds: ['splash', 'leaf', 'lapping'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('lapping', { volume: 0.2 })

    function newFen(n) {
      const fen = makeFen(day, n)
      let berries = 0
      for (const row of fen.rows) {
        for (const h of [...row.cells, ...row.clumps]) {
          if (!h) continue
          h.sink = 0
          if (h.berry) berries += 1
        }
      }
      fen.berries = berries
      return fen
    }

    function reset() {
      s = {
        n: 0,
        fen: newFen(0),
        ft: 0, // how long this fen has been drifting
        row: ROWS - 1,
        x: colX(Math.floor(COLS / 2)),
        on: null,
        hop: 0,
        from: null,
        t: 0,
        crossT: 0,
        crossings: 0,
        berries: 0,
        picked: 0, // on this crossing
        score: 0,
        steps: [],
        fastest: null,
        falls: 0,
        wet: 0, // climbing back out
        wetSaid: 0,
        allSaid: 0,
        over: false,
        splash: null,
        prints: null,
        printsAt: rng() < 0.6 ? 5 + rng() * 20 : Infinity,
        message: '',
      }
    }
    reset()

    const hummocks = () => s.fen.rows.flatMap((row) => [...row.cells.filter(Boolean), ...row.clumps])

    function fallIn(why) {
      s.falls += 1
      s.splash = { x: s.x, y: rowY(s.row), t: 0.9 }
      sound.play('splash', { volume: 0.6 })
      s.on = null
      s.message = why
      if (s.falls >= FALLS) {
        s.over = true
        finish({ score: s.score, keepsake: s.fastest ?? { steps: s.steps, time: null }, message: `${why} ${s.crossings} crossing${s.crossings === 1 ? '' : 's'}, ${s.berries} cranberries.` })
        return
      }
      s.wet = 1.2
    }

    function climbOut() {
      s.row = ROWS - 1
      s.x = colX(Math.floor(COLS / 2))
      s.on = null
      s.from = null
      s.wetSaid = 2.5
    }

    function arrive() {
      s.crossings += 1
      const time = s.crossT
      s.score += 100 + Math.max(0, Math.round((30 - time) * 3))
      if (s.fen.berries && s.picked === s.fen.berries) {
        s.score += 50
        s.allSaid = 2.5
      }
      if (!s.fastest || time < s.fastest.time) s.fastest = { steps: s.steps.slice(), time: Math.round(time * 10) / 10 }
      ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + s.crossings), { volume: 0.05, delay: i * 0.1 }))
      s.n += 1
      s.fen = newFen(s.n)
      s.ft = 0
      s.row = ROWS - 1
      s.x = colX(Math.floor(COLS / 2))
      s.on = null
      s.steps = []
      s.crossT = 0
      s.picked = 0
    }

    function hop(dc, dr) {
      const row = s.row + dr
      let x = s.x + dc * CW
      if (row > ROWS - 1) return
      const line = s.fen.rows[row]
      if (row === 0 || row === ROWS - 1 || line.mode === 'still') {
        // solid ground, or a still row: hop to the nearest column there
        if (dc && (x < colX(0) - 4 || x > colX(COLS - 1) + 4)) return
        x = colX(nearestCol(x))
      } else if (x < 2 || x > W - 2) return
      s.from = { x: s.x, y: rowY(s.row) }
      s.row = row
      s.x = x
      s.hop = 0.14
      s.on = null
      s.steps.push([nearestCol(x), row])
      if (row <= 0) return arrive()
      if (row >= ROWS - 1) return
      let next = null
      if (line.mode === 'still') next = line.cells[nearestCol(x)]
      else next = line.clumps.reduce((best, h) => (Math.abs(h.x - x) <= REACH && (!best || Math.abs(h.x - x) < Math.abs(best.x - x)) ? h : best), null)
      if (!next) return fallIn('Only black water there.')
      s.on = next
      sound.play('leaf', { volume: 0.2, rate: 0.8 + rng() * 0.3 })
      if (next.berry) {
        next.berry = false
        s.berries += 1
        s.picked += 1
        s.score += 15
        sound.chime(note(3 + (s.berries % 5)), { volume: 0.04, duration: 0.3 })
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.ft += dt
        s.crossT += dt
        s.hop = Math.max(0, s.hop - dt)
        s.wetSaid = Math.max(0, s.wetSaid - dt)
        s.allSaid = Math.max(0, s.allSaid - dt)
        if (s.splash && (s.splash.t -= dt) <= 0) s.splash = null
        // the floating moss drifts
        for (const row of s.fen.rows) for (const h of row.clumps) h.x = clumpX(h, s.ft)
        for (const row of s.fen.rows) row.cells.forEach((h, c) => h && (h.x = colX(c)))
        // the hummocks: the one you're on sinks; the rest rise back
        // (floating moss bears you a little longer than a rooted hummock)
        for (const h of hummocks()) h.sink = h === s.on ? h.sink + dt / (SINK[h.kind] * (h.sway || h.lane ? 1.6 : 1)) : Math.max(0, h.sink - dt * 0.5)
        if (s.wet > 0) {
          if ((s.wet -= dt) <= 0) climbOut()
          return
        }
        // riding floating moss
        if (s.on) {
          s.x = s.on.x
          if (s.x < 3 || s.x > W - 3) return fallIn('The moss carried you off into the dark.')
          if (s.on.sink >= 1) return fallIn(s.on.kind === 'fake' ? 'It only looked like a hummock.' : 'The hummock went under.')
        }
        let move = null
        for (const [d, dc, dr] of [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]) if (input.taps.has(d)) move = [dc, dr]
        if (!move && input.pressed && input.pointer && !input.taps.has('button')) {
          // a tap beside you: hop that way
          const dx = input.pointer.x - s.x
          const dy = input.pointer.y - rowY(s.row)
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) move = Math.abs(dx) / CW > Math.abs(dy) / CH ? [Math.sign(dx), 0] : [0, Math.sign(dy)]
        }
        if (move && s.hop <= 0) hop(...move)
        if (s.over) return
        // the haunting: wet footprints just ahead, on the way across
        if (!s.prints && s.t > s.printsAt) {
          const ahead = s.fen.path.filter(([, r]) => r < s.row && s.fen.rows[r].mode === 'still').slice(0, 3)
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
        const drawHummock = (h, x, y) => {
          const sink = clamp(h.sink, 0, 1)
          const top = Math.round(sink * 3)
          const tone = h.kind === 'fake' ? ['#4a6a34', '#3a5428'] : h.kind === 'soft' ? ['#6a8a3a', '#4a6a2a'] : h.kind === 'tussock' ? ['#6a7a3c', '#4a5628'] : ['#7a9a44', '#5a7a30']
          px(g, x - 7, y - 3 + top, tone[0], 14, 6 - top)
          px(g, x - 6, y - 4 + top, tone[0], 12, 1)
          px(g, x - 7, y + 2, tone[1], 14, 1)
          // a tussock's tufts of grass
          if (h.kind === 'tussock') for (const [dx, tall] of [[-5, 3], [-2, 4], [1, 3], [4, 4]]) px(g, x + dx, y - 4 + top - tall, '#a0aa58', 1, tall)
          if (sink > 0.1) px(g, x - 7, y + 2 - Math.round(sink * 4), 'rgba(10,14,18,0.6)', 14, Math.round(sink * 4)) // the water coming up
          if (h.berry) px(g, x + 3, y - 3 + top, '#c8202a', 2, 2)
        }
        s.fen.rows.forEach((row, r) => {
          const y = rowY(r)
          if (row.mode === 'lane') {
            // the current running along the row, carrying the loose moss
            const shift = (((s.ft * row.speed * row.dir) % 16) + 16) % 16
            for (let x = -16 + shift; x < W; x += 16) px(g, x, y + ((Math.floor(x / 16) & 1) ? -5 : 4), 'rgba(110,130,140,0.22)', 5, 1)
          }
          row.cells.forEach((h, c) => h && drawHummock(h, colX(c), y))
          for (const h of row.clumps) {
            const x = Math.round(h.x)
            if (x < -8 || x > W + 8) continue
            // floating: a wake behind it in the black water
            const moving = h.lane ? h.dir : Math.sign(Math.cos((s.ft / h.period) * Math.PI * 2 + h.phase))
            for (let k = 1; k <= 3; k += 1) px(g, x - moving * (7 + k * 3), y + 3, `rgba(140,160,170,${(0.32 - k * 0.08).toFixed(2)})`, 2, 1)
            drawHummock(h, x, y)
          }
        })
        if (s.prints)
          for (const [c, r] of s.prints.cells) {
            const x = colX(c)
            const y = rowY(r)
            g.globalAlpha = Math.min(1, s.prints.t)
            px(g, x - 3, y - 1, '#1a2a30', 2, 3)
            px(g, x + 1, y - 2, '#1a2a30', 2, 3)
            g.globalAlpha = 1
          }
        if (s.splash) {
          const k = 1 - s.splash.t / 0.9
          for (let a = 0; a < 8; a += 1) px(g, s.splash.x + Math.cos(a) * k * 8, s.splash.y + Math.sin(a) * k * 3, `rgba(170,190,200,${(1 - k).toFixed(2)})`)
        }
        // you, mid-hop or standing (or not, while you climb back out)
        if (s.wet <= 0 || s.over) {
          const to = { x: s.x, y: rowY(s.row) }
          const from = s.from ?? to
          const u = 1 - s.hop / 0.14
          const x = from.x + (to.x - from.x) * u
          const y = from.y + (to.y - from.y) * u - Math.sin(u * Math.PI) * 4
          const sunk = s.over ? 6 : s.on ? Math.round(clamp(s.on.sink, 0, 1) * 3) : 0
          shadeFigure(g, Math.round(x), Math.round(y + 2 + sunk), { alpha: s.over ? 0.4 : 1 })
          if (s.on && s.on.sink > 0.6 && Math.floor(time * 8) % 2) px(g, x - 1, y - 10, '#c8e0f0')
        }
        glow(g, 80, 6, 10, [220, 200, 120], 0.15)
        // falls, as drips in the corner
        for (let k = 0; k < FALLS; k += 1) px(g, 4 + k * 5, 4, k < s.falls ? '#6a8aa0' : '#3a4a3a', 3, 3)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : s.wet > 0
            ? s.message
            : s.wetSaid
              ? 'You climb back onto the boardwalk, wet.'
              : s.allSaid
                ? 'Every cranberry on that crossing.'
                : `Crossing ${s.crossings + 1} · ${s.berries} cranberries${s.fen.berries ? ` · ${s.picked} of ${s.fen.berries} here` : ''}`,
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
