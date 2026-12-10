/**
 * Moth to the Lantern (the Left Lantern, at night). You're a moth circling the lantern, as moths do.
 * Hold to flutter outward; let go and the light draws you in. Gather the motes of light: the nearer
 * the flame, the more each is worth, but touch the flame and you're done, and drift too far out and
 * you're lost in the dark. Falling leaves knock you about (three and you're down). It gets quicker.
 *
 * The haunting: past your best ever, the flame turns to watch you. Only you see it.
 */
const W = 160
const H = 120
const CX = 80
const CY = 62
const FLAME = 8 // closer than this and you're burnt
const DARK = 56 // further than this and you're lost

function glowCanvas() {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  const img = g.createImageData(W, H)
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  const stops = [
    [0, [255, 214, 150]],
    [0.18, [204, 140, 70]],
    [0.4, [92, 58, 40]],
    [0.7, [30, 22, 34]],
    [1, [8, 8, 18]],
  ]
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const d = Math.min(1, Math.hypot(x - CX, y - CY) / (DARK + 14))
      const t = d + ((bayer[(y % 4) * 4 + (x % 4)] / 16) - 0.5) * 0.08
      let k = 0
      while (k < stops.length - 2 && t > stops[k + 1][0]) k += 1
      const [t0, a] = stops[k]
      const [t1, b] = stops[k + 1]
      const f = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)))
      const step = Math.round(f * 3) / 3 // banded, like the woods' light
      const i = (y * W + x) * 4
      for (let ch = 0; ch < 3; ch += 1) img.data[i + ch] = a[ch] + (b[ch] - a[ch]) * step
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  // the edge of the dark: a faint ring of motes you mustn't pass
  g.fillStyle = 'rgba(120, 110, 150, 0.35)'
  for (let a = 0; a < Math.PI * 2; a += 0.11) g.fillRect(Math.round(CX + Math.cos(a) * DARK), Math.round(CY + Math.sin(a) * DARK), 1, 1)
  return c
}

const MOTE_COLORS = ['#7d6d4c', '#a8894f', '#d1aa5c', '#f0cf7c', '#fff3c4']

