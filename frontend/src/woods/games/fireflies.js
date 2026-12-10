/**
 * Firefly Jar (Mossy Clearing, at night). Fireflies blink over the pool, each colour in its own
 * code. Catch them while they're lit, and only then; the same colour in a row builds a streak. A
 * minute to fill the jar, and it gets harder as the flashes shorten and the fireflies quicken.
 * Some pairs of lights in the dark aren't fireflies but eyes. Leave those alone.
 *
 * Together: the swarm comes from the clock, so everyone at the pool catches from the same one, and
 * every jar filled tonight warms the pool's light a little, for everyone.
 * The haunting: the eyes. Catch one and your jar glows cold blue for the rest of the night (on this
 * device, for you alone).
 */
import { banded, clamp, deviceCount, disc, glow, line, note, paint, px, rgb, sharedClock } from './kit.js'

const W = 160
const H = 120
const ROUND = 60
const POOL = { x: 80, y: 66, rx: 52, ry: 24 }

// each kind flashes its own code: [on, off, on, off, …] in seconds, then repeats
const KINDS = [
  { color: '#e6ff9e', code: [0.45, 1.3] },
  { color: '#ffd27a', code: [0.18, 0.16, 0.18, 1.1] },
  { color: '#9effd8', code: [0.9, 1.4] },
]

function backdrop() {
  return paint(W, H, (x, y) => {
    const dx = (x - POOL.x) / POOL.rx
    const dy = (y - POOL.y) / POOL.ry
    const d = Math.hypot(dx, dy)
    if (d < 1) {
      // the pool: black water holding a little sky
      const sky = y < POOL.y - 8 && (x * 7 + y * 13) % 97 === 0
      if (sky) return [170, 180, 200]
      return banded([[0, '#0b1a1d'], [0.8, '#081214'], [1, '#132a24']], d, x, y)
    }
    if (d < 1.25) return banded([[0, '#1d3a22'], [1, '#2c4a26']], (d - 1) / 0.25, x, y, { spread: 0.5 })
    // moss rising to the dark rim of the hollow
    const rim = y < 18 || y > 108 || x < 8 || x > 152
    if (rim) return banded([[0, '#0b130d'], [1, '#050806']], Math.min(1, Math.abs(d - 1.25)), x, y)
    return banded([[0, '#1a2c18'], [0.5, '#122014'], [1, '#0a120c']], clamp((d - 1.25) / 0.8, 0, 1), x, y, { spread: 0.3 })
  })
}

function litAt(kind, phase, t, squeeze) {
  const code = kind.code.map((v, i) => (i % 2 === 0 ? v * squeeze : v))
  const cycle = code.reduce((a, b) => a + b, 0)
  let u = (t + phase * cycle) % cycle
  for (let i = 0; i < code.length; i += 1) {
    if (u < code[i]) return i % 2 === 0
    u -= code[i]
  }
  return false
}

