/**
 * The Moving Paths (The Blank Signpost). A walker with a lantern comes into the clearing through a
 * gap in the trees, and the ground ahead is bare. Lay path pieces in front of it (straights, bends,
 * and crossings, footbridges over the path beneath, from a short pile) to lead it on, round the
 * signpost, and out by the way out on the far side. Every piece it walks counts, so the long way round
 * pays; a crossing walked both ways, more. Once your path reaches the way out you can hurry the walker
 * along. Board by board the walker sets off sooner, and the ground changes its pace: mud and mist slow
 * it, a slope and the cold spots hurry it. Boulders and stumps stand in the way. Three walkers.
 *
 * The haunting: now and then, someone comes the other way along your path, with a cold blue lantern.
 * They pass through your walker, and are gone. And when your last walker stops, the blank signpost
 * shows a word for a moment: the name of somewhere that isn't on any map.
 */
import { banded, clamp, glow, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const COLS = 8
export const ROWS = 6
const CELL = 16
const X0 = 8
const Y0 = 16
export const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }
export const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' }
// the pieces, as which sides they join (a crossing joins all four: straight over, straight under)
export const PIECES = [['E', 'W'], ['N', 'S'], ['N', 'E'], ['E', 'S'], ['S', 'W'], ['W', 'N'], ['N', 'E', 'S', 'W']]
export const WALKERS = 3
export const GROUND = {
  mud: { pace: 0.5, from: 2, line: 'Mud: the walker slows, wading.' },
  downhill: { pace: 1.8, from: 3, line: 'A slope: it hurries down, whether you’re ready or not.' },
  mist: { pace: 0.6, from: 4, line: 'Mist: it slows, feeling its way.' },
  cold: { pace: 1.6, from: 5, line: 'A cold spot: it hurries across, and doesn’t look down.' },
}
const NOWHERE = ['Ashmere', 'Lantern Cross', 'Hollowend', 'Wending', 'Nether Fold', 'Stillwater End', 'Greyhithe', 'Lowmarch']

/** How long the walker waits before it sets off, on board n (1 the first). */
export const startDelay = (n) => Math.max(6, 11 - n)
/** How fast it walks (cells a second), setting off on board n. */
export const paceOf = (n) => Math.min(0.8, 0.42 + 0.03 * (n - 1))
const axis = (side) => (side === 'E' || side === 'W' ? 'EW' : 'NS')

/** An opening on the board's edge: the cell, and its side that faces out. */
function opening(side, pick) {
  if (side === 'W') return { c: 0, r: 1 + pick(ROWS - 2), side }
  if (side === 'E') return { c: COLS - 1, r: 1 + pick(ROWS - 2), side }
  if (side === 'N') return { c: 1 + pick(COLS - 2), r: 0, side }
  return { c: 1 + pick(COLS - 2), r: ROWS - 1, side }
}

/**
 * Board n of today (the same for everyone today): where the walker comes in and the way out, the
 * signpost, the boulders and stumps, and the ground that changes its pace. There's always a way
 * through. (Early boards: in from the west, out to the east.)
 */
