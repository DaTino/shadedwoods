/**
 * Let Go (Seedsilk Meadow). You're one milkweed seed in a split pod. Let go when the wind's right,
 * then ride it: lean your silk to slow or quicken, catch the warm air rising off the meadow, and
 * dodge the spider webs and the crows. Come down softly on bare ground, as far from home as you can.
 *
 * Together: where seeds came down tonight, little milkweed shoots show in the meadow for everyone.
 * The haunting: another seed drifts beside you the whole way, and lands exactly where you do.
 */
import { banded, clamp, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
const LONG = 2400
const GROUND = 104
const POD = { x: 24, y: 62 }
const SINK = 5 // how fast the silk lets you down, in still air

/** Tonight's meadow: bare patches, warm air, webs and crows, the same for everyone. */
export function meadow(day) {
  const r = seeded(day, 'letgo')
  const bare = []
  const thermals = []
  const webs = []
  const crows = []
  for (let x = 90; x < LONG; x += 50 + r() * 90) bare.push({ from: Math.round(x), to: Math.round(x + 14 + r() * 26) })
  for (let x = 110; x < LONG; x += 80 + r() * 110) thermals.push({ x: Math.round(x), w: 12 + Math.round(r() * 16), lift: 16 + r() * 16 })
  for (let x = 180; x < LONG; x += 150 + r() * 200) webs.push({ x: Math.round(x), y: Math.round(50 + r() * 44), r: 6 + Math.round(r() * 4) })
  for (let x = 300; x < LONG; x += 260 + r() * 300) crows.push({ x: Math.round(x), y: Math.round(24 + r() * 40), phase: r() * 6 })
  return { bare, thermals, webs, crows }
}

function backdrop() {
  return paint(W, H, (x, y) => banded([[0, '#1a1c30'], [0.7, '#3a3240'], [1, '#5a4438']], y / GROUND, x, y, { spread: 0.08 }))
}

export const LET_GO = {
  id: 'letgo',
  title: 'Let Go',
  size: [W, H],
  help: 'Space (or tap) to let go when the wind is right · then ← → lean your silk · catch the warm air · land on bare ground',
  fieldNote: 'One milkweed pod can hold a couple of hundred seeds, each with its own silk.',
  sounds: ['leaf', 'flutter'],

  create({ sound, finish, day = 'today', place = 'clearing_17', traces = null, rng = Math.random }) {
    const back = backdrop()
    const field = meadow(day)
    let shoots = []
    traces?.list('milkweed', place).then((list) => (shoots = (list || []).map((t) => t.data?.d).filter((d) => typeof d === 'number')))
    let s

    function reset() {
      s = { t: 0, phase: 'pod', wind: 0, x: POD.x, y: POD.y, vx: 0, vy: 0, path: [], pathT: 0, over: false, message: '', twin: rng() < 0.4, twinOff: 0 }
    }
    reset()

    const windNow = () => 0.5 + Math.sin(s.t * 1.7) * 0.35 + Math.sin(s.t * 4.1) * 0.15

    function land(why, scoreIt = true) {
      s.over = true
      const d = Math.round(s.x - POD.x)
      const onBare = field.bare.some((b) => s.x >= b.from && s.x <= b.to)
      const soft = s.vy < SINK * 2.5
      const score = scoreIt ? Math.round(d * (onBare && soft ? 0.8 : 0.3)) : Math.round(d * 0.15)
      s.message = why || (onBare ? (soft ? 'Down softly, on bare ground. It will take root.' : 'Down too hard.') : 'Down in the tall grass.')
      if (onBare && soft && scoreIt) {
        traces?.leave('milkweed', place, { d })
        ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + 3), { volume: 0.05, delay: i * 0.1 }))
      }
      finish({ score: Math.min(2000, score), keepsake: { path: s.path, d }, message: `${s.message} ${d} paces from home.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (s.phase === 'pod') {
          s.wind = windNow()
          if (input.pressed) {
            s.phase = 'fly'
            s.vx = 12 + s.wind * 30
            s.vy = -6 - s.wind * 16 // a good gust carries you up and away
            sound.play('flutter', { volume: 0.2, rate: 1.6 })
          }
          return
        }
        let lean = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        if (input.pointer?.active) lean = input.pointer.x > W / 2 ? 1 : -1
        const air = 14 + Math.sin(s.t * 0.7) * 6 // the wind across the meadow
        s.vx += (air + lean * 10 - s.vx) * 0.9 * dt
        let lift = 0
        for (const th of field.thermals) if (Math.abs(s.x - th.x) < th.w) lift = th.lift
        s.vy += (SINK - lift - s.vy) * 1.2 * dt // the silk keeps it drifting down gently, unless warm air lifts it
        s.x += s.vx * dt
        s.y = Math.max(8, s.y + s.vy * dt)
        if ((s.pathT += dt) > 0.4) {
          s.pathT = 0
          s.path.push([Math.round(s.x), Math.round(s.y)])
          if (s.path.length > 80) s.path.splice(0, 2)
        }
        for (const w of field.webs) if (Math.hypot(s.x - w.x, s.y - w.y) < w.r) return land('Caught in a spider’s web.', false)
        for (const c of field.crows) {
          const cx = c.x + Math.sin(s.t * 0.8 + c.phase) * 30
          const cy = c.y + Math.sin(s.t * 1.3 + c.phase) * 8
          if (Math.hypot(s.x - cx, s.y - cy) < 6) return land('A crow’s wing knocked you down.', false)
        }
        if (s.twin) s.twinOff = Math.sin(s.t * 1.1) * 6
        if (s.y >= GROUND - 1) land()
        if (s.x >= LONG - 10) land()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const cam = Math.round(clamp(s.x - 50, 0, LONG - W))
        const sx = (x) => Math.round(x - cam)
        for (let k = 0; k < 18; k += 1) px(g, (k * 53 - cam * 0.2 + W * 4) % W, (k * 17) % 40, '#b8bcd0') // stars
        // the meadow: tall grass, and the bare patches
        for (let x = 0; x < W; x += 1) {
          const wx = x + cam
          const bare = field.bare.some((b) => wx >= b.from && wx <= b.to)
          px(g, x, GROUND, bare ? '#4a3a2a' : '#3a4a2a', 1, H - GROUND)
          if (!bare && (wx * 7) % 5 < 3) px(g, x, GROUND - 3 - ((wx * 13) % 5) + Math.round(Math.sin(time * 2 + wx * 0.3)), '#5a6a34', 1, 4)
        }
        // shoots where seeds came down tonight
        for (const d of shoots) {
          const x = sx(POD.x + d)
          if (x < -2 || x > W + 2) continue
          px(g, x, GROUND - 4, '#6aa040', 1, 4)
          px(g, x - 1, GROUND - 4, '#6aa040')
          px(g, x + 1, GROUND - 3, '#6aa040')
        }
        for (const th of field.thermals) {
          const x = sx(th.x)
          if (x < -th.w || x > W + th.w) continue
          for (let k = 0; k < 6; k += 1) px(g, x - th.w / 2 + ((k * 7) % th.w), GROUND - ((time * 30 + k * 19) % 80), 'rgba(255,220,170,0.2)', 1, 3)
        }
        for (const w of field.webs) {
          const x = sx(w.x)
          if (x < -12 || x > W + 12) continue
          for (let k = 0; k < 8; k += 1) {
            const a = (k / 8) * Math.PI * 2
            for (let d = 1; d < w.r; d += 2) px(g, x + Math.cos(a) * d, w.y + Math.sin(a) * d, 'rgba(210,215,230,0.5)')
          }
        }
        for (const c of field.crows) {
          const x = sx(c.x + Math.sin(s.t * 0.8 + c.phase) * 30)
          const y = Math.round(c.y + Math.sin(s.t * 1.3 + c.phase) * 8)
          if (x < -6 || x > W + 6) continue
          const flap = Math.floor(time * 8 + c.phase) % 2
          px(g, x - 2, y, '#0a0a0e', 5, 2)
          px(g, x - 5, y - flap, '#0a0a0e', 3, 1)
          px(g, x + 3, y - flap, '#0a0a0e', 3, 1)
        }
        // the pod, on its stalk
        px(g, sx(POD.x) + 2, POD.y + 4, '#5a6a3a', 1, GROUND - POD.y - 4)
        px(g, sx(POD.x) - 1, POD.y + 1, '#7a7a4a', 5, 4)
        const seed = (x, y, alpha) => {
          g.globalAlpha = alpha
          px(g, x, y, '#6a4a2a', 2, 1)
          for (let k = 0; k < 5; k += 1) px(g, x - 2 + k, y - 2 - (k % 2), '#f0ece0')
          g.globalAlpha = 1
        }
        seed(sx(s.x), Math.round(s.y), 1)
        if (s.twin && s.phase === 'fly') seed(sx(s.x) + 4, Math.round(s.y + s.twinOff), 0.4)
        if (s.over && s.twin) seed(sx(s.x) + 1, Math.round(s.y) - 1, 0.4) // landed exactly where you did
        if (s.phase === 'pod') {
          px(g, 4, 4, '#1a1410', 40, 3)
          px(g, 4, 4, '#e8e0c8', Math.round(40 * s.wind), 3)
        }
      },

      status: () => ({
        score: Math.max(0, Math.round((s.x - POD.x) * 0.8)),
        over: s.over,
        message: s.over ? s.message : s.phase === 'pod' ? 'Let go when the wind gauge is high' : `${Math.round(s.x - POD.x)} paces from home`,
      }),
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: a map of your seed's flight. */
  drawKeepsake(g, { path = [], d = 0 }, w, h) {
    g.fillStyle = '#4a3a2a'
    g.fillRect(2, h - 6, w - 4, 1)
    g.fillStyle = '#e8e0c8'
    const span = Math.max(1, d + 40)
    for (const [x, y] of path) g.fillRect(2 + ((x - POD.x) / span) * (w - 4), 2 + (y / H) * (h - 8), 1, 1)
  },
}
