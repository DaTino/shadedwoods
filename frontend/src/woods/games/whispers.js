/**
 * Whispers (Whispering Beeches). The beeches whisper a pattern: the leaves rustle in one tree after
 * another, each with its own soft note. Repeat it, tree by tree. It grows a tree longer each time,
 * and quicker, and sometimes two trees whisper at once (press both together).
 *
 * The haunting: once, the beeches whisper back the last pattern you got wrong, perfectly.
 */
import { banded, clamp, glow, note, paint, px } from './kit.js'

const W = 160
const H = 120
const TREES = [
  { dir: 'up', x: 80, y: 30, step: 0 },
  { dir: 'right', x: 132, y: 66, step: 2 },
  { dir: 'down', x: 80, y: 104, step: 4 },
  { dir: 'left', x: 28, y: 66, step: 7 },
]
const TOGETHER = 0.35 // seconds: two presses this close are one, for a pair

function backdrop() {
  return paint(W, H, (x, y) => {
    const d = Math.hypot(x - 80, (y - 66) * 1.3)
    return banded([[0, '#2a2620'], [1, '#141210']], clamp(d / 90, 0, 1), x, y, { spread: 0.1 })
  })
}

export const WHISPERS = {
  id: 'whispers',
  title: 'Whispers',
  size: [W, H],
  controls: 'dirs',
  help: '↑ ↓ ← → (or tap a beech) to whisper the pattern back · two at once: press both together',
  fieldNote: 'Nobody is quite sure why young beeches keep their dead leaves all winter.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    function addStep(pattern) {
      const a = Math.floor(rng() * 4)
      if (pattern.length >= 5 && rng() < 0.22) {
        let b = Math.floor(rng() * 3)
        if (b >= a) b += 1
        pattern.push([a, b])
      } else pattern.push([a])
    }

    function reset() {
      s = { pattern: [], phase: 'show', i: 0, t: -0.8, lit: [], got: 0, pending: null, idle: 0, score: 0, over: false, wrong: null, haunt: rng() < 0.5, message: '' }
      addStep(s.pattern)
      addStep(s.pattern)
    }
    reset()

    const on = () => Math.max(0.2, 0.5 - s.pattern.length * 0.022)

    function whisper(trees, volume = 0.3) {
      for (const k of trees) {
        sound.play('leaf', { volume: volume * 0.6, rate: 0.9 + k * 0.12 })
        sound.chime(note(TREES[k].step), { volume: volume * 0.2, duration: 0.5 })
      }
    }

    function wrong() {
      s.wrong = s.pattern.map((st) => st.slice())
      s.message = 'Not quite.'
      sound.play('leaf', { volume: 0.3, rate: 0.5 })
      if (s.haunt) {
        // the beeches whisper it back, perfectly, slowly
        s.phase = 'haunt'
        s.i = 0
        s.t = -1.2
        s.haunt = false
      } else end()
    }

    function end() {
      s.over = true
      s.phase = 'over'
      finish({ score: s.score, keepsake: { length: s.score }, message: s.score ? `You whispered back ${s.score} in a row.` : 'The beeches fell quiet.' })
    }

    function step(dt, slow = 1) {
      // play the pattern: each step lit for a moment, then a gap
      s.t += dt
      const dur = on() * slow
      if (s.t < 0) return false
      const k = Math.floor(s.t / (dur * 1.6))
      const within = s.t - k * dur * 1.6 < dur
      if (k >= s.pattern.length) return true
      const now = within ? s.pattern[k] : []
      if (within && s.i !== k + 1) {
        s.i = k + 1
        whisper(now, slow > 1 ? 0.18 : 0.3)
      }
      s.lit = now
      return false
    }

    return {
      update(dt, input) {
        if (s.over) return
        if (s.phase === 'show') {
          if (step(dt)) {
            s.phase = 'repeat'
            s.lit = []
            s.got = 0
            s.idle = 0
            s.pending = null
          }
          return
        }
        if (s.phase === 'haunt') {
          if (step(dt, 1.8)) end()
          return
        }
        // repeat it back
        s.idle += dt
        const pressed = new Set()
        for (const [k, t] of TREES.entries()) if (input.taps.has(t.dir)) pressed.add(k)
        if (input.pressed && input.pointer && !input.taps.has('button')) {
          let best = null
          for (const [k, t] of TREES.entries()) {
            const d = Math.hypot(t.x - input.pointer.x, t.y - 8 - input.pointer.y)
            if (d < 22 && (!best || d < best.d)) best = { k, d }
          }
          if (best) pressed.add(best.k)
        }
        if (pressed.size) {
          s.idle = 0
          s.pending ||= { trees: new Set(), t: 0 }
          for (const k of pressed) {
            s.pending.trees.add(k)
            whisper([k], 0.22)
          }
          s.lit = [...s.pending.trees]
        }
        if (s.pending) {
          s.pending.t += dt
          const want = s.pattern[s.got]
          const got = s.pending.trees
          const bad = [...got].some((k) => !want.includes(k))
          if (bad) return wrong()
          if (got.size === want.length) {
            s.pending = null
            s.lit = []
            s.got += 1
            if (s.got >= s.pattern.length) {
              s.score = s.pattern.length
              s.message = ''
              addStep(s.pattern)
              s.phase = 'show'
              s.i = 0
              s.t = -0.9
            }
          } else if (s.pending.t > TOGETHER) return wrong()
        }
        if (s.idle > 5) wrong()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        for (const [k, t] of TREES.entries()) {
          const lit = s.lit.includes(k)
          // a grey trunk, and its pale dead leaves
          px(g, t.x - 1, t.y - 6, '#8a8a8e', 3, 14)
          for (let j = 0; j < 22; j += 1) {
            const a = j * 2.4
            const r = 3 + (j % 5) * 2
            const wob = lit ? Math.round(Math.sin(time * 30 + j) * 1) : 0
            px(g, t.x + Math.cos(a) * r + wob, t.y - 12 + Math.sin(a) * r * 0.6, lit ? '#f0d8a0' : '#a08858', 2, 1)
          }
          if (lit) glow(g, t.x, t.y - 12, 16, [255, 230, 170], 0.35)
        }
        // you, in the middle of the grove
        px(g, 79, 60, '#d8d0c4', 3, 7)
        px(g, 79, 59, '#ece6da', 2, 1)
        // how far along
        for (let k = 0; k < s.pattern.length; k += 1) px(g, 4 + k * 4, 4, k < s.got && s.phase === 'repeat' ? '#f0d8a0' : '#4a4234', 3, 2)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.message || (s.phase === 'show' ? 'Listen…' : s.phase === 'repeat' ? 'Your turn' : s.phase === 'haunt' ? 'The beeches whisper it back…' : ''),
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: your longest pattern, carved as marks in grey bark. */
  drawKeepsake(g, { length = 0 }, w, h) {
    g.fillStyle = '#8a8a8e'
    g.fillRect(w / 2 - 12, 2, 24, h - 4)
    g.fillStyle = '#4a4a50'
    for (let k = 0; k < Math.min(30, length); k += 1) g.fillRect(w / 2 - 9 + (k % 5) * 4, 5 + Math.floor(k / 5) * 6, 1, 4)
  },
}
