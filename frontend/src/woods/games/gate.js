/**
 * Through the Gate (The Gate to Nowhere). Look through the arch and the woods on the other side are
 * almost the same as on this side. Almost. Spot each difference (a tree that leans the other way, a
 * stone that's moved, a light that shouldn't be lit) before dusk falls. The differences get smaller,
 * and there are more of them.
 *
 * The haunting: one difference is a figure standing on the other side, just where you're standing.
 * Look straight through again and it's gone.
 */
import { banded, clamp, glow, note, paint, px } from './kit.js'

const W = 160
const H = 120
const HALF = 76 // each scene's width
const RIGHT = 84 // where the other side starts
const TIME = 50

/** A scene of the woods: [{type, x, y, ...}], in a HALF-wide frame. */
function makeScene(rng) {
  const items = []
  for (let k = 0; k < 4; k += 1) items.push({ type: 'tree', x: 8 + k * 18 + rng() * 6, y: 96, h: 50 + rng() * 25, lean: (rng() < 0.5 ? -1 : 1) * (0.4 + rng() * 0.6) })
  for (let k = 0; k < 3; k += 1) items.push({ type: 'stone', x: 6 + rng() * 62, y: 92 + rng() * 10, w: 4 + Math.round(rng() * 4) })
  items.push({ type: 'lantern', x: 10 + rng() * 56, y: 70 + rng() * 10, lit: rng() < 0.5 })
  for (let k = 0; k < 3; k += 1) items.push({ type: 'cap', x: 6 + rng() * 64, y: 100 + rng() * 6, color: rng() < 0.5 ? '#c84a3a' : '#d8c8a0' })
  items.push({ type: 'bird', x: 14 + rng() * 48, y: 40 + rng() * 20, here: true })
  for (let k = 0; k < 2; k += 1) items.push({ type: 'flower', x: 6 + rng() * 64, y: 98 + rng() * 8, here: true, color: '#c8b8f0' })
  return items
}

/** The other side: the same, with `count` small changes. Returns {items, diffs: [{x, y}]}. */
function otherSide(scene, count, subtle, rng) {
  const items = scene.map((it) => ({ ...it }))
  const diffs = []
  const pool = items.map((it, i) => i).sort(() => rng() - 0.5)
  for (const i of pool) {
    if (diffs.length >= count) break
    const it = items[i]
    if (it.type === 'tree') it.lean = -it.lean
    else if (it.type === 'stone') it.x = clamp(it.x + (rng() < 0.5 ? -1 : 1) * (subtle ? 4 : 8), 4, HALF - 6)
    else if (it.type === 'lantern') it.lit = !it.lit
    else if (it.type === 'cap') it.color = it.color === '#c84a3a' ? '#d8c8a0' : '#c84a3a'
    else it.here = false
    diffs.push({ x: it.type === 'tree' ? it.x + it.lean * 10 : it.x, y: it.type === 'tree' ? it.y - it.h * 0.6 : it.y, found: false })
  }
  return { items, diffs }
}

function drawScene(g, items, ox, time) {
  for (const it of items) {
    const x = ox + it.x
    if (it.type === 'tree') {
      for (let k = 0; k < it.h; k += 1) px(g, x + it.lean * (k / it.h) * 16, it.y - k, '#2a2a30', 2, 1)
      for (let k = 0; k < 10; k += 1) px(g, x + it.lean * 16 - 5 + ((k * 7) % 11), it.y - it.h - 4 + ((k * 5) % 7), '#1a2a22', 3, 2)
    } else if (it.type === 'stone') px(g, x - it.w / 2, it.y - 2, '#5a5a60', it.w, 3)
    else if (it.type === 'lantern') {
      px(g, x, it.y, '#3a3230', 1, 96 - it.y)
      px(g, x - 1, it.y - 3, it.lit ? '#ffd27a' : '#3a3230', 3, 3)
      if (it.lit) glow(g, x, it.y - 2, 8, [255, 200, 120], 0.7 + Math.sin(time * 9) * 0.05)
    } else if (it.type === 'cap') {
      px(g, x, it.y - 2, '#d8d0c0', 1, 2)
      px(g, x - 1, it.y - 3, it.color, 3, 1)
    } else if (it.type === 'bird' && it.here) {
      px(g, x - 1, it.y, '#14141a', 3, 2)
      px(g, x + 1, it.y - 1, '#14141a')
    } else if (it.type === 'flower' && it.here) px(g, x, it.y - 1, it.color)
  }
}

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y > 96) return banded([[0, '#1e1c16'], [1, '#121008']], (y - 96) / 24, x, y)
    return banded([[0, '#1a1e2c'], [1, '#2a3038']], y / 96, x, y, { spread: 0.08 })
  })
}

