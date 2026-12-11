/**
 * The Moving Paths (The Blank Signpost). A walker with a lantern sets off, slowly, and the ground
 * ahead is bare. Lay path pieces in front of it (straights, bends and crossings, from a short pile)
 * to lead it on round the signpost. Every so often the paths here move: a piece you've laid turns by
 * itself. Keep it walking.
 *
 * The haunting: when your walker finally stops, the blank signpost shows a word for a moment: the
 * name of somewhere that isn't on any map.
 */
import { banded, clamp, glow, note, paint, px } from './kit.js'

const W = 160
const H = 120
const COLS = 8
const ROWS = 6
const CELL = 16
const X0 = 8
const Y0 = 16
const SIGN = [4, 2]
const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }
const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' }
const TURN = { N: 'E', E: 'S', S: 'W', W: 'N' }
// the pieces, as which sides they join
const PIECES = [['E', 'W'], ['N', 'S'], ['N', 'E'], ['E', 'S'], ['S', 'W'], ['W', 'N'], ['N', 'E', 'S', 'W']]
const NOWHERE = ['Ashmere', 'Lantern Cross', 'Hollowend', 'Wending', 'Nether Fold', 'Stillwater End', 'Greyhithe', 'Lowmarch']

function backdrop() {
  return paint(W, H, (x, y) => banded([[0, '#2a2216'], [1, '#1a140c']], ((x * 5 + y * 7) % 23) / 23, x, y, { spread: 0.1 }))
}

