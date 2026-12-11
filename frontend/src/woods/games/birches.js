/**
 * Seven Birches (The Birch Ring). A pale thing slips behind one of the birches. Then the shadows
 * move round the ring, and the birches seem to change places. Which one is it behind? Keep watching,
 * and point. Each time, the shadows move faster, and longer.
 *
 * The haunting: sometimes, for a moment, there are eight birches.
 */
import { banded, clamp, glow, note, paint, px } from './kit.js'

const W = 160
const H = 120
const N = 7
const slotX = (k) => 20 + k * 20
const BASE = 100

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y > BASE) return banded([[0, '#1a2016'], [1, '#0e120c']], (y - BASE) / 20, x, y)
    return banded([[0, '#0c0e16'], [1, '#1e2228']], y / BASE, x, y, { spread: 0.08 })
  })
}

export const SEVEN_BIRCHES = {
  id: 'birches',
  title: 'Seven Birches',
  size: [W, H],
  controls: 'dirs',
  help: 'Watch where the pale thing hides · then ← → and Space (or tap a birch) to point',
  fieldNote: 'Birch bark is white with betulin, which reflects the sun and keeps the trunk from overheating in winter.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.25 })

    function newRound() {
      s.slots = Array.from({ length: N }, (_, k) => k) // slots[tree] = where it stands
      s.hidden = Math.floor(rng() * N) // which tree it's behind
      s.phase = 'hide'
      s.t = 0
      s.swaps = []
      const count = 3 + s.streak * 2
      const dur = Math.max(0.22, 0.6 - s.streak * 0.04)
      for (let k = 0; k < count; k += 1) {
        const a = Math.floor(rng() * N)
        let b = Math.floor(rng() * (N - 1))
        if (b >= a) b += 1
        s.swaps.push({ a, b, at: 1.6 + k * dur, dur })
      }
      s.eighth = rng() < 0.2 ? 1.6 + rng() * count * dur : -1
      s.pick = 3
      s.wrongAt = null
      s.message = 'Watch.'
    }

    function reset() {
      s = { streak: 0, over: false, message: 'Watch.', wrongAt: null }
      newRound()
    }
    reset()

    /** Where tree k stands now, mid-swap or not. */
    function treeX(k) {
      for (const sw of s.swaps) {
        if (s.t < sw.at || s.t > sw.at + sw.dur || (sw.a !== k && sw.b !== k)) continue
        const u = (s.t - sw.at) / sw.dur
        const from = slotX(sw.from?.[k] ?? s.slots[k])
        const to = slotX(sw.to?.[k] ?? s.slots[k])
        return from + (to - from) * (0.5 - Math.cos(u * Math.PI) / 2)
      }
      return slotX(s.slots[k])
    }

    function choose(slot) {
      const tree = s.slots.indexOf(slot)
      s.phase = 'reveal'
      s.t = 0
      if (tree === s.hidden) {
        s.streak += 1
        s.message = 'There it is.'
        sound.chime(note(s.streak + 2), { volume: 0.05, duration: 0.6 })
      } else {
        s.message = 'Not that one.'
        s.wrongAt = slot
        sound.play('leaf', { volume: 0.25, rate: 0.6 })
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (s.phase === 'hide') {
          // the swaps play out one after another
          for (const sw of s.swaps) {
            if (!sw.started && s.t >= sw.at) {
              sw.started = true
              sw.from = { [sw.a]: s.slots[sw.a], [sw.b]: s.slots[sw.b] }
              sw.to = { [sw.a]: s.slots[sw.b], [sw.b]: s.slots[sw.a] }
              sound.play('leaf', { volume: 0.06, rate: 1.4 })
            }
            if (sw.started && !sw.done && s.t >= sw.at + sw.dur) {
              sw.done = true
              ;[s.slots[sw.a], s.slots[sw.b]] = [sw.to[sw.a], sw.to[sw.b]]
            }
          }
          const last = s.swaps[s.swaps.length - 1]
          if (s.t > last.at + last.dur + 0.2) {
            s.phase = 'choose'
            s.message = 'Which birch is it behind?'
          }
          return
        }
        if (s.phase === 'choose') {
          if (input.taps.has('left')) s.pick = clamp(s.pick - 1, 0, N - 1)
          if (input.taps.has('right')) s.pick = clamp(s.pick + 1, 0, N - 1)
          if (input.pressed) {
            if (input.pointer && !input.taps.has('button')) s.pick = clamp(Math.round((input.pointer.x - 20) / 20), 0, N - 1)
            choose(s.pick)
          }
          return
        }
        if (s.phase === 'reveal' && s.t > 1.6) {
          if (s.wrongAt != null) {
            s.over = true
            finish({ score: s.streak, keepsake: { streak: s.streak }, message: `${s.streak} right in a row.` })
          } else newRound()
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const thing = (x, alpha) => {
          g.globalAlpha = alpha
          px(g, x + 3, BASE - 14, '#e8ecf4', 3, 10)
          px(g, x + 3, BASE - 16, '#f4f6fa', 2, 2)
          g.globalAlpha = 1
        }
        // the pale thing, slipping behind its birch at the start, and peeking out at the end
        const hx = treeX(s.hidden)
        if (s.phase === 'hide' && s.t < 1.4) thing(hx + 8 - Math.min(1, s.t) * 8, 1 - Math.max(0, s.t - 1) * 2)
        for (let k = 0; k < N; k += 1) {
          const x = Math.round(treeX(k))
          px(g, x - 2, 14, '#e8e4dc', 5, BASE - 14)
          for (let y = 18; y < BASE; y += 7) px(g, x - 2 + ((y * 3) % 4), y, '#2a2a2a', 2, 1) // the dark marks on the bark
        }
        if (s.eighth > 0 && s.t > s.eighth && s.t < s.eighth + 0.35) px(g, 150, 14, '#e8e4dc', 5, BASE - 14) // eight, for a moment
        // the shadows moving round the ring
        if (s.phase === 'hide' && s.t > 1.5) for (let k = 0; k < 5; k += 1) px(g, ((time * 60 + k * 37) % (W + 40)) - 20, 14, 'rgba(0,0,0,0.25)', 10, BASE - 14)
        if (s.phase === 'reveal') {
          thing(slotX(s.slots[s.hidden]) - 6, Math.min(1, s.t * 2))
          glow(g, slotX(s.slots[s.hidden]), BASE - 10, 12, [230, 236, 250], 0.3)
          if (s.wrongAt != null) px(g, slotX(s.wrongAt) - 3, BASE + 4, '#c05040', 7, 2)
        }
        if (s.phase === 'choose') {
          const x = slotX(s.pick)
          px(g, x - 3, BASE + 4, '#e8e0c8', 7, 2)
          px(g, x - 1, BASE + 7, '#e8e0c8', 3, 1)
        }
        for (let k = 0; k < Math.min(30, s.streak); k += 1) px(g, 4 + k * 4, 4, '#e8e4dc', 2, 3)
      },

      status: () => ({ score: s.streak, over: s.over, message: s.message }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: your longest run of right guesses. */
  drawKeepsake(g, { streak = 0 }, w, h) {
    for (let k = 0; k < N; k += 1) {
      g.fillStyle = '#e8e4dc'
      g.fillRect(6 + k * 9, 6, 3, h - 16)
    }
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(String(streak), 6, h - 3)
  },
}
