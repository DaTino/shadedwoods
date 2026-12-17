/**
 * Threads in the Log (Foxfire Clearing, at night). A great fallen log lies in the clearing, its wood
 * rotten and dark, and you're a thread of honey fungus growing through it. The wood you pass through
 * glows: foxfire. You never stop growing; the arrows turn you (never straight back). Grow into the
 * log's edge, a knot, or anyone's glow (your own too) and your thread stops. Damp patches send you on
 * twice as fast for a few steps. The last thread still growing takes the round; every thread scores
 * the wood it lit.
 *
 * Played together: everyone in the clearing grows through the same log, the same rounds. The rounds
 * run elsewhere (the server, or on this device in the arcade and the offline demo): this draws them,
 * and turns your thread. When there aren't enough of you, wisps grow threads too.
 *
 * The haunting: once, a pale thread no one is growing creeps through the dark wood, stops just short
 * of yours, and fades. It isn't in the log; nobody else sees it.
 */
import { clamp, glow, note, paint, px, seeded } from './kit.js'
import { COLS, DIRS, OPPOSITE, ROWS, createLocalLog } from './threads-sim.js'

const W = 160
const H = 120
const CELL = 4
const BX = (W - COLS * CELL) / 2 // where the log's wood starts
const BY = 22
const cellX = (x) => BX + x * CELL
const cellY = (y) => BY + y * CELL
// each thread's glow: foxfire greens, a little different each
const HUES = ['#8af0a8', '#b4f07a', '#6ae0c8', '#d8f08a', '#7ad0f0', '#a8f0d8', '#c8e070', '#90e890']
const WISP = '#a8c8b8'

function woodCanvas(day) {
  const r = seeded(day, 'foxfire-wood')
  const grain = Array.from({ length: 6 }, () => r() * 6)
  return paint(W, H, (x, y) => {
    // the clearing's floor round the log, then the bark, then the rotten wood inside
    if (y < BY - 5 || y > BY + ROWS * CELL + 4) return y < 14 ? [6, 8, 8] : [10, 14, 12]
    if (x < BX - 3 || x > BX + COLS * CELL + 2) return [10, 14, 12]
    const inside = x >= BX && x < BX + COLS * CELL && y >= BY && y < BY + ROWS * CELL
    if (!inside) return (x + y * 3) % 5 === 0 ? [44, 32, 24] : [32, 24, 18] // bark
    const lines = Math.sin(y * 0.55 + Math.sin(x * 0.07 + grain[0]) * 1.6 + grain[1])
    return lines > 0.75 ? [34, 26, 22] : (x * 7 + y * 5) % 13 === 0 ? [26, 20, 18] : [20, 16, 14]
  })
}