export const THE_MOVING_PATHS = {
  id: 'paths',
  title: 'The Moving Paths',
  size: [W, H],
  controls: 'dirs',
  help: 'Tap a square (or move with the arrows and press Space) to lay the next piece · lead the walker on · laid pieces sometimes turn by themselves',
  fieldNote: 'Many old roads began as deer trails, which follow the easiest ground.',
  sounds: ['leaf', 'knock', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    const piece = () => PIECES[rng() < 0.12 ? 6 : Math.floor(rng() * 6)]

    function reset() {
      const row = 1 + Math.floor(rng() * (ROWS - 2))
      s = {
        t: 0,
        grid: Array.from({ length: ROWS }, () => Array(COLS).fill(null)),
        pile: [piece(), piece(), piece()],
        cursor: [1, row],
        walker: { c: 0, r: row, from: 'W', u: 0, started: false },
        wait: 7,
        speed: 0.42, // cells a second
        walked: 0,
        trail: [[0, row]],
        nextTurn: 10,
        turned: null,
        over: false,
        word: null,
        message: 'Lay a path for the walker.',
      }
      s.grid[row][0] = { sides: ['E', 'W'], walked: false }
    }
    reset()

    const at = (c, r) => (c >= 0 && c < COLS && r >= 0 && r < ROWS ? s.grid[r][c] : undefined)
    const blocked = (c, r) => c === SIGN[0] && r === SIGN[1]

    function lay(c, r) {
      if (blocked(c, r) || c < 0 || r < 0 || c >= COLS || r >= ROWS) return
      const here = s.grid[r][c]
      if (here?.walked || (s.walker.c === c && s.walker.r === r)) return
      s.grid[r][c] = { sides: s.pile.shift(), walked: false }
      s.pile.push(piece())
      sound.play('leaf', { volume: 0.2, rate: here ? 0.8 : 1.2 })
    }

    function stop(why) {
      s.over = true
      s.message = why
      s.word = { name: NOWHERE[Math.floor(rng() * NOWHERE.length)], t: 0 }
      sound.chime(note(0), { volume: 0.04, duration: 1.4 })
    }

    return {
      update(dt, input) {
        if (s.over) {
          if (s.word && (s.word.t += dt) > 2.4 && !s.word.done) {
            s.word.done = true
            finish({ score: s.walked * 10, keepsake: { trail: s.trail.slice(0, 60) }, message: `${s.message} It walked ${s.walked} pieces of path.` })
          }
          return
        }
        s.t += dt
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
          lay(cur[0], cur[1])
        }
        // the paths here move: now and then a laid piece turns by itself
        if ((s.nextTurn -= dt) <= 0) {
          const laid = []
          s.grid.forEach((row, r) => row.forEach((p, c) => p && !p.walked && p.sides.length === 2 && !(s.walker.c === c && s.walker.r === r) && laid.push([c, r])))
          if (laid.length) {
            const [c, r] = laid[Math.floor(rng() * laid.length)]
            s.grid[r][c].sides = s.grid[r][c].sides.map((d) => TURN[d])
            s.turned = { c, r, t: 0.8 }
            sound.play('knock', { volume: 0.15, rate: 1.6 })
          }
          s.nextTurn = Math.max(5, 11 - s.t / 20)
        }
        if (s.turned && (s.turned.t -= dt) <= 0) s.turned = null
        // the walker
        const w = s.walker
        if (s.wait > 0) {
          s.wait -= dt
          return
        }
        w.u += s.speed * dt
        if (w.u < 1) return
        // through this piece and out the other side
        const p = s.grid[w.r][w.c]
        p.walked = true
        const out = p.sides.length === 4 ? OPP[w.from] : p.sides.find((d) => d !== w.from)
        const [dc, dr] = DIRS[out]
        const nc = w.c + dc
        const nr = w.r + dr
        const next = at(nc, nr)
        if (!next || blocked(nc, nr)) return stop(next === undefined ? 'The path led off the edge of the clearing.' : 'The walker stopped at the bare ground.')
        if (!next.sides.includes(OPP[out])) return stop('The path didn’t meet.')
        if (next.walked && next.sides.length !== 4) return stop('The walker came back on itself.')
        w.c = nc
        w.r = nr
        w.from = OPP[out]
        w.u = 0
        s.walked += 1
        s.trail.push([nc, nr])
        s.speed = Math.min(0.9, s.speed + 0.012)
        if (s.walked % 5 === 0) sound.chime(note(s.walked / 5 + 2), { volume: 0.04 })
      },

      draw(g) {
        g.drawImage(back, 0, 0)
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const x = X0 + c * CELL
            const y = Y0 + r * CELL
            px(g, x, y, 'rgba(0,0,0,0.15)', CELL - 1, CELL - 1)
            const p = s.grid[r][c]
            if (blocked(c, r)) {
              // the blank signpost
              px(g, x + 7, y + 2, '#6a5a44', 2, 13)
              px(g, x + 2, y + 4, '#8a7a5a', 12, 3)
              px(g, x + 3, y + 8, '#8a7a5a', 10, 2)
              continue
            }
            if (!p) continue
            const color = p.walked ? '#c8a868' : s.turned?.c === c && s.turned?.r === r ? '#e8d8a0' : '#8a7050'
            for (const d of p.sides) {
              const [dx, dy] = DIRS[d]
              px(g, x + 6 + Math.min(0, dx) * 6, y + 6 + Math.min(0, dy) * 6, color, dx ? 9 : 4, dy ? 9 : 4)
            }
            px(g, x + 6, y + 6, color, 4, 4)
          }
        }
        // the walker, with its lantern
        const w = s.walker
        const p = s.grid[w.r][w.c]
        let fx = 0.5
        let fy = 0.5
        if (p) {
          const out = p.sides.length === 4 ? OPP[w.from] : p.sides.find((d) => d !== w.from)
          const [ix, iy] = DIRS[w.from]
          const [ox, oy] = DIRS[out]
          const u = Math.min(1, w.u)
          const half = u < 0.5 ? [0.5 + ix * (0.5 - u), 0.5 + iy * (0.5 - u)] : [0.5 + ox * (u - 0.5), 0.5 + oy * (u - 0.5)]
          ;[fx, fy] = half
        }
        const wx = X0 + (w.c + fx) * CELL
        const wy = Y0 + (w.r + fy) * CELL
        px(g, wx - 1, wy - 6, '#d8d0c4', 2, 6)
        glow(g, wx + 2, wy - 4, 8, [255, 200, 120], 0.7)
        px(g, wx + 2, wy - 4, '#ffd27a')
        // where you'd lay, and the pile
        const [cc, cr] = s.cursor
        const cx = X0 + cc * CELL
        const cy = Y0 + cr * CELL
        for (const [a, b, ww, hh] of [[cx, cy, CELL - 1, 1], [cx, cy + CELL - 2, CELL - 1, 1], [cx, cy, 1, CELL - 1], [cx + CELL - 2, cy, 1, CELL - 1]]) px(g, a, b, '#e8e0c8', ww, hh)
        s.pile.forEach((sides, k) => {
          const x = X0 + COLS * CELL + 6
          const y = Y0 + k * 18
          px(g, x - 1, y - 1, k === 0 ? '#e8e0c8' : '#3a3024', 14, 14)
          px(g, x, y, '#2a2216', 12, 12)
          for (const d of sides) {
            const [dx, dy] = DIRS[d]
            px(g, x + 5 + Math.min(0, dx) * 5, y + 5 + Math.min(0, dy) * 5, '#8a7050', dx ? 7 : 2, dy ? 7 : 2)
          }
        })
        if (s.wait > 0) px(g, 4, 4, '#e8e0c8', Math.round(s.wait * 6), 2)
        if (s.word) {
          // the haunting: a word on the blank sign, for a moment
          const sx = X0 + SIGN[0] * CELL
          const sy = Y0 + SIGN[1] * CELL
          g.globalAlpha = Math.max(0, Math.sin((s.word.t / 2.4) * Math.PI))
          g.fillStyle = '#f0e8d0'
          g.font = '7px Georgia, serif'
          g.fillText(s.word.name, sx - 10, sy - 2)
          g.globalAlpha = 1
        }
      },

      status: () => ({ score: s.walked * 10, over: s.over, message: s.over ? s.message : s.wait > 0 ? `The walker sets off in ${Math.ceil(s.wait)}…` : `${s.walked} pieces walked` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the path you laid. */
  drawKeepsake(g, { trail = [] }) {
    g.fillStyle = '#c8a868'
    for (const [c, r] of trail) g.fillRect(4 + c * 8, 4 + r * 7, 6, 5)
    g.fillStyle = '#6a5a44'
    g.fillRect(4 + SIGN[0] * 8 + 2, 4 + SIGN[1] * 7, 2, 6)
  },
}
