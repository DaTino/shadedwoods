/**
 * The Rubbing (The Standing Stone). The runes on the stone are almost worn away. Lay paper over them
 * and trace each one with a steady hand before the moonlight moves off it: stay on the line, and
 * don't lift. Each stone has more runes, and fainter.
 *
 * The haunting: the last rune you trace on a stone is, sometimes, one you've never seen before.
 */
import { banded, clamp, glow, note, paint, px } from './kit.js'

const W = 160
const H = 120
const BOX = { x: 58, y: 34, s: 44 }
// runes, each one stroke (retracing allowed), in a unit square
export const RUNES = [
  [[0.3, 1], [0.3, 0], [0.75, 0.25]],
  [[0.2, 1], [0.5, 0], [0.8, 1]],
  [[0.3, 0], [0.3, 1], [0.7, 0.6], [0.3, 0.35]],
  [[0.5, 1], [0.5, 0.3], [0.2, 0], [0.5, 0.3], [0.8, 0]],
  [[0.2, 0], [0.8, 1], [0.8, 0], [0.2, 1]],
  [[0.3, 1], [0.3, 0], [0.7, 0.5], [0.3, 1]],
  [[0.7, 0], [0.3, 0.5], [0.7, 1]],
  [[0.2, 0.2], [0.5, 0], [0.8, 0.2], [0.5, 0.5], [0.5, 1]],
  [[0.25, 1], [0.25, 0], [0.75, 1], [0.75, 0]],
  [[0.5, 0], [0.5, 1], [0.2, 0.7], [0.8, 0.4]],
]
const STRANGE = [[0.5, 0.5], [0.6, 0.45], [0.6, 0.6], [0.4, 0.65], [0.3, 0.45], [0.45, 0.25], [0.75, 0.3], [0.8, 0.6], [0.6, 0.85], [0.25, 0.8]]

/** A rune's line, as points about a pixel apart, on the stone. */
function samples(rune) {
  const pts = []
  for (let k = 0; k < rune.length - 1; k += 1) {
    const [ax, ay] = rune[k]
    const [bx, by] = rune[k + 1]
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) * BOX.s)
    for (let i = 0; i < n; i += 1) pts.push({ x: BOX.x + (ax + ((bx - ax) * i) / n) * BOX.s, y: BOX.y + (ay + ((by - ay) * i) / n) * BOX.s, got: false })
  }
  const [lx, ly] = rune[rune.length - 1]
  pts.push({ x: BOX.x + lx * BOX.s, y: BOX.y + ly * BOX.s, got: false })
  return pts
}

function backdrop() {
  return paint(W, H, (x, y) => {
    const edge = 26 + Math.abs(Math.sin(y * 0.05)) * 4
    if (x < edge || x > W - edge) return banded([[0, '#0a0c10'], [1, '#12161c']], y / H, x, y)
    if ((x * 7 + y * 13) % 29 === 0) return [70, 96, 58] // moss
    return banded([[0, '#4a4a50'], [1, '#34343a']], (x - edge) / (W - 2 * edge), x, y, { spread: 0.14 })
  })
}

