/**
 * Owl's Glide (The Owl's Pine, at night). You're the owl. Glide out from the pine, low over the
 * bracken, between the trees. Gliding loses height; flapping gains it back, but the mice can hear
 * it. When a mouse shows, drop on it. Glide as far as you can, quietly.
 *
 * The haunting: when you land, there's an owl in the pine where you took off from, watching you.
 */
import { banded, clamp, note, paint, px } from './kit.js'

const W = 160
const H = 120
const GROUND = 102
const OWL_X = 46

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y >= GROUND) return banded([[0, '#1a2214'], [1, '#0e140a']], (y - GROUND) / 18, x, y)
    return banded([[0, '#04060c'], [1, '#141a22']], y / GROUND, x, y, { spread: 0.08 })
  })
}

export const OWLS_GLIDE = {
  id: 'owlglide',
  title: "Owl's Glide",
  size: [W, H],
  help: 'Space (or tap) to flap: it lifts you, but the mice hear it · ↓ to drop on a mouse · glide as far as you can',
  fieldNote: 'An owl’s soft-fringed feathers make its flight almost silent.',
  sounds: ['flutter', 'leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.3 })

    function reset() {
      s = { t: 0, x: 0, y: 28, vy: 0, diving: false, trees: [], mice: [], nextTree: 300, nextMouse: 60, hush: 0, caught: [], over: false, look: 0, lookT: 0, pending: null, message: '' }
    }
    reset()

    function land(why) {
      s.over = true
      s.message = why
      sound.play('leaf', { volume: 0.3, rate: 0.8 })
      const score = Math.round(s.x / 5 + s.caught.length * 50)
      // look back first: the pine you took off from, and an owl in it, watching; then the round ends
      s.pending = { score: Math.min(5000, score), keepsake: { marks: s.caught, d: Math.round(s.x) }, message: `${why} ${Math.round(s.x / 10)} wingspans, ${s.caught.length} mice.` }
    }

    return {
      update(dt, input) {
        if (s.over) {
          s.look = Math.min(1, s.look + dt * 0.8)
          if (s.look >= 1 && s.pending && (s.lookT = (s.lookT ?? 0) + dt) > 0.8) {
            finish(s.pending)
            s.pending = null
          }
          return
        }
        s.t += dt
        const speed = 40
        s.x += speed * dt
        s.hush = Math.max(0, s.hush - dt)
        if (input.pressed && !s.diving) {
          s.vy = Math.min(s.vy, 0) - 34
          s.hush = 2 // the mice hear it
          sound.play('flutter', { volume: 0.25 })
          for (const m of s.mice) if (Math.abs(m.x - s.x - OWL_X) < 70) m.hide = 2
        }
        if (input.down && !s.diving) {
          s.diving = true
          s.vy = 70
        }
        if (!s.diving) s.vy += (11 - s.vy) * 1.4 * dt // gliding: a slow, steady sink
        s.y = Math.max(6, s.y + s.vy * dt)
        // trees, and mice in the bracken
        if (s.x + W > s.nextTree) {
          // pines, taller the further you go
          s.trees.push({ x: s.nextTree, top: Math.max(26, 72 - s.x / 40) + rng() * 18 })
          s.nextTree += 90 + rng() * 120
        }
        if (s.x + W > s.nextMouse) {
          s.mice.push({ x: s.nextMouse, out: 0, hide: 0, t: rng() * 3 })
          s.nextMouse += 40 + rng() * 60
        }
        for (const m of s.mice) {
          m.t += dt
          m.hide = Math.max(0, m.hide - dt)
          m.out = m.hide > 0 ? 0 : (Math.sin(m.t * 1.2) > 0.2 ? 1 : 0)
        }
        const me = s.x + OWL_X
        for (const t of s.trees) if (Math.abs(t.x - me) < 3 && s.y > t.top) return land('Into the branches of a pine.')
        if (s.y >= GROUND - 3) {
          const mouse = s.mice.find((m) => m.out && !m.caught && Math.abs(m.x - me) < 7)
          if (mouse && s.diving) {
            mouse.caught = true
            s.caught.push(Math.round(me))
            s.diving = false
            s.vy = -38 // up again, silently
            s.y = GROUND - 4
            sound.chime(note(s.caught.length + 3), { volume: 0.05 })
            return
          }
          return land(s.diving ? 'Nothing there: you came down in the bracken.' : 'Down in the bracken.')
        }
        if (s.diving && s.y < GROUND - 3 && s.vy < 0) s.diving = false
        s.trees = s.trees.filter((t) => t.x > s.x - 20)
        s.mice = s.mice.filter((m) => m.x > s.x - 20)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        for (let k = 0; k < 20; k += 1) px(g, (k * 47 - s.x * 0.05 + W * 9) % W, (k * 19) % 60, '#c0c8e0')
        // looking back (after landing), the camera drifts back to the pine you started from
        const cam = s.over ? s.x * (1 - s.look) : s.x
        for (const t of s.trees) {
          const x = t.x - cam
          if (x < -10 || x > W + 10) continue
          px(g, x - 1, t.top, '#141810', 3, GROUND - t.top)
          for (let k = 0; k < 9; k += 1) px(g, x - k, t.top + k * 3, '#16221a', 2 * k + 1, 3) // a pine: narrow at the top, wide below
        }
        // the pine you took off from
        const px0 = -cam + OWL_X - 4
        if (px0 > -12) {
          px(g, px0 - 1, 20, '#141810', 3, GROUND - 20)
          for (let k = 0; k < 12; k += 1) px(g, px0 - k, 20 + k * 3, '#16221a', 2 * k + 1, 3)
          if (s.over && s.look > 0.8) {
            // an owl in it, watching you
            px(g, px0 - 2, 22, '#5a4a3a', 4, 5)
            px(g, px0 - 1, 23, '#f0d060')
            px(g, px0 + 1, 23, '#f0d060')
          }
        }
        for (const m of s.mice) {
          const x = m.x - cam
          if (x < -4 || x > W + 4 || m.caught) continue
          px(g, x - 3, GROUND - 2, '#1e2a16', 7, 3) // the bracken it hides in
          if (m.out) {
            px(g, x - 1, GROUND - 3, '#8a7a6a', 3, 2)
            px(g, x + 1, GROUND - 4, '#8a7a6a')
          }
        }
        if (!s.over || s.look < 0.4) {
          const x = OWL_X + (s.over ? -s.x * s.look : 0)
          const y = Math.round(s.y)
          const wing = s.diving ? 2 : s.hush > 1.6 ? Math.floor(time * 16) % 2 * 2 : 0
          px(g, x - 2, y - 2, '#7a6450', 5, 4)
          px(g, x - 6, y - 1 - wing, '#6a5444', 4, 1)
          px(g, x + 3, y - 1 - wing, '#6a5444', 4, 1)
          px(g, x + 1, y - 1, '#f0d060')
        }
        s.caught.forEach((_, k) => px(g, 4 + k * 4, 4, '#8a7a6a', 2, 2))
      },

      status: () => ({ score: Math.round(s.x / 5 + s.caught.length * 50), over: s.over, message: s.over ? s.message : s.hush > 0 ? 'The mice heard that.' : `${s.caught.length} mice` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the mice you caught, as marks along your flight. */
  drawKeepsake(g, { marks = [], d = 0 }, w, h) {
    g.fillStyle = '#5a4a3a'
    g.fillRect(3, h / 2, w - 6, 1)
    g.fillStyle = '#c8b090'
    for (const m of marks) g.fillRect(3 + (m / Math.max(1, d + OWL_X)) * (w - 6), h / 2 - 3, 1, 3)
  },
}