export function boardFor(day, n) {
  const r = seeded(day, 'paths', n)
  const pick = (k) => Math.floor(r() * k)
  for (let tries = 0; ; tries += 1) {
    const inSide = n <= 3 ? 'W' : ['W', 'N', 'S'][pick(3)]
    const outSide = n <= 3 ? 'E' : ['E', 'N', 'S', 'W'].filter((sd) => sd !== inSide)[pick(3)]
    const entry = opening(inSide, pick)
    const exit = opening(outSide, pick)
    if (Math.abs(entry.c - exit.c) + Math.abs(entry.r - exit.r) < 5) continue
    const key = (c, rr) => `${c},${rr}`
    const near = (c, rr, o) => Math.abs(c - o.c) + Math.abs(rr - o.r) <= 1
    const free = (c, rr, taken) => !taken.has(key(c, rr)) && !near(c, rr, entry) && !near(c, rr, exit)
    const taken = new Set()
    let sign
    do sign = [1 + pick(COLS - 2), 1 + pick(ROWS - 2)]
    while (!free(sign[0], sign[1], taken))
    taken.add(key(...sign))
    const rocks = []
    for (let k = 0; k < (n >= 3 ? Math.min(7, n - 2) : 0); k += 1) {
      const c = pick(COLS)
      const rr = pick(ROWS)
      if (!free(c, rr, taken)) continue
      taken.add(key(c, rr))
      rocks.push([c, rr, k % 2 ? 'stump' : 'boulder'])
    }
    const ground = {}
    for (const [kind, g] of Object.entries(GROUND)) {
      const patches = n >= g.from ? Math.min(2, 1 + Math.floor((n - g.from) / 3)) : 0
      for (let p = 0; p < patches; p += 1) {
        let c = pick(COLS)
        let rr = pick(ROWS)
        for (let k = 0; k < 2 + pick(3); k += 1) {
          if (!taken.has(key(c, rr)) && !ground[key(c, rr)] && !(c === entry.c && rr === entry.r)) ground[key(c, rr)] = kind
          const [dc, dr] = DIRS[['N', 'E', 'S', 'W'][pick(4)]]
          c = clamp(c + dc, 0, COLS - 1)
          rr = clamp(rr + dr, 0, ROWS - 1)
        }
      }
    }
    // can the walker get from where it comes in to the way out, round what's in the way?
    const seen = new Set([key(entry.c, entry.r)])
    const queue = [[entry.c, entry.r]]
    while (queue.length) {
      const [c, rr] = queue.shift()
      for (const [dc, dr] of Object.values(DIRS)) {
        const nc = c + dc
        const nr = rr + dr
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || taken.has(key(nc, nr)) || seen.has(key(nc, nr))) continue
        seen.add(key(nc, nr))
        queue.push([nc, nr])
      }
    }
    if (!seen.has(key(exit.c, exit.r)) && tries < 200) continue
    return { n, entry, exit, sign, rocks, ground }
  }
}

function backdrop() {
  return paint(W, H, (x, y) => banded([[0, '#2a2216'], [1, '#1a140c']], ((x * 5 + y * 7) % 23) / 23, x, y, { spread: 0.1 }))
}

/** A point along a piece, walked in from one side and out another (u: 0 … 1), as a fraction of the cell. */
function along(from, out, u) {
  const [ix, iy] = DIRS[from]
  const [ox, oy] = DIRS[out]
  return u < 0.5 ? [0.5 + ix * (0.5 - u), 0.5 + iy * (0.5 - u)] : [0.5 + ox * (u - 0.5), 0.5 + oy * (u - 0.5)]
}

