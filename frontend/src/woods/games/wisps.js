/**
 * Wisp Line (Twilight Grove). Lost wisps drift in the violet mist. Brush past one and it follows
 * you, in a line that trails behind; gather more and the line grows longer and harder to steer.
 * Don't cross your own line, and don't touch the hooded figures. Bring the line to the pale fire to
 * bank it: the longer the line, the bigger the multiplier, and the bigger the risk. The mist
 * thickens as you go.
 *
 * Together: the mist comes from the clock, so everyone in the grove gathers from the same wisps.
 * The haunting: when your line is very long, one wisp in it is one you never gathered.
 */
import { banded, clamp, glow, paint, px, sharedClock, TAU } from './kit.js'

const W = 160
const H = 120
const FIRE = { x: 80, y: 66 }
const GAP = 5 // between wisps in the line
const LIVES = 3

function backdrop() {
  return paint(W, H, (x, y) => {
    // the grove's trunks at the edges, violet mist between
    const trunk = [6, 18, 142, 154].some((tx) => Math.abs(x - tx - Math.sin(y * 0.05) * 2) < 3)
    if (trunk) return banded([[0, '#1a1024'], [1, '#0c0812']], Math.abs(y - 60) / 60, x, y)
    const d = Math.hypot(x - FIRE.x, (y - FIRE.y) * 1.2)
    return banded([[0, '#3a2a56'], [0.35, '#2a1c40'], [0.7, '#1a1230'], [1, '#100a1e']], d / 100, x, y, { spread: 0.15 })
  })
}

