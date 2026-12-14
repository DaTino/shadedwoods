/**
 * Top of the Stone (The Carried Stone). Climb the glacial erratic, hold to hold. Your free hand
 * reaches up and sways; let go (press) when it's over a hold to grab it. Your grip tires all the
 * while, so don't dawdle. Lichen holds crumble if you stay on them, and the stone is slicker after
 * dark. Today's holds are the same for everyone.
 *
 * The haunting: at the top there's a handprint in the lichen, exactly the size of yours.
 */
import { banded, clamp, glow, paint, px, seeded, timeOfDay } from './kit.js'

const W = 160
const H = 120
const TALL = 420 // the stone, in pixels
const REACH = 24
const BASE = TALL - 10

/** Today's holds, bottom to top: [{x, y, lichen}]. */
export function stoneHolds(day) {
  const r = seeded(day, 'topofstone')
  const holds = [{ x: 80, y: BASE, lichen: false }]
  let y = BASE
  while (y > 34) {
    y -= 13 + r() * 9
    const n = 1 + (r() < 0.55 ? 1 : 0)
    for (let k = 0; k < n; k += 1) holds.push({ x: Math.round(34 + r() * 92), y: Math.round(y + (k ? (r() - 0.5) * 6 : 0)), lichen: r() < 0.22 })
  }
  holds.push({ x: 80, y: 14, lichen: false, top: true })
  return holds
}

function stoneArt() {
  return paint(W, TALL, (x, y) => {
    const edge = 18 + Math.sin(y * 0.03) * 6 + Math.sin(y * 0.11) * 2
    if (x < edge || x > W - edge) return banded([[0, '#0a0c12'], [1, '#141824']], y / TALL, x, y)
    if ((x * 13 + y * 7) % 41 === 0) return [96, 110, 70] // lichen spots
    if ((x * 5 + y * 11) % 67 === 0) return [40, 40, 44] // cracks
    return banded([[0, '#5a5a5e'], [0.5, '#46464c'], [1, '#34343a']], (x - edge) / (W - 2 * edge), x, y, { spread: 0.12 })
  })
}