export const THE_RUBBING = {
  id: 'rubbing',
  title: 'The Rubbing',
  size: [W, H],
  controls: 'dirs',
  help: 'Hold Space (or press and drag) to rub, ↑ ↓ ← → to move · stay on the line · don’t lift until it’s done',
  fieldNote: 'Some lichens grow less than a millimetre a year, and live for centuries.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    function newStone(n) {
      const count = 2 + n
      const order = Array.from({ length: count }, () => Math.floor(rng() * RUNES.length))
      return { n, runes: order, strange: rng() < 0.5, i: 0 }
    }

    function startRune() {
      const st = s.stone
      const last = st.i === st.runes.length - 1
      const shape = last && st.strange ? STRANGE : RUNES[st.runes[st.i]]
      s.rune = { shape, pts: samples(shape), strange: last && st.strange, t: 0, limit: Math.max(5, 10 - st.n * 1.2), off: 0, started: false, faint: Math.max(0.22, 0.6 - st.n * 0.1) }
    }

    function reset() {
      s = { stone: newStone(0), rune: null, pen: { x: BOX.x - 8, y: BOX.y + BOX.s / 2 }, down: false, score: 0, traced: [], over: false, message: '', flash: 0 }
      startRune()
    }
    reset()

    function fail(why) {
      s.over = true
      s.message = why
      sound.play('leaf', { volume: 0.3, rate: 0.6 })
      finish({ score: s.score, keepsake: { runes: s.traced.slice(-12) }, message: `${why} ${s.traced.length} rune${s.traced.length === 1 ? '' : 's'} rubbed.` })
    }

    function done() {
      const r = s.rune
      const got = r.pts.filter((p) => p.got).length / r.pts.length
      s.score += Math.round(got * 100 + Math.max(0, r.limit - r.t) * 5)
      s.traced.push(r.strange ? -1 : s.stone.runes[s.stone.i])
      s.message = r.strange ? 'You’ve never seen this one before.' : ''
      s.flash = 0.6
      sound.chime(note(s.traced.length + 2), { volume: 0.05, duration: 0.6 })
      s.stone.i += 1
      if (s.stone.i >= s.stone.runes.length) s.stone = newStone(s.stone.n + 1)
      s.down = false
      startRune()
    }

    return {
      update(dt, input) {
        if (s.over) return
        const r = s.rune
        r.t += dt
        s.flash = Math.max(0, s.flash - dt)
        if (r.t > r.limit) return fail('The moonlight moved off the stone.')
        const pen = s.pen
        if (input.pointer?.active && input.held) {
          pen.x = input.pointer.x
          pen.y = input.pointer.y
        }
        pen.x = clamp(pen.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 34 * dt, 0, W)
        pen.y = clamp(pen.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 34 * dt, 0, H)
        const wasDown = s.down
        s.down = input.held
        if (wasDown && !s.down && r.started) return fail('You lifted the charcoal.')
        if (!s.down) return
        let near = Infinity
        for (const p of r.pts) {
          const d = Math.hypot(p.x - pen.x, p.y - pen.y)
          near = Math.min(near, d)
          if (d < 2.6 && !p.got) {
            p.got = true
            r.started = true
          }
        }
        if (near > 4) {
          r.off += dt
          if (r.off > 0.35 && r.started) return fail('Your hand slipped off the line.')
        } else r.off = 0
        if (r.pts.filter((p) => p.got).length / r.pts.length >= 0.88) done()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const r = s.rune
        // the moonlight on the stone, moving off as the time goes
        const u = r.t / r.limit
        glow(g, 80 + u * 70, 58 - u * 10, 40, [200, 210, 240], 0.35 * (1 - u * 0.6))
        // the paper
        px(g, BOX.x - 8, BOX.y - 8, 'rgba(236,228,206,0.82)', BOX.s + 16, BOX.s + 16)
        // the worn rune beneath, faint; and what you've rubbed of it
        for (const p of r.pts) px(g, p.x, p.y, p.got ? '#1a1a1e' : `rgba(90,90,100,${(r.faint * (1 - u * 0.5)).toFixed(2)})`, p.got ? 2 : 1, p.got ? 2 : 1)
        if (s.flash > 0) glow(g, 80, 56, 30, [255, 250, 220], s.flash * 0.5)
        // the charcoal
        const pen = s.pen
        px(g, pen.x - 1, pen.y - 1, s.down ? '#000000' : '#5a5040', 3, 3)
        if (!s.down) px(g, pen.x, pen.y - 4 - Math.round(Math.sin(time * 4)), '#5a5040', 1, 2)
        // how many runes on this stone
        for (let k = 0; k < s.stone.runes.length; k += 1) px(g, 4 + k * 5, 4, k < s.stone.i ? '#e8e0c8' : '#3a3a40', 3, 3)
      },

      status: () => ({ score: s.score, over: s.over, message: s.over ? s.message : s.message || `Stone ${s.stone.n + 1} · rune ${s.stone.i + 1} of ${s.stone.runes.length}` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: your rubbing. */
  drawKeepsake(g, { runes = [] }, w, h) {
    g.fillStyle = '#ece4ce'
    g.fillRect(2, 2, w - 4, h - 4)
    g.fillStyle = '#1a1a1e'
    runes.slice(0, 8).forEach((k, i) => {
      const shape = k < 0 ? STRANGE : RUNES[k]
      const ox = 5 + (i % 4) * 16
      const oy = 6 + Math.floor(i / 4) * 20
      for (let j = 0; j < shape.length - 1; j += 1) {
        for (let t = 0; t <= 1; t += 0.1) g.fillRect(ox + (shape[j][0] + (shape[j + 1][0] - shape[j][0]) * t) * 12, oy + (shape[j][1] + (shape[j + 1][1] - shape[j][1]) * t) * 14, 1, 1)
      }
    })
  },
}
