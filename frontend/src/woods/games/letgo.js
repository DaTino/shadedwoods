/**
 * Let Go (Seedsilk Meadow). You're a milkweed seed in a split pod. Let go when the wind's right, then
 * ride it down: lean your silk (← →) to go faster or slower, spread it (↑) to float, or draw it in
 * (↓, or hold Space) to drop. Warm air rising off the meadow lifts you; land softly on bare ground past
 * tonight's marker stone and the next seed's stone is further out. Come down in the grass, short of
 * the stone, too hard, or knocked down, and that seed is gone; the pod has three.
 *
 * Further out the warm air thins and the sky gets busier: spider webs and crows, then swallows swooping
 * across, cool downdrafts, thistles standing up out of the grass, and passing showers that weigh your
 * silk down.
 *
 * Together: where seeds came down tonight, little milkweed shoots show in the meadow for everyone.
 * The haunting: another seed drifts beside you the whole way, and lands exactly where you do.
 */
import { banded, clamp, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const GROUND = 104
export const POD = { x: 24, y: 62 }
export const SEEDS = 3
export const SILK = { spread: 8, open: 15, drawn: 34 } // how fast you sink, px a second, as you hold your silk
export const HARD = 27 // land faster than this and it's too hard
const AIR = 16 // the wind across the meadow
const LEAN = 10
const TOP = 8

/** How far out the stone is for seed n (1 the first). */
export const markerFor = (n) => 140 + 90 * (n - 1)

/**
 * The meadow for seed n: bare patches (always one just past the stone), warm air that thins out the
 * further you go, and the things in the sky, more of them further out. The same for everyone tonight.
 */
export function meadowFor(day, n) {
  const r = seeded(day, 'letgo', n)
  const marker = markerFor(n)
  const stone = POD.x + marker // where it stands (everything here is measured along the meadow)
  const long = stone + 300
  const far = (x) => clamp(x / 700 + 0.1 * (n - 1), 0, 1.4) // how far out this is, counting the seed
  const m = { n, marker, stone, long, bare: [], thermals: [], webs: [], crows: [], swallows: [], downdrafts: [], thistles: [], rain: [] }
  for (let x = 70; x < long; x += 40 + r() * 70) m.bare.push({ from: Math.round(x), to: Math.round(x + 16 + r() * 20) })
  // always a bare patch just past the stone
  m.bare = m.bare.filter((b) => b.to < stone + 2 || b.from > stone + 46)
  m.bare.push({ from: stone + 8, to: stone + 40 })
  m.bare.sort((a, b) => a.from - b.from)
  for (let x = 70; x < long; x += 55 + r() * 60 + far(x) * 60) {
    if (r() < far(x) * 0.3) continue // further out, the warm air thins
    m.thermals.push({ x: Math.round(x), w: 12 + Math.round(r() * 12), lift: (25 - 8 * Math.min(1, far(x))) * (0.85 + r() * 0.3) })
  }
  const every = (from, gap, add) => {
    for (let x = from; x < long; x += gap * (1.3 - Math.min(1, far(x))) * (0.7 + r() * 0.6)) add(Math.round(x))
  }
  every(170, 280, (x) => m.webs.push({ x, y: Math.round(52 + r() * 40), r: 5 + Math.round(r() * 3) }))
  every(230, 340, (x) => m.crows.push({ x, y: Math.round(28 + r() * 36), phase: r() * 6 }))
  every(260, 300, (x) => far(x) > 0.4 && m.swallows.push({ x, y: Math.round(36 + r() * 40), phase: r() * 4 }))
  every(200, 220, (x) => far(x) > 0.25 && m.downdrafts.push({ x, w: 14 + Math.round(r() * 12), sink: 10 + r() * 8 }))
  every(180, 170, (x) => far(x) > 0.3 && !m.bare.some((b) => x >= b.from - 4 && x <= b.to + 4) && m.thistles.push({ x, h: 14 + Math.round(r() * 12) }))
  every(320, 400, (x) => far(x) > 0.55 && m.rain.push({ x, w: 40 + Math.round(r() * 30), sink: 10 }))
  return m
}

function backdrop() {
  return paint(W, H, (x, y) => banded([[0, '#1a1c30'], [0.7, '#3a3240'], [1, '#5a4438']], y / GROUND, x, y, { spread: 0.08 }))
}

export const LET_GO = {
  id: 'letgo',
  title: 'Let Go',
  size: [W, H],
  controls: 'dirs',
  help: 'Space (or tap) to let go when the wind is high · ← → lean · ↑ spread your silk to float · ↓ (or hold Space) to drop · land softly on bare ground past the stone',
  fieldNote: 'One milkweed pod can hold a couple of hundred seeds, each with its own silk.',
  sounds: ['leaf', 'flutter'],

  create({ sound, finish, day = 'today', place = 'clearing_17', traces = null, rng = Math.random }) {
    const back = backdrop()
    let shoots = []
    traces?.list('milkweed', place).then((list) => (shoots = (list || []).map((t) => t.data?.d).filter((d) => typeof d === 'number')))
    let s

    function newSeed() {
      Object.assign(s, { phase: 'pod', wind: 0, x: POD.x, y: POD.y, vx: 0, vy: 0, silk: 'open', path: [], pathT: 0, downT: 0, twinOff: 0 })
    }

    function startLevel(n) {
      s.n = n
      s.field = meadowFor(day, n)
      newSeed()
    }

    function reset() {
      s = { t: 0, seeds: SEEDS, score: 0, over: false, message: '', said: '', saidT: 0, twin: rng() < 0.4, best: 0 }
      startLevel(1)
    }
    reset()

    const say = (text, t = 2.5) => {
      s.said = text
      s.saidT = t
    }
    const windNow = () => 0.5 + Math.sin(s.t * 1.7) * 0.35 + Math.sin(s.t * 4.1) * 0.15
    const crowAt = (c) => ({ x: c.x + Math.sin(s.t * 0.8 + c.phase) * 30, y: c.y + Math.sin(s.t * 1.3 + c.phase) * 8 })
    /** A swallow sweeps right to left across its stretch every few seconds, in a long dip. */
    const swallowAt = (sw) => {
      const u = ((s.t * 0.7 + sw.phase) % 1.6) / 1.6 // 0 → 1 across the sweep
      return { x: sw.x + 60 - u * 120, y: sw.y + Math.sin(u * Math.PI) * 18 }
    }
    const inRain = (x) => s.field.rain.some((r) => x >= r.x && x <= r.x + r.w)

    /** A seed comes down, or is knocked down. Past the stone on bare ground, softly: the next seed's stone is further out. */
    function down(why) {
      const f = s.field
      const d = Math.round(s.x - POD.x)
      const onBare = f.bare.some((b) => s.x >= b.from && s.x <= b.to)
      const soft = s.vy < HARD
      const past = s.x >= f.stone
      const good = !why && onBare && soft && past
      s.phase = 'down'
      s.downT = 2.6
      s.best = Math.max(s.best, d)
      if (good) {
        const n = s.n
        s.score += 100 * n + Math.round(s.x - f.stone)
        traces?.leave('milkweed', place, { d })
        ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + 3 + n), { volume: 0.05, delay: i * 0.1 }))
        say(`Down softly past the stone, ${d} paces out. It will take root.`, 2.6)
        s.next = n + 1
        return
      }
      s.seeds -= 1
      s.next = s.n
      sound.play('leaf', { volume: 0.3, rate: 0.6 })
      const what = why || (!soft ? 'Down too hard.' : !onBare ? 'Down in the tall grass.' : 'Down softly, but short of the stone.')
      if (s.seeds <= 0) {
        s.over = true
        s.message = `${what} The pod is empty: ${s.n - 1} stone${s.n === 2 ? '' : 's'} passed, ${s.best} paces at the furthest.`
        finish({ score: s.score, keepsake: { path: s.path, d: s.best }, message: s.message })
        return
      }
      say(`${what} ${s.seeds} seed${s.seeds === 1 ? '' : 's'} left in the pod.`, 2.6)
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        const f = s.field

        if (s.phase === 'down') {
          if ((s.downT -= dt) <= 0) {
            if (s.next !== s.n) startLevel(s.next)
            else newSeed()
          }
          return
        }
        if (s.phase === 'pod') {
          s.wind = windNow()
          if (input.pressed) {
            s.phase = 'fly'
            s.vx = 12 + s.wind * 26
            s.vy = -8 - s.wind * 18 // a good gust carries you up and away
            sound.play('flutter', { volume: 0.2, rate: 1.6 })
          }
          return
        }

        // your silk: lean, spread, or drawn in; or a finger held where you want to go
        let lean = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let silk = input.down || input.space ? 'drawn' : input.up ? 'spread' : 'open'
        if (input.touching && input.pointer) {
          const cam = clamp(s.x - 50, 0, f.long - W)
          const dx = input.pointer.x + cam - s.x
          const dy = input.pointer.y - s.y
          lean = Math.abs(dx) > 6 ? Math.sign(dx) : 0
          silk = dy > 14 ? 'drawn' : dy < -14 ? 'spread' : 'open'
        }
        s.silk = silk
        const air = AIR + Math.sin(s.t * 0.7) * 5
        s.vx += (air + lean * LEAN - s.vx) * 1.2 * dt
        let sink = SILK[silk]
        for (const th of f.thermals) if (Math.abs(s.x - th.x) < th.w) sink -= th.lift
        for (const dd of f.downdrafts) if (Math.abs(s.x - dd.x) < dd.w) sink += dd.sink
        if (inRain(s.x)) sink += 10
        // spread silk catches the air quickly; drawn in, you drop (but a seed can only fall so fast)
        s.vy += (sink - s.vy) * (silk === 'spread' ? 3.2 : silk === 'drawn' ? 2.2 : 1.8) * dt
        s.vy = Math.min(s.vy, 42)
        s.x += s.vx * dt
        s.y += s.vy * dt
        if (s.y < TOP) {
          s.y = TOP
          s.vy = Math.max(0, s.vy)
        }
        if ((s.pathT += dt) > 0.4) {
          s.pathT = 0
          s.path.push([Math.round(s.x), Math.round(s.y)])
          if (s.path.length > 80) s.path.splice(0, 2)
        }
        if (s.twin) s.twinOff = Math.sin(s.t * 1.1) * 6

        // what's in the way
        for (const w of f.webs) if (Math.hypot(s.x - w.x, s.y - w.y) < w.r) return down('Caught in a spider’s web.')
        for (const c of f.crows) {
          const p = crowAt(c)
          if (Math.hypot(s.x - p.x, s.y - p.y) < 5) return down('A crow’s wing knocked you down.')
        }
        for (const sw of f.swallows) {
          const p = swallowAt(sw)
          if (Math.hypot(s.x - p.x, s.y - p.y) < 5) return down('A swallow snapped you out of the air.')
        }
        for (const th of f.thistles) if (Math.abs(s.x - th.x) < 3 && s.y > GROUND - th.h - 3) return down('Snagged on a thistle.')
        if (s.y >= GROUND - 1) return down()
        if (s.x >= f.long - 10) return down()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const f = s.field
        const cam = Math.round(clamp(s.x - 50, 0, f.long - W))
        const sx = (x) => Math.round(x - cam)
        for (let k = 0; k < 18; k += 1) px(g, (k * 53 - cam * 0.2 + W * 4) % W, (k * 17) % 40, '#b8bcd0') // stars
        // showers: a low cloud, and rain under it
        for (const r of f.rain) {
          const x = sx(r.x)
          if (x > W || x + r.w < 0) continue
          px(g, x, 12, 'rgba(30,32,44,0.9)', r.w, 6)
          px(g, x + 4, 9, 'rgba(30,32,44,0.9)', r.w - 8, 3)
          for (let k = 0; k < r.w / 3; k += 1) {
            const rx = x + ((k * 7) % r.w)
            const ry = 18 + ((time * 90 + k * 23) % (GROUND - 18))
            px(g, rx, ry, 'rgba(150,170,200,0.45)', 1, 3)
          }
        }
        // the meadow: tall grass, and the bare patches
        for (let x = 0; x < W; x += 1) {
          const wx = x + cam
          const bare = f.bare.some((b) => wx >= b.from && wx <= b.to)
          px(g, x, GROUND, bare ? '#5a4632' : '#3a4a2a', 1, H - GROUND)
          if (bare) {
            if ((wx * 5) % 7 === 0) px(g, x, GROUND, '#6e5840')
          } else if ((wx * 7) % 5 < 3) px(g, x, GROUND - 3 - ((wx * 13) % 5) + Math.round(Math.sin(time * 2 + wx * 0.3)), '#5a6a34', 1, 4)
        }
        // shoots where seeds came down tonight
        for (const d of shoots) {
          const x = sx(POD.x + d)
          if (x < -2 || x > W + 2) continue
          px(g, x, GROUND - 4, '#6aa040', 1, 4)
          px(g, x - 1, GROUND - 4, '#6aa040')
          px(g, x + 1, GROUND - 3, '#6aa040')
        }
        // the marker stone, with its chalk mark
        const mx = sx(f.stone)
        if (mx > -6 && mx < W + 6) {
          px(g, mx - 2, GROUND - 11, '#6a6a70', 5, 11)
          px(g, mx - 1, GROUND - 12, '#7a7a80', 3, 1)
          px(g, mx, GROUND - 9, '#e8e4d8', 1, 4)
        }
        for (const th of f.thistles) {
          const x = sx(th.x)
          if (x < -4 || x > W + 4) continue
          px(g, x, GROUND - th.h, '#4a5a34', 1, th.h)
          px(g, x - 1, GROUND - th.h - 2, '#8a5aa0', 3, 2)
          px(g, x - 1, GROUND - th.h, '#5a6a3a', 3, 1)
        }
        // warm air rising; cool air falling
        for (const th of f.thermals) {
          const x = sx(th.x)
          if (x < -th.w || x > W + th.w) continue
          const a = clamp(th.lift / 30, 0.08, 0.3)
          for (let k = 0; k < 6; k += 1) px(g, x - th.w / 2 + ((k * 7) % th.w), GROUND - ((time * 30 + k * 19) % 90), `rgba(255,220,170,${a.toFixed(2)})`, 1, 3)
        }
        for (const dd of f.downdrafts) {
          const x = sx(dd.x)
          if (x < -dd.w || x > W + dd.w) continue
          for (let k = 0; k < 6; k += 1) px(g, x - dd.w / 2 + ((k * 7) % dd.w), 10 + ((time * 40 + k * 17) % 90), 'rgba(170,200,230,0.2)', 1, 3)
        }
        for (const w of f.webs) {
          const x = sx(w.x)
          if (x < -12 || x > W + 12) continue
          for (let k = 0; k < 8; k += 1) {
            const a = (k / 8) * Math.PI * 2
            for (let d = 1; d < w.r; d += 2) px(g, x + Math.cos(a) * d, w.y + Math.sin(a) * d, 'rgba(210,215,230,0.5)')
          }
        }
        for (const c of f.crows) {
          const p = crowAt(c)
          const x = sx(p.x)
          const y = Math.round(p.y)
          if (x < -6 || x > W + 6) continue
          const flap = Math.floor(time * 8 + c.phase) % 2
          px(g, x - 2, y, '#0a0a0e', 5, 2)
          px(g, x - 5, y - flap, '#0a0a0e', 3, 1)
          px(g, x + 3, y - flap, '#0a0a0e', 3, 1)
        }
        for (const sw of f.swallows) {
          const p = swallowAt(sw)
          const x = sx(p.x)
          const y = Math.round(p.y)
          if (x < -6 || x > W + 6) continue
          px(g, x - 1, y, '#1a1a2a', 3, 1) // body
          px(g, x - 3, y - 1, '#1a1a2a', 2, 1) // wings swept back
          px(g, x + 2, y - 1, '#1a1a2a', 2, 1)
          px(g, x + 2, y + 1, '#1a1a2a') // the forked tail
          px(g, x + 3, y + 2, '#1a1a2a')
          px(g, x - 1, y, '#c86040') // a rusty throat
        }
        // the pod, on its stalk
        px(g, sx(POD.x) + 2, POD.y + 4, '#5a6a3a', 1, GROUND - POD.y - 4)
        px(g, sx(POD.x) - 1, POD.y + 1, '#7a7a4a', 5, 4)
        // your shadow on the ground, so you can see where you'll come down
        if (s.phase === 'fly') px(g, sx(s.x) - 1, GROUND - 1, 'rgba(10,10,14,0.5)', 3, 1)
        const seed = (x, y, alpha, silk = 'open') => {
          g.globalAlpha = alpha
          px(g, x, y, '#6a4a2a', 2, 1)
          const span = silk === 'spread' ? 7 : silk === 'drawn' ? 3 : 5
          for (let k = 0; k < span; k += 1) px(g, x + 1 - Math.floor(span / 2) + k, y - 2 - (k % 2) - (silk === 'drawn' ? 1 : 0), '#f0ece0')
          g.globalAlpha = 1
        }
        seed(sx(s.x), Math.round(s.y), 1, s.silk)
        if (s.twin && s.phase === 'fly') seed(sx(s.x) + 4, Math.round(s.y + s.twinOff), 0.4, s.silk)
        if (s.phase === 'down' && s.twin) seed(sx(s.x) + 1, Math.round(s.y) - 1, 0.4) // landed exactly where you did
        if (s.phase === 'pod') {
          px(g, 4, 10, '#1a1410', 40, 3)
          px(g, 4, 10, '#e8e0c8', Math.round(40 * s.wind), 3)
        }
        // seeds left in the pod
        for (let k = 0; k < SEEDS; k += 1) px(g, 4 + k * 5, 4, k < s.seeds ? '#f0ece0' : '#3a3440', 3, 2)
      },

      status: () => {
        const f = s.field
        const d = Math.round(s.x - POD.x)
        return {
          score: s.score,
          over: s.over,
          message: s.over
            ? s.message
            : s.saidT
              ? s.said
              : s.phase === 'pod'
                ? `Seed ${s.n}: the stone is ${f.marker} paces out. Let go when the wind is high.`
                : s.x < f.stone
                  ? `${d} paces · the stone at ${f.marker}`
                  : `${d} paces · past the stone: come down on bare ground`,
        }
      },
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