export const TOP_OF_THE_STONE = {
  id: 'topofstone',
  title: 'Top of the Stone',
  size: [W, H],
  help: 'Your free hand sways · Space (or tap) to grab when it is over a hold · your grip tires · lichen crumbles',
  fieldNote: 'The ice carried some boulders hundreds of miles from the rock they broke from.',
  sounds: ['strike', 'leaf', 'night'],

  create({ sound, finish, day = 'today', now = () => Date.now(), dayLight }) {
    const holds = stoneHolds(day)
    const art = stoneArt()
    let s
    sound.loop('night', { volume: 0.2 })

    function reset() {
      s = { t: 0, on: 0, onT: 0, grip: 1, swing: 0, route: [0], over: false, top: false, fall: 0, message: '', camY: BASE - 80, crumble: null, slick: timeOfDay(now, dayLight) === 'night' }
    }
    reset()

    const hold = () => holds[s.on]
    const hand = () => {
      const a = Math.sin(s.swing) * 1.25 // radians from straight up
      return { x: hold().x + Math.sin(a) * REACH, y: hold().y - Math.cos(a) * REACH }
    }

    function end(top) {
      s.over = true
      s.top = top
      const climbed = BASE - hold().y
      const score = top ? Math.round(1000 + s.grip * 800 + Math.max(0, 120 - s.t) * 6) : Math.round(climbed * 2)
      s.message = top ? 'You reached the top.' : s.grip <= 0 ? 'Your grip gave out.' : 'The lichen crumbled away.'
      finish({ score: Math.min(3000, score), keepsake: { route: s.route.map((i) => [holds[i].x, holds[i].y]), top }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) {
          s.fall += dt
          return
        }
        s.t += dt
        s.onT += dt
        s.swing += dt * (2.2 + s.route.length * 0.04)
        s.grip -= dt * (s.slick ? 0.085 : 0.06)
        if (hold().lichen && s.onT > 1.6) return end(false)
        if (s.grip <= 0) return end(false)
        if (input.pressed) {
          const h = hand()
          let best = -1
          let bestD = 5.5
          holds.forEach((o, i) => {
            if (o.y >= hold().y - 2) return
            const d = Math.hypot(o.x - h.x, o.y - h.y)
            if (d < bestD) {
              bestD = d
              best = i
            }
          })
          if (best >= 0) {
            s.on = best
            s.onT = 0
            s.route.push(best)
            s.grip = Math.min(1, s.grip + 0.22)
            sound.play('strike', { volume: 0.25, rate: 1.4 })
            if (holds[best].lichen) sound.play('leaf', { volume: 0.2, rate: 1.6 })
            if (holds[best].top) return end(true)
          } else {
            s.grip -= 0.12 // a grab at bare stone
            sound.play('leaf', { volume: 0.15, rate: 0.7 })
          }
        }
        s.camY += (hold().y - 80 - s.camY) * Math.min(1, dt * 3)
      },

      draw(g, time) {
        const cy = Math.round(clamp(s.camY, -10, TALL - H))
        g.drawImage(art, 0, -cy)
        // the top: lichen, and a handprint in it, the size of yours
        if (cy < 40) {
          px(g, 60, 6 - cy, '#6a7a4a', 40, 4)
          px(g, 77, 7 - cy, '#3a4430', 5, 3)
          for (let f = 0; f < 4; f += 1) px(g, 76 + f * 2, 5 - cy, '#3a4430', 1, 2)
          px(g, 82, 8 - cy, '#3a4430', 1, 1)
        }
        holds.forEach((o, i) => {
          if (o.top) return
          const y = o.y - cy
          if (y < -4 || y > H + 4) return
          const crumbling = i === s.on && o.lichen && s.onT > 0.8
          px(g, o.x - 2 + (crumbling ? Math.round(Math.sin(time * 40)) : 0), y - 1, o.lichen ? '#8a9a5a' : '#7a7a80', 4, 2)
          px(g, o.x - 2, y + 1, '#24242a', 4, 1)
        })
        const h = hold()
        const body = { x: h.x, y: h.y - cy + (s.over && !s.top ? s.fall * s.fall * 80 : 0) }
        // you, hanging from the hold, the other hand reaching
        px(g, body.x - 1, body.y, '#ece6da', 2, 2) // the hand that holds
        px(g, body.x - 2, body.y + 2, '#d8d0c4', 4, 9)
        px(g, body.x - 2, body.y + 11, '#6a6258', 1, 4)
        px(g, body.x + 1, body.y + 11, '#6a6258', 1, 4)
        if (!s.over) {
          const r = hand()
          const steps = 10
          for (let k = 1; k <= steps; k += 1) px(g, body.x + ((r.x - body.x) * k) / steps, body.y + 3 + ((r.y - cy - body.y - 3) * k) / steps, '#d8d0c4')
          px(g, r.x - 1, r.y - cy - 1, '#ece6da', 3, 2)
          glow(g, r.x, r.y - cy, 4, [255, 240, 200], 0.25)
        }
        // grip
        px(g, 4, H - 6, '#1a1410', 40, 3)
        px(g, 4, H - 6, s.grip < 0.3 ? '#e05030' : '#e8d8b0', Math.round(40 * clamp(s.grip, 0, 1)), 3)
        // how high
        px(g, W - 5, 4, '#2a2a30', 2, 40)
        px(g, W - 6, 4 + Math.round(40 * (h.y / TALL)), '#e8d8b0', 4, 1)
        if (s.top) glow(g, 80, 10 - cy, 30, [220, 230, 255], 0.3)
      },

      status: () => ({
        score: Math.round((BASE - hold().y) * 2),
        over: s.over,
        message: s.over ? s.message : s.slick ? 'The stone is slick after dark.' : hold().lichen ? 'Lichen: it won’t hold you long!' : `Grip ${Math.round(s.grip * 100)}%`,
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

  /** The keepsake: your route up the stone. */
  drawKeepsake(g, { route = [], top = false }, w, h) {
    g.fillStyle = '#46464c'
    g.fillRect(w / 2 - 14, 2, 28, h - 4)
    g.fillStyle = top ? '#e8d8b0' : '#c8b898'
    let last = null
    for (const [x, y] of route) {
      const px2 = w / 2 - 14 + (x / W) * 28
      const py = 2 + (y / TALL) * (h - 4)
      g.fillRect(px2, py, 2, 2)
      if (last) for (let k = 1; k < 5; k += 1) g.fillRect(last[0] + ((px2 - last[0]) * k) / 5, last[1] + ((py - last[1]) * k) / 5, 1, 1)
      last = [px2, py]
    }
  },
}