export const THE_MOVING_PATHS = {
  id: 'paths',
  title: 'The Moving Paths',
  size: [W, H],
  controls: 'dirs',
  help: 'Tap a square (or move with the arrows and press Space) to lay the next piece · lead the walker out by the way out · once it’s all laid, Space on the walker (or tap it) hurries it',
  fieldNote: 'Many old roads began as deer trails, which follow the easiest ground.',
  sounds: ['leaf', 'knock', 'night'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    const piece = () => {
      const sides = PIECES[rng() < 0.12 ? 6 : Math.floor(rng() * 6)]
      return sides.length === 4 ? { sides, over: rng() < 0.5 ? 'EW' : 'NS' } : { sides }
    }

    function reset() {
      s = { walkers: WALKERS, score: 0, cleared: 0, walkedAll: 0, over: false, word: null, said: '', saidT: 0, met: new Set(), trail: [] }
      startBoard(1)
    }

    function startBoard(n) {
      const b = boardFor(day, n)
      const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null))
      const e = b.entry
      grid[e.r][e.c] = { sides: [e.side, OPP[e.side]], walked: false }
      const [dc, dr] = DIRS[OPP[e.side]]
      Object.assign(s, {
        n,
        board: b,
        grid,
        pile: [piece(), piece(), piece()],
        cursor: [clamp(e.c + dc, 0, COLS - 1), clamp(e.r + dr, 0, ROWS - 1)],
        walker: { c: e.c, r: e.r, from: e.side, u: 0 },
        wait: startDelay(n),
        speed: paceOf(n),
        walked: 0,
        trail: [[e.c, e.r]],
        hurry: false,
        phase: 'play',
        phaseT: 0,
        t: 0,
        // the haunting: on some boards, someone comes the other way along your path
        traveller: rng() < 0.35 ? { at: 6 + rng() * 10, tries: 0, chain: null, u: 0, fade: 1 } : null,
      })
    }

    const at = (c, r) => (c >= 0 && c < COLS && r >= 0 && r < ROWS ? s.grid[r][c] : undefined)
    const rockAt = (c, r) => s.board.rocks.find(([rc, rr]) => rc === c && rr === r)
    const blocked = (c, r) => (c === s.board.sign[0] && r === s.board.sign[1]) || !!rockAt(c, r)
    const groundAt = (c, r) => s.board.ground[`${c},${r}`]
    const outOf = (p, from) => (p.sides.length === 4 ? OPP[from] : p.sides.find((d) => d !== from))

    function say(text, t = 2) {
      s.said = text
      s.saidT = t
    }

    function lay(c, r) {
      if (blocked(c, r) || c < 0 || r < 0 || c >= COLS || r >= ROWS) return
      const here = s.grid[r][c]
      const e = s.board.entry
      if (here?.walked || (s.walker.c === c && s.walker.r === r) || (c === e.c && r === e.r)) return
      s.grid[r][c] = { ...s.pile.shift(), walked: false }
      s.pile.push(piece())
      sound.play('leaf', { volume: 0.2, rate: here ? 0.8 : 1.2 })
    }

    /**
     * The path ahead of the walker, as far as it's laid: [{c, r, from, out}], and whether it reaches
     * the way out. (A crossing can be walked once each way.)
     */
    function ahead() {
      const w = s.walker
      const cells = []
      const used = new Set()
      let c = w.c
      let r = w.r
      let from = w.from
      for (let k = 0; k < COLS * ROWS * 2; k += 1) {
        const p = at(c, r)
        if (!p || !p.sides.includes(from)) return { cells, out: false }
        const out = outOf(p, from)
        const way = `${c},${r},${axis(from)}`
        if (k > 0 && (used.has(way) || (p.walked && (p.sides.length !== 4 || p.walkedAxes?.has(axis(from)))))) return { cells, out: false }
        used.add(way)
        cells.push({ c, r, from, out })
        const ex = s.board.exit
        if (c === ex.c && r === ex.r && out === ex.side) return { cells, out: true }
        const [dc, dr] = DIRS[out]
        c += dc
        r += dr
        from = OPP[out]
        if (blocked(c, r)) return { cells, out: false }
      }
      return { cells, out: false }
    }

    function lose(why) {
      s.walkers -= 1
      s.phase = 'lost'
      s.phaseT = 0
      say(why, 2.2)
      sound.play('knock', { volume: 0.2, rate: 0.7 })
    }

    function clear() {
      s.cleared += 1
      s.score += 50 + 10 * s.n
      s.phase = 'clear'
      s.phaseT = 0
      say('Out through the trees, and on its way.', 2.2)
      ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + 3), { volume: 0.04, delay: i * 0.1, duration: 0.6 }))
    }

    function end() {
      s.over = true
      s.word = { name: NOWHERE[Math.floor(rng() * NOWHERE.length)], t: 0 }
      s.message = `${s.walkedAll} pieces of path walked, ${s.cleared} clearing${s.cleared === 1 ? '' : 's'} crossed.`
      sound.chime(note(0), { volume: 0.04, duration: 1.4 })
    }

    function walk(dt) {
      const w = s.walker
      if (s.wait > 0) {
        s.wait -= dt
        return
      }
      const g = groundAt(w.c, w.r)
      if (g && !s.met.has(g)) {
        s.met.add(g)
        say(GROUND[g].line, 2.4)
      }
      w.u += s.speed * (g ? GROUND[g].pace : 1) * (s.hurry ? 4 : 1) * dt
      if (w.u < 1) return
      // through this piece and out the other side
      const p = s.grid[w.r][w.c]
      const out = outOf(p, w.from)
      p.walked = true
      if (p.sides.length === 4) {
        p.walkedAxes ||= new Set()
        p.walkedAxes.add(axis(w.from))
        if (p.walkedAxes.size === 2) {
          s.score += 25 // a crossing, walked both ways
          sound.chime(note(7), { volume: 0.04, duration: 0.5 })
        }
      }
      const ex = s.board.exit
      if (w.c === ex.c && w.r === ex.r && out === ex.side) return clear()
      const [dc, dr] = DIRS[out]
      const nc = w.c + dc
      const nr = w.r + dr
      const next = at(nc, nr)
      if (next === undefined) return lose('The path led off into the trees, not by the way out.')
      if (blocked(nc, nr)) return lose(rockAt(nc, nr) ? 'The walker came up against the stone, and stopped.' : 'The walker stopped at the signpost.')
      if (!next) return lose('The walker stopped at the bare ground.')
      if (!next.sides.includes(OPP[out])) return lose('The path didn’t meet.')
      if (next.walked && (next.sides.length !== 4 || next.walkedAxes?.has(axis(OPP[out])))) return lose('The walker came back on itself.')
      w.c = nc
      w.r = nr
      w.from = OPP[out]
      w.u = 0
      s.walked += 1
      s.walkedAll += 1
      s.score += s.hurry ? 15 : 10
      s.trail.push([nc, nr])
      s.speed = Math.min(paceOf(s.n) + 0.2, s.speed + 0.008)
      if (s.walked % 5 === 0) sound.chime(note(s.walked / 5 + 2), { volume: 0.04 })
    }

    /** The one coming the other way: once the walker's going, along the path ahead, back toward it. */
    function traveller(dt) {
      const tr = s.traveller
      if (!tr || s.wait > 0 || tr.done) return
      if (!tr.chain) {
        if ((s.t - startDelay(s.n)) < tr.at) return
        const { cells } = ahead()
        if (cells.length < 4) {
          tr.at += 2
          if ((tr.tries += 1) > 6) tr.done = true
          return
        }
        tr.chain = cells.slice(1) // from the far end, it walks back toward the walker
        tr.u = tr.chain.length // (in cells along the chain, counting down)
        tr.walkedAt = s.walked
        return
      }
      tr.u -= 0.85 * dt
      // how far along the same stretch the walker has come: where they meet, it passes through, and fades
      const walker = s.walked - tr.walkedAt + s.walker.u - 1
      if (tr.u <= walker) tr.fade -= dt * 1.6
      if (tr.fade <= 0 || tr.u < -1) tr.done = true
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) {
          if (s.word && (s.word.t += dt) > 2.4 && !s.word.done) {
            s.word.done = true
            finish({ score: Math.min(10000, s.score), keepsake: { trail: s.trail.slice(0, 60), boards: s.cleared }, message: s.message })
          }
          return
        }
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        if (s.phase !== 'play') {
          s.phaseT += dt
          if (s.phaseT > 2) {
            if (s.phase === 'clear') startBoard(s.n + 1)
            else if (s.walkers <= 0) end()
            else startBoard(s.n) // the same clearing, again
          }
          return
        }
        const cur = s.cursor
        if (input.taps.has('left')) cur[0] = clamp(cur[0] - 1, 0, COLS - 1)
        if (input.taps.has('right')) cur[0] = clamp(cur[0] + 1, 0, COLS - 1)
        if (input.taps.has('up')) cur[1] = clamp(cur[1] - 1, 0, ROWS - 1)
        if (input.taps.has('down')) cur[1] = clamp(cur[1] + 1, 0, ROWS - 1)
        if (input.pressed) {
          if (input.pointer && !input.taps.has('button')) {
            cur[0] = clamp(Math.floor((input.pointer.x - X0) / CELL), 0, COLS - 1)
            cur[1] = clamp(Math.floor((input.pointer.y - Y0) / CELL), 0, ROWS - 1)
          }
          const w = s.walker
          if (cur[0] === w.c && cur[1] === w.r) {
            // on the walker: hurry it, once the way out is laid
            if (!s.hurry && s.wait <= 0 && ahead().out) {
              s.hurry = true
              say('The way out is laid: the walker hurries.', 1.6)
            } else if (s.wait > 0 && ahead().out) {
              s.wait = 0 // (or send it off now)
              s.hurry = true
            }
          } else lay(cur[0], cur[1])
        }
        walk(dt)
        traveller(dt)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const b = s.board
        // the trees round the clearing, with gaps where the walker comes in and goes out
        const gap = (o, x, y) => {
          const [dx, dy] = DIRS[o.side]
          const cx = X0 + o.c * CELL + CELL / 2 + dx * (CELL / 2 + 3)
          const cy = Y0 + o.r * CELL + CELL / 2 + dy * (CELL / 2 + 3)
          return Math.abs(x - cx) < 6 && Math.abs(y - cy) < 6
        }
        for (let x = 0; x < X0 + COLS * CELL + 4; x += 4) {
          for (const y of [Y0 - 6, Y0 + ROWS * CELL + 2]) if (!gap(b.entry, x + 2, y + 2) && !gap(b.exit, x + 2, y + 2)) px(g, x, y + ((x * 7) % 3) - 1, '#142016', 4, 4)
        }
        for (let y = Y0 - 4; y < Y0 + ROWS * CELL + 4; y += 4) {
          for (const x of [X0 - 6, X0 + COLS * CELL + 2]) if (!gap(b.entry, x + 2, y + 2) && !gap(b.exit, x + 2, y + 2)) px(g, x + ((y * 5) % 3) - 1, y, '#142016', 4, 4)
        }
        // the way out, glowing faintly beyond the trees
        {
          const o = b.exit
          const [dx, dy] = DIRS[o.side]
          const cx = X0 + o.c * CELL + CELL / 2 + dx * (CELL / 2 + 3)
          const cy = Y0 + o.r * CELL + CELL / 2 + dy * (CELL / 2 + 3)
          glow(g, cx, cy, 9, [200, 210, 160], 0.5 + Math.sin(time * 2) * 0.1)
          px(g, cx - (dy ? 2 : 3), cy - (dx ? 2 : 3), '#8a7050', dy ? 4 : 6, dx ? 4 : 6)
        }
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const x = X0 + c * CELL
            const y = Y0 + r * CELL
            px(g, x, y, 'rgba(0,0,0,0.15)', CELL - 1, CELL - 1)
            const kind = groundAt(c, r)
            if (kind === 'mud') {
              px(g, x, y, '#2e2014', CELL - 1, CELL - 1)
              for (let k = 0; k < 5; k += 1) px(g, x + ((k * 7 + c * 3) % 12) + 1, y + ((k * 5 + r * 7) % 12) + 1, k % 2 ? '#4a3a2a' : '#2a3036', 3, 1)
            } else if (kind === 'downhill') {
              px(g, x, y, '#3a3222', CELL - 1, CELL - 1)
              for (let k = 0; k < 3; k += 1) px(g, x + 2, y + 3 + k * 5, '#4e4430', CELL - 5, 1) // the fall of the ground
            } else if (kind === 'cold') {
              px(g, x, y, '#222830', CELL - 1, CELL - 1)
              for (let k = 0; k < 6; k += 1) px(g, x + ((k * 5 + c) % 13) + 1, y + ((k * 7 + r) % 13) + 1, '#7a8898') // frost
              px(g, x + 11, y + 10, '#5a5a62', 3, 4) // a low stone, nameless
            }
            if (c === b.sign[0] && r === b.sign[1]) {
              // the blank signpost
              px(g, x + 7, y + 2, '#6a5a44', 2, 13)
              px(g, x + 2, y + 4, '#8a7a5a', 12, 3)
              px(g, x + 3, y + 8, '#8a7a5a', 10, 2)
              continue
            }
            const rock = rockAt(c, r)
            if (rock) {
              if (rock[2] === 'boulder') {
                px(g, x + 3, y + 5, '#5a5a62', 10, 8)
                px(g, x + 4, y + 4, '#6e6e78', 8, 2)
                px(g, x + 10, y + 6, '#7e7e88', 2, 2)
              } else {
                px(g, x + 4, y + 6, '#4a3420', 8, 7)
                px(g, x + 4, y + 5, '#7a5a3a', 8, 2) // the cut top, its rings
                px(g, x + 7, y + 5, '#5a4028', 2, 2)
              }
              continue
            }
            const p = s.grid[r][c]
            if (p) drawPiece(g, x, y, p, p.walked ? '#c8a868' : '#8a7050', p.walked)
          }
        }
        // the walker, with its lantern (dimmed in mist; under a footbridge, hidden by the deck)
        const w = s.walker
        const p = s.grid[w.r][w.c]
        const [fx, fy] = p ? along(w.from, outOf(p, w.from), Math.min(1, w.u)) : [0.5, 0.5]
        const wx = X0 + (w.c + fx) * CELL
        const wy = Y0 + (w.r + fy) * CELL
        const misty = groundAt(w.c, w.r) === 'mist'
        px(g, wx - 1, wy - 6, '#d8d0c4', 2, 6)
        glow(g, wx + 2, wy - 4, misty ? 5 : 8, [255, 200, 120], misty ? 0.4 : 0.7)
        px(g, wx + 2, wy - 4, '#ffd27a')
        if (p?.sides.length === 4 && axis(w.from) !== p.over && w.u > 0.3 && w.u < 0.7) drawDeck(g, X0 + w.c * CELL, Y0 + w.r * CELL, p, p.walked ? '#c8a868' : '#8a7050')
        // the one coming the other way
        const tr = s.traveller
        if (tr?.chain && !tr.done) {
          const k = Math.floor(clamp(tr.u, 0, tr.chain.length - 0.001))
          const cell = tr.chain[Math.max(0, Math.min(tr.chain.length - 1, k))]
          const [tx, ty] = along(cell.from, cell.out, clamp(tr.u - k, 0, 1))
          const ax = X0 + (cell.c + tx) * CELL
          const ay = Y0 + (cell.r + ty) * CELL
          g.globalAlpha = clamp(tr.fade, 0, 1) * 0.8
          px(g, ax - 1, ay - 6, '#b8c4d8', 2, 6)
          glow(g, ax - 2, ay - 4, 7, [150, 180, 255], 0.6)
          px(g, ax - 2, ay - 4, '#c8dcff')
          g.globalAlpha = 1
        }
        // mist, drifting over its ground
        for (const [k, kind] of Object.entries(b.ground)) {
          if (kind !== 'mist') continue
          const [c, r] = k.split(',').map(Number)
          for (let i = 0; i < 4; i += 1) {
            const mx = X0 + c * CELL + ((i * 5 + time * 3 + r * 7) % 14)
            const my = Y0 + r * CELL + 2 + i * 3.5
            px(g, mx - 2, my, 'rgba(210,216,226,0.28)', 7, 2)
          }
          px(g, X0 + c * CELL, Y0 + r * CELL, 'rgba(200,206,216,0.12)', CELL - 1, CELL - 1)
        }
        // where you'd lay, and the pile
        if (s.phase === 'play') {
          const [cc, cr] = s.cursor
          const cx = X0 + cc * CELL
          const cy = Y0 + cr * CELL
          for (const [a, bb, ww, hh] of [[cx, cy, CELL - 1, 1], [cx, cy + CELL - 2, CELL - 1, 1], [cx, cy, 1, CELL - 1], [cx + CELL - 2, cy, 1, CELL - 1]]) px(g, a, bb, '#e8e0c8', ww, hh)
        }
        s.pile.forEach((pc, k) => {
          const x = X0 + COLS * CELL + 7
          const y = Y0 + k * 18
          px(g, x - 1, y - 1, k === 0 ? '#e8e0c8' : '#3a3024', 15, 15)
          px(g, x, y, '#2a2216', 13, 13)
          drawPiece(g, x - 1, y - 1, pc, '#8a7050', false, 13 / CELL)
        })
        // walkers left (lanterns), and the walker's head start
        for (let k = 0; k < WALKERS; k += 1) {
          px(g, 4 + k * 6, 3, k < s.walkers ? '#ffd27a' : '#3a3024', 3, 4)
          px(g, 5 + k * 6, 2, k < s.walkers ? '#8a7050' : '#3a3024', 1, 1)
        }
        if (s.wait > 0 && s.phase === 'play') px(g, W / 2 - 30, 5, '#e8e0c8', Math.round((s.wait / startDelay(s.n)) * 60), 2)
        if (s.word) {
          // the haunting: a word on the blank sign, for a moment
          const sx = X0 + b.sign[0] * CELL
          const sy = Y0 + b.sign[1] * CELL
          g.globalAlpha = Math.max(0, Math.sin((s.word.t / 2.4) * Math.PI))
          g.fillStyle = '#f0e8d0'
          g.font = '7px Georgia, serif'
          g.fillText(s.word.name, sx - 10, sy - 2)
          g.globalAlpha = 1
        }
      },

      status: () => {
        let message
        if (s.over) message = s.message
        else if (s.saidT > 0) message = s.said
        else if (s.wait > 0) message = `Clearing ${s.n} · the walker sets off in ${Math.ceil(s.wait)}… lead it out by the way out`
        else message = `Clearing ${s.n} · ${s.walked} pieces walked${!s.hurry && ahead().out ? ' · the way out is laid: tap the walker to hurry it' : ''}`
        return { score: s.score, over: s.over, message }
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

  /** The keepsake: the path you laid (on the last clearing). */
  drawKeepsake(g, { trail = [], boards = 0 }) {
    g.fillStyle = '#c8a868'
    for (const [c, r] of trail) g.fillRect(4 + c * 8, 4 + r * 7, 6, 5)
    g.fillStyle = '#6a5a44'
    for (let k = 0; k < Math.min(boards, 8); k += 1) g.fillRect(68, 4 + k * 5, 2, 3)
  },
}