export const FOXFIRE = {
  id: 'foxfire',
  title: 'Threads in the Log',
  size: [W, H],
  controls: 'dirs',
  help: 'Arrows turn your thread (or tap to the side of its tip) · don’t grow into an edge, a knot, or anyone’s glow · last one growing takes the round',
  fieldNote: 'Foxfire is the glow of honey-fungus threads in rotting wood: a cold light, made the way a firefly makes its own.',
  sounds: ['night', 'leaf'],
  continuous: true, // rounds follow one another; leave when you like
  scoredByServer: true,

  /** net: {open(), close(), turn(dir), onState(fn), tick?(dt)}: the server's log, or one on this device. */
  create({ sound, finish, net = null, day = 'today' }) {
    const log = net ?? createLocalLog('me', { day })
    const wood = woodCanvas(day)
    let state = null
    let clock = 0
    let mine = null // the way you last turned, shown before the server confirms it: {dir, at}
    let message = ''
    let lastScore = 0
    let stoppedAt = null
    let haunt = null // the pale thread (yours alone)
    let haunted = Math.random() >= 0.5 // (half the time, it never comes)

    log.onState((s) => {
      const was = state?.phase
      state = s
      for (const e of s.events || []) {
        if (e.e === 'grow') sound.chime(note(e.round % 5, 392), { volume: 0.05, duration: 0.5 })
        else if (e.e === 'damp' && e.who === s.you) sound.play('leaf', { volume: 0.2, rate: 1.8 })
        else if (e.e === 'stop') {
          if (e.who === s.you) {
            stoppedAt = { x: e.x, y: e.y, t: clock }
            message = `Your thread stopped, ${e.len} cells long.`
          }
          sound.play('leaf', { volume: e.who === s.you ? 0.35 : 0.1, rate: 0.7 })
        } else if (e.e === 'over' && e.scores?.[s.you] != null) {
          lastScore = e.scores[s.you]
          const won = e.winner === s.you
          message = won ? `Yours was the last thread growing: ${lastScore - 20} cells, and the round.` : `${e.winner ? 'Another thread grew on longer.' : 'Every thread stopped at once.'} Yours lit ${lastScore} cells.`
          finish({ score: lastScore, keepsake: { cells: lastScore, won }, message })
        }
      }
      if (was !== 'countdown' && s.phase === 'countdown') {
        mine = null
        stoppedAt = null
        message = ''
      }
    })
    log.open()
    sound.loop('night', { volume: 0.2 })

    const me = () => state?.threads.find((t) => t.id === state.you) ?? null
    const playing = () => state?.role === 'player' && me()?.alive && (state.phase === 'countdown' || state.phase === 'growing')

    function turn(dir) {
      const t = me()
      if (!t || !playing()) return
      const from = mine && clock - mine.at < 0.3 ? mine.dir : t.dir
      if (dir === from || dir === OPPOSITE[from]) return
      mine = { dir, at: clock }
      log.turn(dir)
    }

    /** The pale thread: through empty wood, toward yours, stopping a cell short. */
    function startHaunt() {
      const t = me()
      if (!t) return
      const far = [[0, 0], [COLS - 1, 0], [0, ROWS - 1], [COLS - 1, ROWS - 1]].sort((a, b) => Math.hypot(b[0] - t.x, b[1] - t.y) - Math.hypot(a[0] - t.x, a[1] - t.y))[0]
      haunt = { cells: [far], t: 0, done: false, fade: 0 }
    }

    function growHaunt(dt) {
      const h = haunt
      if (!h) return
      if (h.done) {
        h.fade += dt
        if (h.fade > 2.5) haunt = null
        return
      }
      h.t += dt
      if (h.t < 0.32) return
      h.t = 0
      const t = me()
      const [x, y] = h.cells[h.cells.length - 1]
      const options = Object.values(DIRS)
        .map(([dx, dy]) => [x + dx, y + dy])
        .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && state.grid[ny * COLS + nx] === '.' && !h.cells.some(([cx, cy]) => cx === nx && cy === ny))
      if (!options.length || !t) return void (h.done = true)
      options.sort((a, b) => Math.hypot(a[0] - t.x, a[1] - t.y) - Math.hypot(b[0] - t.x, b[1] - t.y))
      const next = options[0]
      // it stops just short of yours
      const nearYours = Object.values(DIRS).some(([dx, dy]) => state.grid[(next[1] + dy) * COLS + next[0] + dx] === String(t.i))
      h.cells.push(next)
      if (nearYours || h.cells.length > 40) h.done = true
    }

    return {
      update(dt, input) {
        clock += dt
        log.tick?.(dt)
        for (const d of ['up', 'down', 'left', 'right']) if (input.taps.has(d)) turn(d)
        const tap = input.pressed && input.pointer && !input.taps.has('button') ? input.pointer : null
        const t = me()
        if (tap && t) {
          // a tap to the side of the tip turns that way
          const dx = tap.x - (cellX(t.x) + 2)
          const dy = tap.y - (cellY(t.y) + 2)
          turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
        }
        if (!haunted && state?.phase === 'growing' && t?.alive && t.len > 30 && Math.random() < dt / 20) {
          haunted = true
          startHaunt()
        }
        if (haunt && state) growHaunt(dt)
      },

      draw(g, time) {
        g.drawImage(wood, 0, 0)
        if (!state) return
        const grid = state.grid
        const byIndex = new Map(state.threads.map((t) => [t.i, t]))
        const you = me()
        // the glowing wood lights the rot around it a little (a soft halo, under everything)
        for (let y = 0; y < ROWS; y += 1) {
          for (let x = 0; x < COLS; x += 1) {
            const c = grid[y * COLS + x]
            if (c < '0' || c > '9') continue
            const t = byIndex.get(Number(c))
            g.fillStyle = t && !t.wisp ? 'rgba(120,240,160,0.10)' : 'rgba(170,200,190,0.07)'
            g.fillRect(cellX(x) - 2, cellY(y) - 2, CELL + 4, CELL + 4)
          }
        }
        // the log: knots, damp patches, and the glowing wood
        for (let y = 0; y < ROWS; y += 1) {
          for (let x = 0; x < COLS; x += 1) {
            const c = grid[y * COLS + x]
            const X = cellX(x)
            const Y = cellY(y)
            if (c === 'k') {
              px(g, X, Y, '#3a2c20', CELL, CELL)
              px(g, X + 1, Y + 1, '#120c08', 2, 2)
            } else if (c === 'd') {
              px(g, X, Y, '#16202a', CELL, CELL)
              if (Math.floor(time * 2 + x + y) % 3 === 0) px(g, X + 1, Y + 1, '#4a6a7a')
            } else if (c >= '0' && c <= '9') {
              const t = byIndex.get(Number(c))
              const hue = !t || t.wisp ? WISP : HUES[t.i % HUES.length]
              const yours = t && you && t.id === you.id
              const dim = t && !t.alive ? 0.45 : 0.75
              g.globalAlpha = yours ? 1 : dim
              px(g, X, Y, hue, CELL, CELL)
              px(g, X + 1, Y + 1, '#f4fff0', 1, 1)
              g.globalAlpha = 1
            }
          }
        }
        // the growing tips
        for (const t of state.threads) {
          if (!t.alive) continue
          const hue = t.wisp ? WISP : HUES[t.i % HUES.length]
          const yours = you && t.id === you.id
          glow(g, cellX(t.x) + 2, cellY(t.y) + 2, yours ? 7 : 5, yours ? [190, 255, 200] : [150, 220, 180], yours ? 0.55 : 0.3)
          px(g, cellX(t.x), cellY(t.y), yours ? '#ffffff' : hue, CELL, CELL)
          if (yours && playing()) {
            // which way you're turning
            const d = mine && clock - mine.at < 0.3 ? mine.dir : t.dir
            const [dx, dy] = DIRS[d]
            px(g, cellX(t.x) + 1 + dx * 4, cellY(t.y) + 1 + dy * 4, 'rgba(255,255,255,0.6)', 2, 2)
          }
        }
        if (stoppedAt && clock - stoppedAt.t < 1) px(g, cellX(stoppedAt.x), cellY(stoppedAt.y), `rgba(255,220,200,${(1 - (clock - stoppedAt.t)).toFixed(2)})`, CELL, CELL)
        // the pale thread
        if (haunt) {
          const a = haunt.done ? clamp(1 - haunt.fade / 2.5, 0, 1) * 0.5 : 0.5
          for (const [x, y] of haunt.cells) px(g, cellX(x) + 1, cellY(y) + 1, `rgba(226,230,240,${a.toFixed(2)})`, 2, 2)
        }
        // the countdown, and who's growing
        if (state.phase === 'countdown') {
          const n = Math.max(1, Math.ceil(state.timer))
          for (let k = 0; k < n; k += 1) px(g, W / 2 - 6 + k * 5, 6, '#8af0a8', 3, 3)
        }
        state.threads.forEach((t, k) => {
          const hue = t.wisp ? WISP : HUES[t.i % HUES.length]
          px(g, 4 + k * 6, 6, t.alive ? hue : '#2a3028', 4, 4)
          if (you && t.id === you.id) px(g, 4 + k * 6, 11, '#ffffff', 4, 1)
        })
      },

      status: () => {
        const t = me()
        let text
        if (!state) text = 'Coming to the log…'
        else if (state.role === 'watcher') text = 'Watching: you’ll grow in the next round.'
        else if (state.phase === 'countdown') text = `The log stirs in ${Math.max(1, Math.ceil(state.timer))}…`
        else if (state.phase === 'over') text = message || 'Another round in a moment.'
        else if (t && !t.alive) text = `${message} ${state.threads.filter((o) => o.alive).length} still growing.`
        else text = `${t?.len ?? 0} cells lit · ${state.threads.filter((o) => o.alive).length} threads growing`
        return { score: t?.len ?? lastScore, over: false, message: text }
      },
      restart() {},
      get debug() {
        return { state, mine, haunt }
      },
      dispose() {
        log.close()
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: a log, with a thread of foxfire along it as long as your best (and a mark if it won). */
  drawKeepsake(g, { cells = null, won = false, touches = null }, w, h) {
    g.fillStyle = '#2a2018'
    g.fillRect(4, h / 2 - 8, w - 8, 16)
    g.fillStyle = '#140e0a'
    g.fillRect(6, h / 2 - 6, w - 12, 12)
    const n = cells ?? Math.max(1, 30 - (touches ?? 20))
    g.fillStyle = '#8af0a8'
    let x = 8
    let y = h / 2
    for (let k = 0; k < Math.min(n, 120); k += 1) {
      g.fillRect(x, y, 1, 1)
      x += 1
      if (x > w - 9) {
        x = 8
        y += 2
      }
      if (k % 9 === 4) y += k % 18 === 4 ? -2 : 2
      y = Math.max(h / 2 - 5, Math.min(h / 2 + 5, y))
    }
    if (won) {
      g.fillStyle = '#ffffff'
      g.fillRect(w - 10, h / 2 - 3, 2, 2)
    }
  },
}
