/**
 * Keep the Candle (The Little Shrine, at night). The shrine's one candle gutters in the wind. Cup
 * your hands round it: move them to shield the flame from the gusts that come from either side, and
 * shoo the moths before they reach it. Keep it lit as long as you can. The gusts come quicker, and
 * later from both sides at once.
 *
 * The haunting: when it finally goes out, it lights again by itself a moment later.
 */
import { banded, clamp, glow, paint, px, TAU } from './kit.js'

const W = 160
const H = 120
const FLAME = { x: 80, y: 62 }

function backdrop() {
  return paint(W, H, (x, y) => {
    // the shrine's little roof and back, the dark round it
    if (y > 30 && y < 92 && x > 50 && x < 110) return banded([[0, '#2a221c'], [1, '#1a1410']], (y - 30) / 62, x, y)
    if (y >= 26 && y <= 30 && x > 44 && x < 116) return [40, 30, 24]
    return banded([[0, '#06070c'], [1, '#0e0e14']], y / H, x, y)
  })
}

export const KEEP_THE_CANDLE = {
  id: 'candle',
  title: 'Keep the Candle',
  size: [W, H],
  help: '← → move your cupped hands to the side the wind comes from · Space (or tap a moth) to shoo the moths',
  fieldNote: 'A candle flame is hottest at its faint blue edge, not in its bright yellow middle.',
  sounds: ['flame', 'flutter', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.25 })

    function reset() {
      s = { t: 0, hands: 0, strength: 1, gusts: [], next: 2, moths: [], nextMoth: 4, waft: 0, out: false, outT: 0, over: false, relit: false }
    }
    reset()

    function gust(side, power) {
      s.gusts.push({ side, x: side < 0 ? -10 : W + 10, power })
    }

    return {
      update(dt, input) {
        if (s.over) return
        if (s.out) {
          // out, and then, by itself, alight again for a moment
          s.outT += dt
          if (s.outT > 1.3 && !s.relit) {
            s.relit = true
            sound.play('flame', { volume: 0.2 })
          }
          if (s.outT > 3.2) {
            s.over = true
            finish({ score: Math.round(s.t * 10), keepsake: { seconds: Math.round(s.t) }, message: `You kept it lit for ${Math.round(s.t)} seconds.` })
          }
          return
        }
        s.t += dt
        let move = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        if (input.pointer?.active && input.held) move = clamp((input.pointer.x - (FLAME.x + s.hands * 18)) / 8, -1, 1)
        s.hands = clamp(s.hands + move * 4 * dt, -1, 1)
        // gusts
        if ((s.next -= dt) <= 0) {
          const both = s.t > 45 && rng() < 0.3
          const side = rng() < 0.5 ? -1 : 1
          gust(side, both ? 0.22 : 0.38)
          if (both) gust(-side, 0.22)
          s.next = Math.max(1.1, 3.4 - s.t / 30) * (0.7 + rng() * 0.6)
        }
        for (const gst of s.gusts) gst.x += -gst.side * 110 * dt
        s.gusts = s.gusts.filter((gst) => {
          if ((gst.side < 0 && gst.x < FLAME.x - 8) || (gst.side > 0 && gst.x > FLAME.x + 8)) return true
          const shielded = s.hands * gst.side > 0.45
          if (!shielded) {
            s.strength -= gst.power
            sound.play('flame', { volume: 0.25, rate: 0.7 })
          } else sound.play('leaf', { volume: 0.12, rate: 1.4 })
          return false
        })
        // moths
        if ((s.nextMoth -= dt) <= 0) {
          const a = rng() * TAU
          s.moths.push({ x: FLAME.x + Math.cos(a) * 90, y: FLAME.y + Math.sin(a) * 60, shoo: 0 })
          s.nextMoth = Math.max(1.6, 5 - s.t / 25)
        }
        s.waft = Math.max(0, s.waft - dt)
        if (input.pressed) {
          s.waft = 0.3
          sound.play('flutter', { volume: 0.12, rate: 1.8 })
          const at = input.pointer && !input.taps.has('button') ? input.pointer : { x: FLAME.x, y: FLAME.y }
          for (const m of s.moths) if (Math.hypot(m.x - at.x, m.y - at.y) < (at === input.pointer ? 14 : 30)) m.shoo = 1.5
        }
        s.moths = s.moths.filter((m) => {
          const dx = FLAME.x - m.x
          const dy = FLAME.y - m.y
          const d = Math.hypot(dx, dy) || 1
          if (m.shoo > 0) {
            m.shoo -= dt
            m.x -= (dx / d) * 50 * dt
            m.y -= (dy / d) * 50 * dt
            return m.shoo > 0
          }
          m.x += (dx / d) * 16 * dt + Math.sin(s.t * 9 + m.y) * 10 * dt
          m.y += (dy / d) * 16 * dt + Math.cos(s.t * 7 + m.x) * 10 * dt
          if (d < 4) {
            s.strength -= 0.22 // it bumps the flame, and flutters off
            m.shoo = 1.2
            sound.play('hiss', { volume: 0.2 })
          }
          return true
        })
        s.strength = Math.min(1, s.strength + dt * 0.05)
        if (s.strength <= 0) {
          s.out = true
          sound.play('hiss', { volume: 0.4 })
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the candle, burning down as the night goes
        const tall = Math.max(6, 22 - s.t / 12)
        px(g, FLAME.x - 2, FLAME.y + 4, '#e8e0c8', 5, tall)
        px(g, FLAME.x, FLAME.y + 3, '#2a2420', 1, 2)
        const lit = !s.out || (s.relit && s.outT < 3)
        if (lit) {
          const k = s.out ? 0.5 : clamp(s.strength, 0.15, 1)
          const lean = s.gusts.reduce((a, gst) => a + (Math.abs(gst.x - FLAME.x) < 30 ? -gst.side : 0), 0)
          const fh = Math.round(3 + k * 5)
          for (let y = 0; y < fh; y += 1) px(g, FLAME.x + Math.round(lean * (y / fh) * 2 + Math.sin(time * 14 + y) * 0.6), FLAME.y + 2 - y, y > fh - 3 ? '#fff2c0' : '#ffc860', y < 2 ? 2 : 1, 1)
          px(g, FLAME.x - 1, FLAME.y + 2, '#5a78ff', 1, 1) // its faint blue edge
          glow(g, FLAME.x, FLAME.y - 2, 10 + k * 24, [255, 200, 120], 0.8 * k)
        }
        // the gusts, coming
        for (const gst of s.gusts) for (let k = 0; k < 4; k += 1) px(g, gst.x + gst.side * k * 5, FLAME.y - 8 + k * 4, 'rgba(200,210,230,0.35)', 6, 1)
        for (const m of s.moths) {
          px(g, m.x - 1, m.y, '#e8dcc0', 3, 1)
          px(g, m.x, m.y - (Math.floor(time * 14 + m.x) % 2), '#e8dcc0')
        }
        // your cupped hands
        const hx = FLAME.x + s.hands * 14
        const side = s.hands >= 0 ? 1 : -1
        px(g, hx - (side < 0 ? 4 : 0), FLAME.y - 8, '#d8d0c4', 4, 14)
        px(g, hx + (side < 0 ? -5 : 4), FLAME.y - 4, '#d8d0c4', 2, 10)
        if (s.waft > 0) for (let k = 0; k < 6; k += 1) px(g, FLAME.x - 20 + k * 8, FLAME.y - 14 - s.waft * 20, 'rgba(230,225,210,0.4)', 3, 1)
        px(g, 4, 4, '#1a1410', 40, 2)
        px(g, 4, 4, '#ffc860', Math.round(40 * clamp(s.strength, 0, 1)), 2)
      },

      status: () => ({ score: Math.round(s.t * 10), over: s.over, message: s.out ? (s.relit ? '…and it lights again, by itself.' : 'It went out.') : `${Math.round(s.t)} seconds` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: a candle, burned down as far as your best night. */
  drawKeepsake(g, { seconds = 0 }, w, h) {
    const tall = Math.max(4, 30 - seconds / 8)
    g.fillStyle = '#e8e0c8'
    g.fillRect(w / 2 - 3, h - 4 - tall, 6, tall)
    g.fillStyle = '#2a2420'
    g.fillRect(w / 2, h - 6 - tall, 1, 2)
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(`${seconds}s`, 4, h - 4)
  },
}
