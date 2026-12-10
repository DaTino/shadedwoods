/**
 * The Woodpile (The Lone Chimney, at dusk or night). Logs of different lengths, and forked and bent
 * branches, tumble down. Turn them and drop them to build a woodpile beside the old chimney. Fill a
 * row and it goes into the hearth, which flares. The logs come faster as the night goes on. Today's
 * pile comes from the day's seed, so everyone gets the same logs in the same order.
 *
 * The haunting: every row you burn lights a little more of a room that isn't there any more: walls,
 * a window, a table, and someone sitting by the hearth. A different cottage each day.
 */
import { banded, canvas, glow, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
const COLS = 8
const ROWS = 15
const CELL = 7
const BX = 52
const BY = 10
const HEARTH = { x: 16, y: 88, w: 28, h: 27 }

// logs and branches, as cells [x, y]
const PIECES = [
  { name: 'short log', cells: [[0, 0], [1, 0]] },
  { name: 'log', cells: [[0, 0], [1, 0], [2, 0]] },
  { name: 'long log', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { name: 'forked branch', cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { name: 'bent branch', cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { name: 'crooked branch', cells: [[0, 0], [1, 0], [2, 0], [0, 1]] },
  { name: 'stump', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
]
const SCORES = [0, 40, 100, 300, 600]

const rotate = (cells) => {
  const turned = cells.map(([x, y]) => [-y, x])
  const minX = Math.min(...turned.map((c) => c[0]))
  const minY = Math.min(...turned.map((c) => c[1]))
  return turned.map(([x, y]) => [x - minX, y - minY])
}

/** The room that isn't there: what each burned row lights, drawn faintly in line. */
export function drawRoom(g, day, rows, { ox = 0, oy = 0, k = 1, color = 'rgba(255, 214, 160, 0.22)' } = {}) {
  const r = seeded(day, 'cottage')
  const windowX = 112 + Math.floor(r() * 24)
  const bench = r() < 0.5
  const cat = r() < 0.5
  const shelf = r() < 0.5
  const shawl = r() < 0.5
  g.fillStyle = color
  const L = (x, y, w, h) => g.fillRect(Math.round(ox + x * k), Math.round(oy + y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)))
  const parts = [
    () => L(2, 116, 156, 1), // the floor
    () => L(2, 8, 1, 108), // a wall
    () => L(157, 8, 1, 108), // the other wall
    () => [L(2, 8, 156, 1), L(40, 4, 80, 1)], // the beams, the roof
    () => [L(windowX, 34, 20, 1), L(windowX, 54, 20, 1), L(windowX, 34, 1, 20), L(windowX + 19, 34, 1, 20), L(windowX + 9, 34, 1, 20), L(windowX, 44, 20, 1)], // a window
    () => [L(windowX - 2, 32, 2, 26), L(windowX + 20, 32, 2, 26)], // curtains
    () => (bench ? [L(116, 100, 34, 2), L(118, 102, 2, 14), L(146, 102, 2, 14)] : [L(118, 94, 30, 2), L(120, 96, 2, 20), L(144, 96, 2, 20)]), // a table
    () => [L(150 - (bench ? 0 : 4), 88, 1, 28), L(146, 104, 6, 1)], // a chair
    () => (shelf ? [L(112, 70, 40, 1), L(118, 64, 3, 6), L(126, 66, 4, 4), L(136, 63, 2, 7)] : [L(132, 60, 10, 10), L(136, 64, 2, 1), L(137, 62, 1, 3)]), // a shelf, or a clock
    () => [L(130, 90, 6, 3), L(131, 89, 4, 1)], // a bowl
    () => (cat ? [L(56, 113, 7, 3), L(62, 111, 3, 3), L(56, 112, 1, 1)] : [L(56, 114, 10, 2)]), // a cat by the fire, or a rug
    () => (shawl ? [L(6, 98, 7, 18), L(7, 92, 5, 6), L(5, 100, 9, 8)] : [L(7, 98, 5, 18), L(7, 92, 5, 6), L(12, 104, 4, 1)]), // someone sitting by the hearth
  ]
  const thresholds = [1, 2, 3, 5, 7, 9, 12, 15, 18, 22, 26, 30]
  parts.forEach((draw, i) => rows >= thresholds[i] && draw())
}

function backdrop() {
  const sky = paint(W, H, (x, y) => banded([[0, '#1a1a30'], [0.6, '#10101e'], [1, '#08080e']], y / H, x, y))
  return canvas(W, H, (g) => {
    g.drawImage(sky, 0, 0)
    // the old chimney, all that's left of the cottage
    for (let y = 14; y < 116; y += 1) {
      for (let x = 14; x < 46; x += 1) {
        const top = y < 22 ? Math.abs(x - 30) < 8 : true
        if (!top) continue
        const inHearth = x >= HEARTH.x + 3 && x < HEARTH.x + HEARTH.w - 3 && y >= HEARTH.y + 4
        if (inHearth) continue
        const brick = (Math.floor(y / 3) + (Math.floor(y / 3) % 2 ? Math.floor(x / 4) : Math.floor((x + 2) / 4))) % 2
        g.fillStyle = (x + y) % 7 === 0 ? '#2a2422' : brick ? '#4a3e38' : '#3a302c'
        g.fillRect(x, y, 1, 1)
      }
    }
    g.fillStyle = '#120c0a'
    g.fillRect(HEARTH.x + 3, HEARTH.y + 4, HEARTH.w - 6, HEARTH.h - 4)
    g.fillStyle = '#2a1d16'
    g.fillRect(0, 116, W, 4)
    // the woodpile's bay
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(BX, BY, COLS * CELL, ROWS * CELL)
    g.fillStyle = '#3a2a20'
    g.fillRect(BX - 1, BY, 1, ROWS * CELL + 1)
    g.fillRect(BX + COLS * CELL, BY, 1, ROWS * CELL + 1)
  })
}

function drawCell(g, x, y, cell, alpha = 1) {
  g.globalAlpha = alpha
  px(g, x, y, cell.burning ? '#ffb35a' : '#5a3d22', CELL, CELL)
  px(g, x, y + (cell.vertical ? 0 : 1), '#7a5530', cell.vertical ? 1 : CELL, cell.vertical ? CELL : 1)
  px(g, x + (cell.vertical ? CELL - 1 : 0), y + (cell.vertical ? 0 : CELL - 1), '#3a2614', cell.vertical ? 1 : CELL, cell.vertical ? CELL : 1)
  for (const [ex, ey] of cell.ends || []) {
    // end grain: rings on a cut end
    const cx = x + (ex > 0 ? CELL - 3 : ex < 0 ? 0 : 2)
    const cy = y + (ey > 0 ? CELL - 3 : ey < 0 ? 0 : 2)
    px(g, cx, cy, '#c9a26a', 3, 3)
    px(g, cx + 1, cy + 1, '#8a6236')
  }
  g.globalAlpha = 1
}

export const WOODPILE = {
  id: 'woodpile',
  title: 'The Woodpile',
  size: [W, H],
  controls: 'dirs',
  help: '← → to move · ↑ to turn · ↓ to drop faster · Space to drop · or tap: sides move, the log turns, below drops',
  fieldNote: 'Firewood needs a summer’s drying before it burns well.',
  sounds: ['fire', 'knock', 'burn'],

  create({ sound, finish, day = 'today' }) {
    const back = backdrop()
    let s
    let order
    sound.loop('fire', { volume: 0.2 })

    function nextFromBag() {
      if (!s.bag.length) {
        s.bag = PIECES.map((_, i) => i)
        for (let i = s.bag.length - 1; i > 0; i -= 1) {
          const j = Math.floor(order() * (i + 1))
          ;[s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]
        }
      }
      return s.bag.pop()
    }

    function reset() {
      order = seeded(day, 'woodpile') // today's logs, in today's order
      s = {
        grid: Array.from({ length: ROWS }, () => Array(COLS).fill(null)),
        bag: [],
        piece: null,
        next: 0,
        fallT: 0,
        lock: 0,
        resets: 0,
        das: 0,
        score: 0,
        rows: 0,
        burning: null,
        flare: 0,
        over: false,
        started: false,
        message: '',
      }
      s.next = nextFromBag()
      spawn()
    }

    function fits(cells, px0, py0) {
      return cells.every(([x, y]) => {
        const gx = px0 + x
        const gy = py0 + y
        return gx >= 0 && gx < COLS && gy < ROWS && (gy < 0 || !s.grid[gy][gx])
      })
    }

    function spawn() {
      const kind = s.next
      s.next = nextFromBag()
      const cells = PIECES[kind].cells.map((c) => [...c])
      const width = Math.max(...cells.map((c) => c[0])) + 1
      s.piece = { kind, cells, x: Math.floor((COLS - width) / 2), y: 0 }
      s.lock = 0
      s.resets = 0
      if (!fits(cells, s.piece.x, s.piece.y)) end()
    }

    const interval = () => Math.max(0.09, 0.8 - s.rows * 0.03)

    function move(dx) {
      if (fits(s.piece.cells, s.piece.x + dx, s.piece.y)) {
        s.piece.x += dx
        if (s.lock > 0 && s.resets++ < 10) s.lock = 0.01
      }
    }

    function turn() {
      const cells = rotate(s.piece.cells)
      for (const kick of [0, -1, 1, -2, 2]) {
        if (fits(cells, s.piece.x + kick, s.piece.y)) {
          s.piece.cells = cells
          s.piece.x += kick
          if (s.lock > 0 && s.resets++ < 10) s.lock = 0.01
          return
        }
      }
    }

    function settle() {
      const { cells, x, y } = s.piece
      const has = (cx, cy) => cells.some((c) => c[0] === cx && c[1] === cy)
      for (const [cx, cy] of cells) {
        const gy = y + cy
        if (gy < 0) return end()
        const ends = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !has(cx + dx, cy + dy) && (has(cx - dx, cy - dy) || cells.length === 1))
        const vertical = has(cx, cy + 1) || has(cx, cy - 1)
        s.grid[gy][x + cx] = { vertical: vertical && !has(cx + 1, cy) && !has(cx - 1, cy), ends }
      }
      sound.play('knock', { volume: 0.25, rate: 0.8 + Math.random() * 0.3 })
      const full = s.grid.map((row, i) => (row.every(Boolean) ? i : -1)).filter((i) => i >= 0)
      if (full.length) {
        s.burning = { rows: full, t: 0 }
        full.forEach((i) => s.grid[i].forEach((c) => (c.burning = true)))
        s.piece = null
      } else {
        spawn()
      }
    }

    function burn() {
      const { rows } = s.burning
      s.grid = s.grid.filter((_, i) => !rows.includes(i))
      while (s.grid.length < ROWS) s.grid.unshift(Array(COLS).fill(null))
      s.rows += rows.length
      s.score += SCORES[Math.min(4, rows.length)] * (1 + Math.floor(s.rows / 10))
      s.flare = 1.2
      s.burning = null
      sound.play('burn', { volume: 0.5 })
      spawn()
    }

    function drop() {
      let d = 0
      while (fits(s.piece.cells, s.piece.x, s.piece.y + 1)) {
        s.piece.y += 1
        d += 1
      }
      s.score += d
      settle()
    }

    function end() {
      s.over = true
      s.piece = null
      s.message = s.rows ? `${s.rows} rows into the hearth.` : 'The pile reached the top.'
      finish({ score: s.score, keepsake: { day, rows: s.rows }, message: s.message })
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        const tap = input.pressed && input.pointer
        if (!s.started) {
          if (tap || input.taps.size || input.left || input.right) s.started = true
          else return
        }
        s.flare = Math.max(0, s.flare - dt)
        if (s.burning) {
          if ((s.burning.t += dt) > 0.35) burn()
          return
        }
        if (!s.piece) return
        if (input.taps.has('left')) move(-1)
        if (input.taps.has('right')) move(1)
        if (input.left || input.right) {
          s.das += dt
          if (s.das > 0.17) {
            s.das -= 0.05
            move(input.left ? -1 : 1)
          }
        } else s.das = 0
        if (input.taps.has('up')) turn()
        if (tap) {
          const cx = (tap.x - BX) / CELL
          const cy = (tap.y - BY) / CELL
          const left = s.piece.x
          const right = s.piece.x + Math.max(...s.piece.cells.map((c) => c[0])) + 1
          if (cy > ROWS - 2 && cx >= 0 && cx < COLS) drop()
          else if (cx < left) move(-1)
          else if (cx >= right) move(1)
          else turn()
          if (!s.piece) return
        }
        if (input.taps.has('button')) return drop()
        s.fallT += dt
        const every = input.down ? 0.04 : interval()
        if (fits(s.piece.cells, s.piece.x, s.piece.y + 1)) {
          s.lock = 0
          while (s.fallT >= every) {
            s.fallT -= every
            if (!fits(s.piece.cells, s.piece.x, s.piece.y + 1)) break
            s.piece.y += 1
            if (input.down) s.score += 1
          }
        } else {
          s.fallT = 0
          if ((s.lock += dt) > 0.45) settle()
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        drawRoom(g, day, s.rows)
        // the hearth: embers, flaring when a row goes in
        const f = s.flare
        glow(g, HEARTH.x + HEARTH.w / 2, HEARTH.y + 18, 10 + f * 18, [255, 160, 70], 0.5 + f * 0.5)
        for (let i = 0; i < 6 + f * 10; i += 1) {
          const x = HEARTH.x + 5 + ((i * 37 + Math.floor(time * 9)) % (HEARTH.w - 10))
          const h = 2 + ((i * 13 + Math.floor(time * 11)) % (4 + Math.round(f * 8)))
          px(g, x, HEARTH.y + HEARTH.h - h, i % 3 ? '#ff9447' : '#ffd27a', 1, h)
        }
        for (let y = 0; y < ROWS; y += 1) {
          for (let x = 0; x < COLS; x += 1) {
            const cell = s.grid[y][x]
            if (!cell) continue
            const flash = cell.burning && Math.floor(time * 16) % 2
            drawCell(g, BX + x * CELL, BY + y * CELL, flash ? { ...cell, burning: true } : { ...cell, burning: false })
          }
        }
        if (s.piece) {
          const { cells, x, y } = s.piece
          // where it would land
          let gy = y
          while (fits(cells, x, gy + 1)) gy += 1
          for (const [cx, cy] of cells) px(g, BX + (x + cx) * CELL, BY + (gy + cy) * CELL + CELL - 1, 'rgba(255,220,170,0.25)', CELL, 1)
          const has = (a, b) => cells.some((c) => c[0] === a && c[1] === b)
          for (const [cx, cy] of cells) {
            if (y + cy < 0) continue
            const ends = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !has(cx + dx, cy + dy) && has(cx - dx, cy - dy))
            drawCell(g, BX + (x + cx) * CELL, BY + (y + cy) * CELL, { vertical: (has(cx, cy + 1) || has(cx, cy - 1)) && !has(cx + 1, cy) && !has(cx - 1, cy), ends })
          }
        }
        // what's coming next
        const next = PIECES[s.next].cells
        for (const [cx, cy] of next) drawCell(g, 120 + cx * CELL, 14 + cy * CELL, { ends: [] }, 0.8)
        px(g, 118, 12, 'rgba(255,220,170,0.15)', 32, 1)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over ? s.message : !s.started ? 'Press an arrow to begin.' : `${s.rows} rows burned`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('fire')
      },
    }
  },

  /** The keepsake: the cottage, sketched as far as you lit it. */
  drawKeepsake(g, { day = 'today', rows = 0 }, w, h) {
    const k = Math.min(w / 160, h / 120)
    g.fillStyle = '#4a3e38'
    g.fillRect(Math.round(14 * k), Math.round(14 * k), Math.round(32 * k), Math.round(102 * k))
    drawRoom(g, day, rows, { k, ox: (w - 160 * k) / 2, oy: (h - 120 * k) / 2, color: '#3a2414' })
  },
}