export const FIREFLY_JAR = {
  id: 'fireflyjar',
  title: 'Firefly Jar',
  size: [W, H],
  controls: 'dirs',
  help: 'Tap a firefly while it’s lit (or move the net with the arrows, Space to catch) · leave the eyes alone',
  fieldNote: 'Every kind of firefly flashes its own code.',
  sounds: ['night'],

  create({ sound, finish, day = 'today', place = 'clearing_1', traces = null, storage, now = () => Date.now() }) {
    const back = backdrop()
    let tally = 0
    traces?.tally('fireflyjar', place).then((n) => (tally = n ?? 0))
    const coldKey = `fireflyjar-cold-${day}`
    let cold = deviceCount(coldKey, 0, storage) > 0
    let s
    let swarm
    sound.loop('night', { volume: 0.4 })

    function reset() {
      swarm = sharedClock({ day, place, game: 'fireflyjar', period: 0.45, now })
      s = { t: 0, score: 0, jar: [0, 0, 0], count: 0, streak: 0, lastKind: -1, flies: [], eyes: [], puffs: [], net: { x: 80, y: 66 }, over: false, started: false, message: '' }
      // a few already out over the water
      for (let i = 0; i < 6; i += 1) spawn({ rand: Math.random, at: 0 }, true)
    }

    function spawn({ rand, at }, warm = false) {
      const r = rand()
      if (r < 0.06 && s.eyes.length < 2) {
        // eyes, low in the dark round the rim
        const side = rand() < 0.5 ? -1 : 1
        s.eyes.push({ x: 80 + side * (60 + rand() * 12), y: 30 + rand() * 70, age: at, life: 7 + rand() * 4, phase: rand() * 3 })
        return
      }
      if (!warm && r > 0.7) return
      const a = rand() * Math.PI * 2
      s.flies.push({
        kind: Math.floor(rand() * KINDS.length),
        x: POOL.x + Math.cos(a) * POOL.rx * rand() * 1.1,
        y: POOL.y + Math.sin(a) * POOL.ry * rand() * 1.1 - 8,
        vx: (rand() - 0.5) * 10,
        vy: (rand() - 0.5) * 5,
        wob: rand() * 6,
        phase: rand(),
        age: at,
        life: 7 + rand() * 6,
      })
    }
    reset()

    const squeeze = () => 1 - 0.45 * clamp(s.t / ROUND, 0, 1) // the flashes shorten as you go
    const quick = () => 1 + 0.8 * clamp(s.t / ROUND, 0, 1)
    const flyPos = (f) => ({ x: f.x + Math.sin(f.age * 1.3 + f.wob) * 4, y: f.y + Math.cos(f.age * 0.9 + f.wob) * 3 })

    function tryCatch(x, y) {
      let best = null
      for (const f of s.flies) {
        const p = flyPos(f)
        const d = Math.hypot(p.x - x, p.y - y)
        if (d < 6 && (!best || d < best.d)) best = { f, d, p }
      }
      for (const e of s.eyes) {
        const d = Math.min(Math.hypot(e.x - 2 - x, e.y - y), Math.hypot(e.x + 2 - x, e.y - y))
        if (d < 5 && (!best || d < best.d)) best = { eye: e, d }
      }
      s.puffs.push({ x, y, t: 0, miss: !best })
      if (!best) return
      if (best.eye) {
        s.streak = 0
        s.lastKind = -1
        s.eyes.splice(s.eyes.indexOf(best.eye), 1)
        if (!cold) {
          cold = true
          deviceCount(coldKey, 1, storage)
        }
        sound.chime(110, { volume: 0.08, duration: 1.4 })
        return
      }
      const { f } = best
      const lit = litAt(KINDS[f.kind], f.phase, f.age, squeeze())
      if (!lit) {
        // it saw you coming in the dark
        s.streak = 0
        f.vx = (f.x - x) * 6
        f.vy = -18
        f.fled = true
        return
      }
      s.flies.splice(s.flies.indexOf(f), 1)
      s.streak = f.kind === s.lastKind ? s.streak + 1 : 1
      s.lastKind = f.kind
      s.jar[f.kind] += 1
      s.count += 1
      s.score += Math.min(4, s.streak)
      sound.chime(note(f.kind * 2 + Math.min(4, s.streak), 392), { volume: 0.07, duration: 0.45 })
    }

    function end() {
      s.over = true
      s.message = s.count ? `${s.count} fireflies in the jar.` : 'The jar stayed dark.'
      if (s.count) traces?.addTally('fireflyjar', place, s.count).then((n) => n != null && (tally = n))
      finish({ score: s.score, keepsake: { jar: s.jar, cold }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        const tap = input.pressed && input.pointer ? input.pointer : null
        if (!s.started) {
          if (tap || input.taps.has('button') || input.up || input.down || input.left || input.right) s.started = true
          else return
        }
        s.t += dt
        s.net.x = clamp(s.net.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 70 * dt, 4, W - 4)
        s.net.y = clamp(s.net.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 70 * dt, 4, H - 4)
        if (input.pointer?.active) s.net = { x: input.pointer.x, y: input.pointer.y }
        if (tap) tryCatch(tap.x, tap.y)
        else if (input.taps.has('button')) tryCatch(s.net.x, s.net.y)
        for (const slot of swarm.poll()) spawn(slot)
        for (let i = s.flies.length - 1; i >= 0; i -= 1) {
          const f = s.flies[i]
          f.age += dt
          f.x += f.vx * dt * quick()
          f.y += f.vy * dt * quick()
          if (f.age > f.life || f.x < -8 || f.x > W + 8 || f.y < -8) s.flies.splice(i, 1)
        }
        for (let i = s.eyes.length - 1; i >= 0; i -= 1) if ((s.eyes[i].age += dt) > s.eyes[i].life) s.eyes.splice(i, 1)
        s.puffs = s.puffs.filter((p) => (p.t += dt) < 0.35)
        if (s.t >= ROUND) end()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // tonight's jars warm the pool's light
        const warmth = clamp(tally / 300, 0, 1)
        glow(g, POOL.x, POOL.y, 30, [Math.round(120 + 135 * warmth), Math.round(200 - 10 * warmth), Math.round(140 - 60 * warmth)], 0.35)
        for (const f of s.flies) {
          const p = flyPos(f)
          const kind = KINDS[f.kind]
          if (litAt(kind, f.phase, f.age, squeeze())) {
            glow(g, p.x, p.y, 4, rgb(kind.color), 0.9)
            px(g, p.x, p.y, kind.color)
            // and its light on the water below
            if (Math.hypot((p.x - POOL.x) / POOL.rx, (p.y + 6 - POOL.y) / POOL.ry) < 1) px(g, p.x, p.y + 6, 'rgba(230,255,180,0.35)')
          } else {
            px(g, p.x, p.y, '#1c2418')
          }
        }
        for (const e of s.eyes) {
          const open = Math.sin(e.age * 0.9 + e.phase) > -0.6
          if (!open) continue
          px(g, e.x - 2, e.y, '#e8f0a0')
          px(g, e.x + 2, e.y, '#e8f0a0')
        }
        for (const p of s.puffs) {
          const d = Math.round(p.t * 14)
          const c = p.miss ? 'rgba(200,200,200,0.4)' : '#fff6c8'
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) px(g, p.x + dx, p.y + dy, c)
        }
        // the net
        const n = s.net
        line(g, n.x - 3, n.y, n.x + 3, n.y, 'rgba(230,220,200,0.5)')
        line(g, n.x, n.y - 3, n.x, n.y + 3, 'rgba(230,220,200,0.5)')
        // the jar, filling with light (cold blue, if the eyes saw you)
        const jx = 142
        const jy = 92
        px(g, jx - 7, jy - 16, '#8a8f88', 14, 1)
        px(g, jx - 6, jy - 15, '#3a4440', 12, 1)
        px(g, jx - 7, jy - 14, '#5a6560', 1, 18)
        px(g, jx + 6, jy - 14, '#5a6560', 1, 18)
        px(g, jx - 7, jy + 4, '#5a6560', 14, 1)
        const fill = clamp(s.count / 30, 0, 1)
        const hue = cold ? [120, 170, 255] : [230, 255, 150]
        if (s.count) glow(g, jx, jy - 4, 8 + fill * 8, hue, 0.3 + fill * 0.6)
        for (let i = 0; i < Math.min(s.count, 40); i += 1) {
          const k = (i * 7919) % 97
          const on = Math.sin(time * 3 + k) > -0.2
          px(g, jx - 5 + (k % 11), jy + 2 - Math.floor((i / 40) * 16) - (k % 3), on ? (cold ? '#9ec4ff' : '#eaff9e') : '#2a3428')
        }
        // the minute, as a thread of light along the top
        const left = 1 - clamp(s.t / ROUND, 0, 1)
        px(g, 2, 2, '#1a2418', W - 4, 1)
        px(g, 2, 2, cold ? '#9ec4ff' : '#e6ff9e', Math.round((W - 4) * left), 1)
        if (!s.started) disc(g, 80, 108, 1, Math.floor(time * 2) % 2 ? '#e6ff9e' : '#3a4a30')
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over ? s.message : !s.started ? 'Catch them while they’re lit. Tap to begin.' : s.streak > 1 ? `same colour ×${s.streak}` : `${Math.ceil(ROUND - s.t)}s`,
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

  /** The keepsake: your brightest jar, its lights in the colours you caught. */
  drawKeepsake(g, { jar = [0, 0, 0], cold = false }, w, h) {
    const cx = Math.floor(w / 2)
    const total = jar.reduce((a, b) => a + b, 0)
    g.fillStyle = '#5a6560'
    g.fillRect(cx - 9, 8, 18, 1)
    g.fillRect(cx - 10, 9, 1, 34)
    g.fillRect(cx + 9, 9, 1, 34)
    g.fillRect(cx - 10, 43, 20, 1)
    g.fillStyle = '#8a8f88'
    g.fillRect(cx - 7, 5, 14, 3)
    if (cold) glow(g, cx, 28, 16, [120, 170, 255], 0.6)
    else if (total) glow(g, cx, 28, 16, [230, 255, 150], 0.4)
    let i = 0
    jar.forEach((n, kind) => {
      for (let k = 0; k < n && i < 60; k += 1, i += 1) {
        const r = (i * 7919 + 13) % 251
        g.fillStyle = cold ? '#9ec4ff' : KINDS[kind].color
        g.fillRect(cx - 8 + (r % 17), 41 - Math.floor((i / 60) * 30) - (r % 4), 1, 1)
      }
    })
  },
}