/** A piece of path in a cell: its sides; a crossing as a footbridge (deck and rails) over the path beneath. */
function drawPiece(g, x, y, p, color, walked, k = 1) {
  const S = (v) => Math.round(v * k)
  const arm = (d, c) => {
    const [dx, dy] = DIRS[d]
    px(g, x + S(6 + Math.min(0, dx) * 6), y + S(6 + Math.min(0, dy) * 6), c, dx ? S(9) : S(4), dy ? S(9) : S(4))
  }
  if (p.sides.length === 4) {
    // the path beneath, darker, running under the deck
    const under = p.over === 'EW' ? ['N', 'S'] : ['E', 'W']
    const lit = walked && p.walkedAxes?.has(under[0] === 'N' ? 'NS' : 'EW')
    for (const d of under) arm(d, lit ? '#a88a58' : '#6e5a3c')
    // where it goes under, in the bridge's shadow
    if (p.over === 'EW') {
      px(g, x + S(6), y + S(3), '#2a2016', S(4), S(2))
      px(g, x + S(6), y + S(12), '#2a2016', S(4), S(1))
    } else {
      px(g, x + S(3), y + S(6), '#2a2016', S(2), S(4))
      px(g, x + S(12), y + S(6), '#2a2016', S(1), S(4))
    }
    drawDeck(g, x, y, p, color, k)
    return
  }
  for (const d of p.sides) arm(d, color)
  px(g, x + S(6), y + S(6), color, S(4), S(4))
}

/** A crossing's footbridge: planks across the gap, and a rail along each side. */
function drawDeck(g, x, y, p, color, k = 1) {
  const S = (v) => Math.round(v * k)
  const plank = p.walkedAxes?.has(p.over) ? '#d8b878' : color === '#c8a868' ? '#a88a58' : '#9a7a50'
  const rail = '#5a4428'
  if (p.over === 'EW') {
    px(g, x, y + S(5), plank, S(15), S(6))
    for (let i = 1; i < 15; i += 3) px(g, x + S(i), y + S(5), '#6a5232', 1, S(6)) // the planks
    px(g, x, y + S(4), rail, S(15), 1)
    px(g, x, y + S(11), rail, S(15), 1)
  } else {
    px(g, x + S(5), y, plank, S(6), S(15))
    for (let i = 1; i < 15; i += 3) px(g, x + S(5), y + S(i), '#6a5232', S(6), 1)
    px(g, x + S(4), y, rail, 1, S(15))
    px(g, x + S(11), y, rail, 1, S(15))
  }
}
