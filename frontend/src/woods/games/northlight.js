/**
 * By Northlight (Northlight Heath, at night). The aurora's curtains sweep their light slowly across
 * the heath, and only where it falls can you see the berries. Pick the blue ones, not the red or
 * green, before the light moves on. A black bear is out picking too: if you're near it when the
 * light finds you both, you have to back away and leave some berries there. On nights when the
 * aurora is out over the woods, the light comes in brighter, wider sweeps.
 *
 * The haunting: a pail, half full, sits on a rock at the heath's edge. When you look back it's gone.
 */
import { banded, clamp, glow, note, paint, px, shadeFigure } from './kit.js'

const W = 160
const H = 120
const ROUND = 90

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y < 18) return banded([[0, '#04060c'], [1, '#0a1018']], y / 18, x, y)
    return banded([[0, '#0c100e'], [1, '#141812']], ((x * 5 + y * 3) % 11) / 11, x, y, { spread: 0.1 })
  })
}

export const BY_NORTHLIGHT = {
  id: 'northlight',
  title: 'By Northlight',
  size: [W, H],
  controls: 'dirs',
  help: '↑ ↓ ← → walk the heath (or tap where to go) · Space to pick · blue berries only · keep clear of the bear in the light',
  fieldNote: 'The northern lights are the sun’s wind meeting the upper air, sixty miles up and higher.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, aurora = false, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.3 })

    function scatter(n) {
      return Array.from({ length: n }, () => {
        const u = rng()
        return { x: 6 + rng() * (W - 12), y: 24 + rng() * (H - 30), kind: u < 0.68 ? 'blue' : u < 0.84 ? 'red' : 'green' }
      })
    }

    function reset() {
      s = {
        t: 0,
        me: { x: 80, y: 100 },
        target: null,
        berries: scatter(46),
        bear: { x: 30, y: 40, vx: 8, vy: 4, turn: 2 },
        pail: 0,
        stun: 0,
        backAway: 0,
        dropped: [],
        over: false,
        ghostPail: rng() < 0.6 ? { x: 150, y: 26, seen: false, dark: false, gone: false } : null,
        message: '',
      }
    }
    reset()

    const width = aurora ? 34 : 22
    const bright = aurora ? 1 : 0.75
    /** How much of the aurora's light falls here, 0–1. */
    function light(x, t = s.t) {
      // two curtains sweeping slowly back and forth over the heath (the second from a quarter-minute in)
      const a = W / 2 + Math.sin(t * 0.21) * (W / 2 - 14)
      const b = W / 2 + Math.sin(t * 0.13 + 2.4) * (W / 2 - 14)
      const k = (c) => Math.max(0, 1 - Math.abs(x - c) / width)
      return clamp((k(a) + (t > 15 || aurora ? k(b) : 0)) * bright, 0, 1)
    }

    function end() {
      s.over = true
      finish({ score: s.pail, keepsake: { pail: s.pail }, message: `The lights faded. ${s.pail} blueberries in your pail.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (s.t > ROUND) return end()
        s.stun = Math.max(0, s.stun - dt)
        const me = s.me
        if (input.pressed && input.pointer && !input.taps.has('button')) s.target = { x: input.pointer.x, y: input.pointer.y }
        let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0)
        if (dx || dy) s.target = null
        else if (s.target) {
          const d = Math.hypot(s.target.x - me.x, s.target.y - me.y)
          if (d < 2) s.target = null
          else {
            dx = (s.target.x - me.x) / d
            dy = (s.target.y - me.y) / d
          }
        }
        if (s.backAway > 0) {
          s.backAway -= dt
          const d = Math.hypot(me.x - s.bear.x, me.y - s.bear.y) || 1
          dx = (me.x - s.bear.x) / d
          dy = (me.y - s.bear.y) / d
        }
        const speed = s.stun > 0 ? 0 : 40
        me.x = clamp(me.x + dx * speed * dt, 4, W - 4)
        me.y = clamp(me.y + dy * speed * dt, 22, H - 4)
        // pick: the nearest berry you can see
        if (input.pressed && s.stun <= 0) {
          let best = null
          for (const b of s.berries) {
            const d = Math.hypot(b.x - me.x, b.y - me.y)
            if (d < 7 && light(b.x) > 0.25 && (!best || d < best.d)) best = { b, d }
          }
          if (best) {
            s.berries.splice(s.berries.indexOf(best.b), 1)
            if (best.b.kind === 'blue') {
              s.pail += 1
              sound.play('leaf', { volume: 0.15, rate: 1.8 })
              if (s.pail % 10 === 0) sound.chime(note(s.pail / 10 + 2), { volume: 0.05 })
            } else {
              s.pail = Math.max(0, s.pail - 1)
              s.stun = 0.4
              s.message = best.b.kind === 'red' ? 'A bunchberry: not for the pail.' : 'Not ripe yet.'
            }
          }
        }
        // the bear wanders, picking
        const bear = s.bear
        if ((bear.turn -= dt) <= 0) {
          const a = rng() * Math.PI * 2
          bear.vx = Math.cos(a) * 10
          bear.vy = Math.sin(a) * 7
          bear.turn = 2 + rng() * 3
        }
        bear.x = clamp(bear.x + bear.vx * dt, 8, W - 8)
        bear.y = clamp(bear.y + bear.vy * dt, 26, H - 6)
        if (bear.x <= 8 || bear.x >= W - 8) bear.vx = -bear.vx
        if (bear.y <= 26 || bear.y >= H - 6) bear.vy = -bear.vy
        const near = Math.hypot(bear.x - me.x, bear.y - me.y) < 20
        if (near && s.backAway <= 0 && light(me.x) > 0.3 && light(bear.x) > 0.3) {
          // seen each other: back away, and leave some berries there
          s.backAway = 1.2
          const n = Math.min(3, s.pail)
          s.pail -= n
          for (let k = 0; k < n; k += 1) s.dropped.push({ x: me.x + (rng() - 0.5) * 6, y: me.y + (rng() - 0.5) * 4 })
          s.message = 'The bear! You back away slowly.'
          sound.play('leaf', { volume: 0.4, rate: 0.6 })
        }
        // the haunting: a pail on a rock, lit once; when the light comes round again, it's gone
        const gp = s.ghostPail
        if (gp && !gp.gone) {
          const lit = light(gp.x) > 0.3
          if (!gp.seen && lit) gp.seen = true
          else if (gp.seen && !lit) gp.dark = true
          else if (gp.dark && lit) gp.gone = true
        }
        if (s.berries.filter((b) => b.kind === 'blue').length < 12) s.berries.push(...scatter(10))
        if (s.message && s.stun <= 0 && s.backAway <= 0 && rng() < dt / 2) s.message = ''
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the curtains in the sky, and their light on the heath
        for (let x = 0; x < W; x += 1) {
          const l = light(x)
          if (l <= 0) continue
          const hue = Math.sin(x * 0.05 + time * 0.3) > 0 ? [80, 230, 150] : [120, 200, 220]
          px(g, x, 0, `rgba(${hue.join(',')},${(l * 0.45).toFixed(2)})`, 1, 18 + Math.round(Math.sin(x * 0.2 + time) * 2))
          px(g, x, 18, `rgba(${hue.join(',')},${(l * 0.12).toFixed(2)})`, 1, H - 18)
        }
        for (const b of [...s.berries, ...s.dropped.map((d) => ({ ...d, kind: 'blue' }))]) {
          const l = light(b.x)
          if (l < 0.2) continue
          g.globalAlpha = clamp(l * 1.4, 0, 1)
          px(g, b.x, b.y, b.kind === 'blue' ? '#5a70d8' : b.kind === 'red' ? '#d83a3a' : '#7ac850', 2, 2)
          px(g, b.x - 1, b.y + 1, '#2a4a2a', 1, 1)
          g.globalAlpha = 1
        }
        // the bear: a dark shape, seen only in the light (and its eyes, faintly, when not)
        const bear = s.bear
        const bl = light(bear.x)
        g.globalAlpha = clamp(0.15 + bl, 0, 1)
        px(g, bear.x - 6, bear.y - 6, '#0a0806', 12, 6)
        px(g, bear.x + (bear.vx > 0 ? 4 : -8), bear.y - 8, '#0a0806', 5, 4)
        px(g, bear.x - 5, bear.y, '#0a0806', 2, 2)
        px(g, bear.x + 3, bear.y, '#0a0806', 2, 2)
        g.globalAlpha = 1
        if (bl < 0.2 && Math.floor(time * 0.7) % 3 === 0) px(g, bear.x + (bear.vx > 0 ? 7 : -6), bear.y - 7, '#a8c890')
        if (s.ghostPail && s.ghostPail.seen && !s.ghostPail.gone && light(s.ghostPail.x) > 0.3) {
          px(g, 146, 28, '#3a3a40', 10, 4) // the rock
          px(g, 148, 22, '#8a8a92', 6, 6) // the pail
          px(g, 149, 23, '#5a70d8', 4, 2)
        }
        const me = s.me
        shadeFigure(g, Math.round(me.x), Math.round(me.y), { alpha: clamp(0.45 + light(me.x), 0, 1) }) // starlight enough to see yourself by
        glow(g, me.x, me.y - 5, 6, [200, 240, 220], 0.2 * light(me.x))
        px(g, 4, H - 4, '#1a1a20', 40, 2)
        px(g, 4, H - 4, '#a8c8e0', Math.round(40 * (1 - s.t / ROUND)), 2)
      },

      status: () => ({ score: s.pail, over: s.over, message: s.message || `${s.pail} in the pail` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: your fullest pail. */
  drawKeepsake(g, { pail = 0 }, w, h) {
    const x = w / 2 - 10
    const y = h / 2 - 8
    g.fillStyle = '#8a8a92'
    g.fillRect(x, y, 20, 16)
    g.fillStyle = '#5a70d8'
    const full = Math.min(1, pail / 120)
    g.fillRect(x + 2, y + 2 + Math.round((1 - full) * 12), 16, Math.round(full * 12))
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(String(pail), x + 24, y + 12)
  },
}