export const MOTH = {
  id: 'moth',
  title: 'Moth to the Lantern',
  size: [W, H],
  help: 'Hold Space (or touch) to flutter out · let go to drift in',
  fieldNote: "Moths don't aim for the light. They keep their backs to it, and so they circle.",
  sounds: ['night', 'flame', 'flutter', 'burn', 'leaf'],

  create({ sound, personalBest, finish, rng = Math.random }) {
    const backdrop = glowCanvas()
    let s
    function reset() {
      s = {
        t: 0,
        theta: -Math.PI / 2,
        r: 30,
        vr: 0,
        omega: 1.1,
        lives: 3,
        score: 0,
        streak: 0,
        motes: [],
        leaves: [],
        puffs: [],
        gust: 0,
        moteT: 0.3,
        leafT: 2.2,
        gustT: 8,
        hurt: 0,
        flutterT: 0,
        flap: 0,
        over: false,
        started: false, // circling quietly until you first flutter
        haunted: false,
        message: '',
      }
    }
    reset()
    sound.loop('night', { volume: 0.45 })
    sound.loop('flame', { volume: 0.25 })

    const moth = () => ({ x: CX + Math.cos(s.theta) * s.r, y: CY + Math.sin(s.theta) * s.r })
    const mult = () => Math.min(3, 1 + Math.floor(s.streak / 6) * 0.5)

    function end(reason) {
      s.over = true
      s.message = { flame: 'Too near the flame.', dark: 'Lost in the dark.', leaves: 'Knocked down by the leaves.' }[reason]
      if (reason === 'flame') sound.play('burn', { volume: 0.8 })
      finish({ score: s.score, keepsake: { seed: (s.score * 7919 + 17) % 100003, score: s.score }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        if (!s.started) {
          s.theta += 1.1 * dt
          s.flap += dt * 10
          if (input.held || input.pressed) s.started = true
          return
        }
        s.t += dt
        s.omega = Math.min(2.6, 1.1 + s.t * 0.03)
        s.vr += (input.held ? 64 : -40) * dt
        if (s.gust > 0) s.vr += 46 * dt
        s.vr *= 1 - 1.6 * dt
        s.vr = Math.max(-42, Math.min(42, s.vr))
        s.r += s.vr * dt
        s.theta += s.omega * dt
        s.flap += dt * (input.held ? 22 : 12)
        s.hurt = Math.max(0, s.hurt - dt)
        if (input.held && (s.flutterT -= dt) <= 0) {
          s.flutterT = 0.32
          sound.play('flutter', { volume: 0.18, rate: 0.9 + rng() * 0.3 })
        }
        const m = moth()

        // motes of light, ahead of you round the circle
        if ((s.moteT -= dt) <= 0) {
          s.moteT = 0.45 + rng() * 0.5
          const a = s.theta + 0.8 + rng() * 2.2
          const r = 12 + rng() * 42
          s.motes.push({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r, value: 1 + Math.floor(4 * (1 - (r - 12) / 42)), life: 6, born: s.t })
        }
        for (let i = s.motes.length - 1; i >= 0; i -= 1) {
          const mote = s.motes[i]
          mote.life -= dt
          if (Math.hypot(mote.x - m.x, mote.y - m.y) < 4.5) {
            s.score += Math.round(mote.value * mult())
            s.streak += 1
            sound.chime(392 * 2 ** ((mote.value + (s.streak % 5)) / 12), { volume: 0.06 + mote.value * 0.015, duration: 0.5 })
            s.puffs.push({ x: mote.x, y: mote.y, t: 0, color: MOTE_COLORS[mote.value - 1] })
            s.motes.splice(i, 1)
          } else if (mote.life <= 0) {
            s.motes.splice(i, 1)
          }
        }

        // leaves falling through
        if ((s.leafT -= dt) <= 0) {
          s.leafT = Math.max(0.55, 1.8 - s.t * 0.02) * (0.7 + rng() * 0.6)
          s.leaves.push({ x: 10 + rng() * 140, y: -4, vy: 12 + rng() * 10 + s.t * 0.15, sway: 2 + rng() * 5, phase: rng() * 6, gold: rng() < 0.5 })
        }
        for (let i = s.leaves.length - 1; i >= 0; i -= 1) {
          const leaf = s.leaves[i]
          leaf.y += leaf.vy * dt
          leaf.phase += dt * 2
          const lx = leaf.x + Math.sin(leaf.phase) * leaf.sway
          if (!leaf.spent && s.hurt <= 0 && Math.hypot(lx - m.x, leaf.y - m.y) < 3.6) {
            leaf.spent = true
            s.lives -= 1
            s.hurt = 1.2
            s.streak = 0
            s.vr += 18
            sound.play('leaf', { volume: 0.5 })
            if (s.lives <= 0) return end('leaves')
          }
          if (leaf.y > H + 6) s.leaves.splice(i, 1)
        }

        // now and then a gust pushes you out
        if ((s.gustT -= dt) <= 0) {
          s.gust = 1
          s.gustT = 7 + rng() * 6
        }
        s.gust -= dt
        s.puffs = s.puffs.filter((p) => (p.t += dt) < 0.4)

        if (s.r < FLAME) return end('flame')
        if (s.r > DARK) return end('dark')
        if (!s.haunted && personalBest != null && s.score > Math.max(80, personalBest)) s.haunted = true
      },

      draw(g, time) {
        g.drawImage(backdrop, 0, 0)
        // the lantern
        const flick = Math.floor(time * 9) % 3
        g.fillStyle = '#4d3a47'
        g.fillRect(CX - 3, CY - 7, 7, 1)
        g.fillRect(CX - 3, CY + 4, 7, 1)
        g.fillRect(CX - 3, CY - 6, 1, 10)
        g.fillRect(CX + 3, CY - 6, 1, 10)
        g.fillRect(CX, CY - 9, 1, 2)
        g.fillStyle = '#ffd99a'
        g.fillRect(CX - 2, CY - 6, 5, 10)
        g.fillStyle = ['#ffcf73', '#fff3c4', '#ff9447'][flick]
        g.fillRect(CX - 1, CY - 3 + (flick === 1 ? -1 : 0), 3, 5)
        g.fillStyle = '#fffbe8'
        g.fillRect(CX, CY - 1, 1, 2)
        if (s.haunted) {
          // the flame turns to watch you
          const m = moth()
          const a = Math.atan2(m.y - CY, m.x - CX)
          g.fillStyle = '#1a0c08'
          g.fillRect(CX - 1 + Math.round(Math.cos(a)), CY - 2 + Math.round(Math.sin(a)), 1, 1)
          g.fillRect(CX + 1 + Math.round(Math.cos(a)), CY - 2 + Math.round(Math.sin(a)), 1, 1)
        }
        // motes
        for (const mote of s.motes) {
          const twinkle = Math.sin(time * 8 + mote.x) > 0.6
          g.fillStyle = MOTE_COLORS[mote.value - 1]
          g.fillRect(Math.round(mote.x), Math.round(mote.y), 1, 1)
          if (twinkle || mote.value >= 4) {
            g.fillRect(Math.round(mote.x) - 1, Math.round(mote.y), 1, 1)
            g.fillRect(Math.round(mote.x) + 1, Math.round(mote.y), 1, 1)
          }
        }
        for (const p of s.puffs) {
          const d = Math.round(p.t * 12)
          g.fillStyle = p.color
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) g.fillRect(Math.round(p.x) + dx, Math.round(p.y) + dy, 1, 1)
        }
        // leaves
        for (const leaf of s.leaves) {
          const lx = Math.round(leaf.x + Math.sin(leaf.phase) * leaf.sway)
          const ly = Math.round(leaf.y)
          const flip = Math.sin(leaf.phase * 2) > 0
          g.fillStyle = leaf.spent ? '#3a2a24' : leaf.gold ? '#c9ab45' : '#93492c'
          g.fillRect(lx - 1, ly, 3, 1)
          g.fillRect(lx + (flip ? 1 : -1), ly - 1, 1, 1)
          g.fillStyle = leaf.gold ? '#7a6524' : '#4a2220'
          g.fillRect(lx, ly + 1, 1, 1)
        }
        // a gust: streaks blowing out from the light
        if (s.gust > 0) {
          g.fillStyle = 'rgba(200, 200, 230, 0.35)'
          for (let i = 0; i < 10; i += 1) {
            const a = i * 0.63 + time
            const r = 20 + ((time * 40 + i * 13) % 40)
            g.fillRect(Math.round(CX + Math.cos(a) * r), Math.round(CY + Math.sin(a) * r), 2, 1)
          }
        }
        // you
        if (!s.over && !(s.hurt > 0 && Math.floor(time * 12) % 2)) {
          const m = moth()
          const x = Math.round(m.x)
          const y = Math.round(m.y)
          const open = Math.sin(s.flap) > 0
          g.fillStyle = '#e2d6bf'
          g.fillRect(x, y - 1, 1, 3)
          g.fillStyle = '#b9aa8f'
          if (open) {
            g.fillRect(x - 2, y - 1, 2, 2)
            g.fillRect(x + 1, y - 1, 2, 2)
          } else {
            g.fillRect(x - 1, y, 1, 2)
            g.fillRect(x + 1, y, 1, 2)
          }
        }
        // lives: three dots of wing-dust
        for (let i = 0; i < 3; i += 1) {
          g.fillStyle = i < s.lives ? '#e2d6bf' : '#2a2633'
          g.fillRect(4 + i * 4, 4, 2, 2)
        }
        if (mult() > 1) {
          g.fillStyle = '#f0cf7c'
          for (let i = 0; i < (mult() - 1) * 2; i += 1) g.fillRect(W - 6 - i * 3, 4, 2, 2)
        }
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over ? s.message : !s.started ? 'Hold to flutter out, let go to drift in.' : mult() > 1 ? `×${mult()}` : '',
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
        sound.stopLoop('flame')
      },
    }
  },

  /** The keepsake: a moth whose wings grew from your score. */
  drawKeepsake(g, { seed }, w, h) {
    let x = seed || 1
    const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647)
    const browns = ['#3a2a20', '#5a4232', '#7c6048', '#a3866a', '#cbb394']
    const cx = Math.floor(w / 2)
    const cy = Math.floor(h / 2)
    const spots = Array.from({ length: 3 + Math.floor(rand() * 4) }, () => [rand() * 0.8 + 0.1, rand() * 0.8 + 0.1, rand()])
    const band = rand() * 0.6 + 0.2
    for (let y = -h / 2; y < h / 2; y += 1) {
      for (let dx = 1; dx < w / 2; dx += 1) {
        const u = dx / (w / 2)
        const v = (y + h / 2) / h
        const fore = v < 0.6 && u < 1 - v * 0.6 && u > 0.05
        const hind = v >= 0.5 && u < 0.75 - (v - 0.5) * 0.9
        if (!fore && !hind) continue
        let c = browns[Math.floor((fore ? 0.35 + u * 0.4 : 0.2 + v * 0.3) * browns.length)]
        if (Math.abs(u - band) < 0.05 && fore) c = browns[4]
        for (const [su, sv, k] of spots) if (Math.hypot(u - su, v - sv) < 0.07 + k * 0.04) c = k > 0.6 ? '#e6d2a0' : '#2a1d16'
        g.fillStyle = c
        g.fillRect(cx + dx, cy + y, 1, 1)
        g.fillRect(cx - dx, cy + y, 1, 1)
      }
    }
    g.fillStyle = '#2a1d16'
    g.fillRect(cx - 1, cy - h / 4, 2, h / 2)
  },
}