export const THROUGH_THE_GATE = {
  id: 'gate',
  title: 'Through the Gate',
  size: [W, H],
  controls: 'dirs',
  help: 'Tap each difference on the other side of the arch (or move with the arrows and press Space) · wrong guesses cost daylight',
  fieldNote: 'A stone arch needs no mortar: each stone leans on the next, and the keystone locks them.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    function newScene(n) {
      const here = makeScene(rng)
      const count = Math.min(7, 3 + n)
      const there = otherSide(here, count, n >= 2, rng)
      const figure = rng() < 0.4 && n > 0 ? { x: HALF / 2, y: 104, gone: false } : null
      return { n, here, there, figure, t: 0 }
    }

    function reset() {
      s = { scene: newScene(0), cursor: { x: RIGHT + HALF / 2, y: 70 }, score: 0, found: 0, left: TIME, marks: [], misses: [], over: false, message: '' }
    }
    reset()

    function guess(x, y) {
      const sc = s.scene
      const lx = x >= RIGHT ? x - RIGHT : x // either side will do
      if (sc.figure && !sc.figure.gone && Math.abs(lx - sc.figure.x) < 5 && y > 88) {
        sc.figure.gone = true // look straight through again: it's gone
        s.message = 'There was someone there. Wasn’t there?'
        return
      }
      const d = sc.there.diffs.find((df) => !df.found && Math.hypot(df.x - lx, df.y - y) < 8)
      if (d) {
        d.found = true
        s.found += 1
        s.score += 20
        sound.chime(note(s.found % 10), { volume: 0.05, duration: 0.4 })
        if (sc.there.diffs.every((df) => df.found)) {
          s.score += Math.round(s.left)
          s.left = Math.min(TIME, s.left + 20)
          s.scene = newScene(sc.n + 1)
          s.message = 'Another view through the arch.'
          ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + 3), { volume: 0.05, delay: i * 0.1 }))
        }
      } else {
        s.left -= 3
        s.misses.push({ x, y, t: 0.5 })
        sound.play('leaf', { volume: 0.15, rate: 0.6 })
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.left -= dt
        s.scene.t += dt
        if (s.left <= 0) {
          s.over = true
          finish({ score: s.score, keepsake: { found: s.found }, message: `Dusk fell. ${s.found} differences found.` })
          return
        }
        const c = s.cursor
        c.x = clamp(c.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 60 * dt, 0, W)
        c.y = clamp(c.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 60 * dt, 0, H)
        if (input.pressed) {
          if (input.pointer && !input.taps.has('button')) {
            c.x = input.pointer.x
            c.y = input.pointer.y
          }
          guess(c.x, c.y)
        }
        s.misses = s.misses.filter((m) => (m.t -= dt) > 0)
        if (s.scene.figure && !s.scene.figure.gone && s.scene.t > 8) s.scene.figure.gone = true
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const sc = s.scene
        drawScene(g, sc.here, 0, time)
        drawScene(g, sc.there.items, RIGHT, time)
        if (sc.figure && !sc.figure.gone) {
          // on the other side, just where you're standing
          px(g, RIGHT + sc.figure.x - 1, sc.figure.y - 10, '#c8c4d0', 3, 8)
          px(g, RIGHT + sc.figure.x - 1, sc.figure.y - 11, '#dcd8e4', 2, 1)
        }
        // the arch between, framing the other side
        px(g, HALF, 0, '#4a4844', RIGHT - HALF, H)
        for (let y = 0; y < 14; y += 1) px(g, RIGHT, y, '#4a4844', HALF, 1)
        px(g, RIGHT, 0, '#5a5854', 2, H)
        px(g, W - 2, 0, '#5a5854', 2, H)
        px(g, RIGHT + HALF / 2 - 3, 12, '#6a6864', 6, 4) // the keystone
        for (const d of sc.there.diffs) {
          if (!d.found) continue
          for (let a = 0; a < 6.28; a += 0.5) {
            px(g, RIGHT + d.x + Math.cos(a) * 5, d.y + Math.sin(a) * 5, '#f0e0a0')
            px(g, d.x + Math.cos(a) * 5, d.y + Math.sin(a) * 5, 'rgba(240,224,160,0.5)')
          }
        }
        for (const m of s.misses) px(g, m.x - 1, m.y - 1, '#c05040', 3, 3)
        const c = s.cursor
        px(g, c.x - 3, c.y, '#e8e0c8', 2, 1)
        px(g, c.x + 2, c.y, '#e8e0c8', 2, 1)
        px(g, c.x, c.y - 3, '#e8e0c8', 1, 2)
        px(g, c.x, c.y + 2, '#e8e0c8', 1, 2)
        px(g, 4, 4, '#1a1a20', 40, 2)
        px(g, 4, 4, '#e8d8a0', Math.round(40 * clamp(s.left / TIME, 0, 1)), 2)
        const leftToFind = sc.there.diffs.filter((d) => !d.found).length
        for (let k = 0; k < leftToFind; k += 1) px(g, W - 8 - k * 5, 4, '#e8d8a0', 3, 3)
      },

      status: () => ({ score: s.score, over: s.over, message: s.message || `${s.scene.there.diffs.filter((d) => !d.found).length} differences left` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the differences you found, sketched in pairs. */
  drawKeepsake(g, { found = 0 }) {
    for (let k = 0; k < Math.min(12, found); k += 1) {
      const x = 4 + (k % 6) * 11
      const y = 8 + Math.floor(k / 6) * 18
      g.fillStyle = '#3a2414'
      g.fillRect(x, y, 1, 8)
      g.fillRect(x + 4, y, 1, 8)
      g.fillRect(x + 1, y + (k % 2 ? 1 : 5), 3, 1)
    }
  },
}