export const WISP_LINE = {
  id: 'wisps',
  title: 'Wisp Line',
  size: [W, H],
  help: '← → (or the mouse) to steer · gather wisps into a line · bring it to the pale fire · don’t cross your line or touch the figures',
  fieldNote: "Will-o'-the-wisps over marshes were probably marsh gas catching light.",
  sounds: [],

  create({ sound, finish, day = 'today', place = 'clearing_3', now = () => Date.now(), rng = Math.random }) {
    const back = backdrop()
    let s
    let mist

    function reset() {
      mist = sharedClock({ day, place, game: 'wisps', period: 1.6, now })
      s = {
        t: 0,
        x: 80,
        y: 98,
        a: -Math.PI / 2,
        speed: 22,
        trail: [{ x: 80, y: 98 }],
        line: [],
        free: [],
        figures: [
          { x: 50, y: 14, vx: 0, vy: 0 },
          { x: 110, y: 14, vx: 0, vy: 0 },
        ],
        lives: LIVES,
        hurt: 0,
        score: 0,
        banked: 0,
        longest: 0,
        stranger: null,
        puffs: [],
        over: false,
        started: false,
        message: '',
      }
    }
    reset()

    const mult = (n) => 1 + Math.floor(n / 4)
    const sight = () => clamp(90 - s.t * 0.35, 36, 90)

    function spawn({ rand }) {
      if (rand() < 0.25) return
      const a = rand() * TAU
      const r = 22 + rand() * 40
      const x = clamp(FIRE.x + Math.cos(a) * r * 1.4, 26, W - 26)
      const y = clamp(FIRE.y + Math.sin(a) * r * 0.8, 10, H - 8)
      if (s.free.length < 9) s.free.push({ x, y, vx: (rand() - 0.5) * 4, vy: (rand() - 0.5) * 3, ph: rand() * 6 })
    }

    function hit(why) {
      s.lives -= 1
      s.hurt = 1.4
      // the line scatters back into the mist
      for (const w of s.line) {
        if (s.free.length < 12) s.free.push({ x: w.x, y: w.y, vx: (rng() - 0.5) * 20, vy: (rng() - 0.5) * 20, ph: rng() * 6 })
      }
      s.line = []
      s.stranger = null
      sound.chime(116, { volume: 0.08, duration: 1 })
      s.message = why
      if (s.lives <= 0) end()
    }

    function bank() {
      const n = s.line.length
      const points = n * 5 * mult(n)
      s.score += points
      s.banked += n
      s.longest = Math.max(s.longest, n)
      for (const w of s.line) s.puffs.push({ x: w.x, y: w.y, t: 0 })
      s.line = []
      s.stranger = null
      s.speed = Math.min(40, s.speed + 0.8)
      ;[0, 2, 4].forEach((k, i) => sound.chime(392 * [1, 5 / 4, 3 / 2][i] * (1 + Math.min(n, 20) / 40), { volume: 0.06, duration: 1, delay: i * 0.09 }))
    }

    function end() {
      s.over = true
      s.longest = Math.max(s.longest, s.line.length)
      s.message = s.banked ? `${s.banked} wisps brought to the fire.` : 'The mist took them all back.'
      finish({ score: s.score, keepsake: { longest: s.longest }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        let turn = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        if (input.pointer?.active) {
          const want = Math.atan2(input.pointer.y - s.y, input.pointer.x - s.x)
          const diff = ((want - s.a + Math.PI * 3) % TAU) - Math.PI
          turn = clamp(diff * 3, -1, 1)
        }
        if (!s.started) {
          mist.poll()
          if (turn || input.pressed) s.started = true
          else return
        }
        s.t += dt
        s.hurt = Math.max(0, s.hurt - dt)
        s.a += turn * 3 * dt
        s.x += Math.cos(s.a) * s.speed * dt
        s.y += Math.sin(s.a) * s.speed * dt
        // the mist at the grove's edges turns you back
        if (s.x < 24 || s.x > W - 24) {
          s.a = Math.PI - s.a
          s.x = clamp(s.x, 24, W - 24)
        }
        if (s.y < 8 || s.y > H - 6) {
          s.a = -s.a
          s.y = clamp(s.y, 8, H - 6)
        }
        const last = s.trail[s.trail.length - 1]
        if (Math.hypot(s.x - last.x, s.y - last.y) >= 1) s.trail.push({ x: s.x, y: s.y })
        const need = (s.line.length + 2) * GAP + 4
        if (s.trail.length > need) s.trail.splice(0, s.trail.length - need)
        // each wisp in the line takes its place along your path
        for (let i = 0; i < s.line.length; i += 1) {
          const p = s.trail[Math.max(0, s.trail.length - 1 - (i + 1) * GAP)]
          s.line[i].x = p.x
          s.line[i].y = p.y
        }
        for (const slot of mist.poll()) spawn(slot)
        for (let i = s.free.length - 1; i >= 0; i -= 1) {
          const w = s.free[i]
          w.ph += dt
          w.x = clamp(w.x + w.vx * dt, 24, W - 24)
          w.y = clamp(w.y + w.vy * dt, 8, H - 6)
          w.vx *= 1 - dt
          w.vy *= 1 - dt
          if (Math.hypot(w.x - s.x, w.y - s.y) < 5) {
            s.free.splice(i, 1)
            s.line.push({ x: w.x, y: w.y })
            s.longest = Math.max(s.longest, s.line.length)
            sound.chime(523 * [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][s.line.length % 5], { volume: 0.05, duration: 0.5 })
            if (s.line.length >= 12 && !s.stranger) s.stranger = 3 + Math.floor(rng() * (s.line.length - 4)) // the haunting
          }
        }
        // the hooded figures: more of them as the mist thickens, drifting slowly
        if (s.figures.length < 2 + Math.floor(s.t / 22) && s.figures.length < 7) {
          const left = rng() < 0.5
          s.figures.push({ x: left ? 26 : W - 26, y: 20 + rng() * 80, vx: (left ? 1 : -1) * (3 + rng() * 3), vy: (rng() - 0.5) * 3 })
        }
        for (const f of s.figures) {
          f.x += f.vx * dt
          f.y += f.vy * dt
          if (f.x < 26 || f.x > W - 26) f.vx = -f.vx
          if (f.y < 12 || f.y > H - 10) f.vy = -f.vy
          if (s.hurt <= 0 && Math.abs(f.x - s.x) < 3.5 && s.y > f.y - 9 && s.y < f.y + 2) return hit('A hooded figure.')
        }
        // crossing your own line
        if (s.hurt <= 0) {
          for (let i = 2; i < s.line.length; i += 1) {
            if (Math.hypot(s.line[i].x - s.x, s.line[i].y - s.y) < 2.5) return hit('You crossed your own line.')
          }
        }
        if (s.line.length && Math.hypot(s.x - FIRE.x, s.y - FIRE.y) < 7) bank()
        s.puffs = s.puffs.filter((p) => {
          p.t += dt
          p.x += (FIRE.x - p.x) * dt * 4
          p.y += (FIRE.y - 6 - p.y) * dt * 4
          return p.t < 0.6
        })
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the pale fire
        glow(g, FIRE.x, FIRE.y - 3, 12 + Math.sin(time * 3) * 2, [220, 190, 255], 0.8)
        px(g, FIRE.x - 4, FIRE.y + 1, '#2a2236', 9, 2)
        px(g, FIRE.x - 2, FIRE.y - 5, '#b89ae8', 5, 6)
        px(g, FIRE.x - 1, FIRE.y - 7 - (Math.floor(time * 7) % 2), '#e8dcff', 3, 5)
        for (const f of s.figures) {
          for (let row = 0; row < 10; row += 1) {
            const half = row < 3 ? 1 : 1 + Math.floor((row - 2) / 2)
            px(g, f.x - half, f.y - 9 + row, '#0a0612', half * 2 + 1, 1)
          }
        }
        for (const w of s.free) {
          const y = w.y + Math.sin(w.ph * 2) * 1.5
          glow(g, w.x, y, 4, [210, 180, 255], 0.7)
          px(g, w.x, y, '#efe4ff')
        }
        s.line.forEach((w, i) => {
          const stranger = s.stranger === i
          glow(g, w.x, w.y, 3.5, stranger ? [160, 220, 255] : [230, 200, 255], 0.7)
          px(g, w.x, w.y, stranger ? '#d8f4ff' : '#f4ecff')
          if (stranger) px(g, w.x, w.y + 1, '#1a2440')
        })
        for (const p of s.puffs) glow(g, p.x, p.y, 3, [240, 220, 255], 1 - p.t)
        if (!(s.hurt > 0 && Math.floor(time * 10) % 2)) {
          px(g, s.x - 1, s.y - 3, '#d8d0e8', 3, 4)
          px(g, s.x - 1, s.y - 4, '#ece6f6', 2, 1)
        }
        // the mist thickens, closing in round you
        const r = sight()
        g.fillStyle = 'rgba(16,10,30,0.55)'
        for (let y = 0; y < H; y += 2) {
          for (let x = (y / 2) % 2; x < W; x += 2) {
            if (Math.hypot(x - s.x, (y - s.y) * 1.2) > r && Math.hypot(x - FIRE.x, y - FIRE.y) > 16) g.fillRect(x, y, 2, 2)
          }
        }
        for (let i = 0; i < LIVES; i += 1) px(g, 4 + i * 5, 4, i < s.lives ? '#efe4ff' : '#2a2238', 3, 2)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : !s.started
            ? 'Steer to begin. Gather wisps, then bring them to the fire.'
            : s.line.length
              ? `a line of ${s.line.length} · ×${mult(s.line.length)} at the fire`
              : s.hurt > 0
                ? s.message
                : 'Gather the wisps.',
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {},
    }
  },

  /** The keepsake: your longest line, drawn as a ribbon of dots. */
  drawKeepsake(g, { longest = 0 }, w, h) {
    const n = Math.min(longest, 60)
    for (let i = 0; i < n; i += 1) {
      const t = i / Math.max(1, n - 1)
      const x = 4 + t * (w - 8)
      const y = h / 2 + Math.sin(t * Math.PI * 3) * (h / 3) * (1 - t * 0.4)
      g.fillStyle = i % 5 === 4 ? '#7a5aa8' : '#3a2414'
      g.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
  },
}
