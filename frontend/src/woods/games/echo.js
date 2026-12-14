/**
 * Echo (Coldbreath Sink, at dusk or night). You're a bat flying into the cave. It's dark, and you
 * see only by calling: tap, and the echo outlines the cave walls and the moths for a moment, then
 * fades. Call too often and the moths hear you and scatter. Fly deeper, catching moths, without
 * hitting the walls.
 *
 * The haunting: now and then an echo comes back from something hanging in the dark. Call again and
 * there's nothing there.
 */
import { clamp, note, px } from './kit.js'

const W = 160
const H = 120
const BAT_X = 36
const SOUND = 170 // how fast an echo travels, pixels a second
const FADE = 1.5
const STEP = 6

export const ECHO = {
  id: 'echo',
  title: 'Echo',
  size: [W, H],
  controls: 'dirs',
  help: 'Space (or tap) to call and see by the echo · ↑ ↓ steer (or hold the pointer where to go) · call too often and the moths scatter',
  fieldNote: 'A bat finds its way in the dark by listening to the echoes of its own calls.',
  sounds: ['flutter', 'night'],

  create({ sound, finish, rng = Math.random }) {
    let s
    sound.loop('night', { volume: 0.15 })

    function extend() {
      // the cave goes on: a wandering roof and floor, narrowing as you go deeper
      while (s.cave.length * STEP < s.dist + W + 40) {
        const k = s.cave.length
        const last = s.cave[k - 1] ?? { top: 30, bottom: 90 }
        const gap = Math.max(34, 62 - k * 0.06)
        const mid = clamp((last.top + last.bottom) / 2 + (rng() - 0.5) * 10, 20 + gap / 2, H - 20 - gap / 2)
        const top = clamp(mid - gap / 2 + (rng() - 0.5) * 6, 6, H - gap - 6)
        s.cave.push({ top, bottom: top + gap + (rng() - 0.5) * 6, drip: rng() < 0.15 })
        if (rng() < 0.25) s.moths.push({ x: k * STEP, y: top + 8 + rng() * (gap - 16), phase: rng() * 6, flee: 0, wary: false })
        if (!s.hanging && k > 60 && rng() < 0.004) s.hanging = { x: k * STEP, y: top + 2, seenBy: null, gone: false }
      }
    }

    const wallAt = (x) => {
      const k = x / STEP
      const a = s.cave[Math.max(0, Math.floor(k))]
      const b = s.cave[Math.max(0, Math.ceil(k))] ?? a
      const f = k - Math.floor(k)
      return { top: a.top + (b.top - a.top) * f, bottom: a.bottom + (b.bottom - a.bottom) * f }
    }

    /** How brightly the echoes show (x, y) right now: 0–1. */
    function seen(x, y) {
      let best = 0
      for (const c of s.calls) {
        const reach = c.t + Math.hypot(x - c.x, y - c.y) / SOUND
        const since = s.t - reach
        if (since >= 0 && since < FADE && Math.hypot(x - c.x, y - c.y) < 110) best = Math.max(best, 1 - since / FADE)
      }
      return best
    }

    function reset() {
      s = { t: 0, dist: 0, y: 60, vy: 0, cave: [], moths: [], calls: [], lastCall: -9, caught: 0, over: false, hanging: null, map: [], mapT: 0, message: '' }
      extend()
      s.calls.push({ x: BAT_X, y: 60, t: -0.2 }) // a first call, to see the way in
    }
    reset()

    function crash() {
      s.over = true
      const score = Math.round(s.dist / 4 + s.caught * 20)
      finish({ score: Math.min(10000, score), keepsake: { map: s.map }, message: `You flew ${Math.round(s.dist / 10)} wingbeats into the cave and caught ${s.caught} moths.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        const speed = Math.min(62, 30 + s.dist / 70)
        s.dist += speed * dt
        extend()
        const me = { x: s.dist + BAT_X, y: s.y }
        let steer = (input.down ? 1 : 0) - (input.up ? 1 : 0)
        if (input.pointer?.active) steer = clamp((input.pointer.y - s.y) / 10, -1, 1)
        s.vy += (steer * 46 - s.vy) * 4 * dt
        s.y += (s.vy + 4) * dt
        if (input.pressed) {
          const tooSoon = s.t - s.lastCall < 0.9
          s.calls.push({ x: me.x, y: me.y, t: s.t })
          s.lastCall = s.t
          sound.chime(note(9), { volume: 0.03, duration: 0.12 })
          for (const m of s.moths) {
            const d = Math.hypot(m.x - me.x, m.y - me.y)
            if (d < 75 && (tooSoon || m.wary)) {
              m.flee = 1.4
              m.wary = true
            }
          }
          if (s.hanging && !s.hanging.gone) {
            if (s.hanging.seenBy != null && s.t - s.hanging.seenBy > 0.3) s.hanging.gone = true // call again: nothing there
          }
        }
        s.calls = s.calls.filter((c) => s.t - c.t < 2.4)
        for (const m of s.moths) {
          m.phase += dt * 4
          const w = wallAt(m.x)
          if (m.flee > 0) {
            m.flee -= dt
            m.x += 40 * dt
            m.y += Math.sin(m.phase * 3) * 30 * dt
          } else {
            m.x += Math.sin(m.phase) * 6 * dt
            m.y += Math.cos(m.phase * 0.7) * 8 * dt
          }
          m.y = clamp(m.y, w.top + 3, w.bottom - 3)
        }
        s.moths = s.moths.filter((m) => {
          if (Math.hypot(m.x - me.x, m.y - me.y) < 5) {
            s.caught += 1
            sound.play('flutter', { volume: 0.15, rate: 2.2 })
            return false
          }
          return m.x > s.dist - 10
        })
        if (s.hanging && !s.hanging.gone && s.hanging.seenBy == null && seen(s.hanging.x, s.hanging.y) > 0.5) s.hanging.seenBy = s.t
        if ((s.mapT += dt) > 1) {
          s.mapT = 0
          const w = wallAt(me.x)
          s.map.push([Math.round(w.top), Math.round(w.bottom)])
          if (s.map.length > 60) s.map.shift()
        }
        const w = wallAt(me.x)
        if (s.y < w.top + 1.5 || s.y > w.bottom - 1.5) crash()
      },

      draw(g, time) {
        g.fillStyle = '#020204'
        g.fillRect(0, 0, W, H)
        // the walls, only where an echo has reached them
        for (let x = 0; x < W; x += 1) {
          const wx = x + s.dist
          const w = wallAt(wx)
          const top = seen(wx, w.top)
          const bottom = seen(wx, w.bottom)
          if (top > 0.02) {
            px(g, x, w.top - 1, `rgba(170,190,220,${top.toFixed(2)})`, 1, 2)
            px(g, x, 0, `rgba(60,70,90,${(top * 0.35).toFixed(2)})`, 1, Math.max(0, w.top - 1))
          }
          if (bottom > 0.02) {
            px(g, x, w.bottom - 1, `rgba(170,190,220,${bottom.toFixed(2)})`, 1, 2)
            px(g, x, w.bottom + 1, `rgba(60,70,90,${(bottom * 0.35).toFixed(2)})`, 1, H - w.bottom)
          }
        }
        for (const m of s.moths) {
          const b = seen(m.x, m.y)
          if (b < 0.05) continue
          const x = m.x - s.dist
          px(g, x - 1, m.y, `rgba(240,230,190,${b.toFixed(2)})`, 3, 1)
          px(g, x, m.y - (Math.floor(time * 12) % 2), `rgba(240,230,190,${b.toFixed(2)})`)
        }
        const hg = s.hanging
        if (hg && !hg.gone) {
          const b = seen(hg.x, hg.y + 6)
          if (b > 0.05) {
            const x = hg.x - s.dist
            px(g, x, hg.y, `rgba(220,215,230,${(b * 0.8).toFixed(2)})`, 1, 4)
            px(g, x - 2, hg.y + 4, `rgba(220,215,230,${(b * 0.8).toFixed(2)})`, 5, 9)
          }
        }
        // the echoes going out
        for (const c of s.calls) {
          const r = (s.t - c.t) * SOUND
          if (r > 110 || r < 0) continue
          const a = 0.18 * (1 - r / 110)
          for (let k = 0; k < 28; k += 1) {
            const ang = (k / 28) * Math.PI * 2
            px(g, c.x - s.dist + Math.cos(ang) * r, c.y + Math.sin(ang) * r, `rgba(200,210,240,${a.toFixed(2)})`)
          }
        }
        // you: a small dark bat, its wings going
        const flap = Math.floor(time * 10) % 2
        const y = Math.round(s.y)
        px(g, BAT_X - 1, y, '#5a5468', 3, 2)
        px(g, BAT_X - 4, y - flap, '#5a5468', 3, 1)
        px(g, BAT_X + 2, y - flap, '#5a5468', 3, 1)
        px(g, BAT_X + 1, y, '#c8c0e0')
      },

      status: () => ({ score: Math.round(s.dist / 4 + s.caught * 20), over: s.over, message: `${s.caught} moths · ${Math.round(s.dist / 10)} wingbeats in` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the shape of the cave you mapped by echo. */
  drawKeepsake(g, { map = [] }, w, h) {
    g.fillStyle = '#14141a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#a8b4d0'
    map.forEach(([top, bottom], i) => {
      const x = 2 + (i / Math.max(1, map.length)) * (w - 4)
      g.fillRect(x, (top / H) * h, 1, 1)
      g.fillRect(x, (bottom / H) * h, 1, 1)
    })
  },
}
