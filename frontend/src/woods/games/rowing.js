/**
 * Night Rowing (from your boat, wherever you landed). Push off and row: alternate left and right
 * in rhythm to keep moving; pull twice on one side to turn. Pass between rocks, drifting logs and
 * fog banks, and gather the floating lanterns. The farther out, the rougher the water, and your
 * boat's lantern is burning down. Turn back in time.
 *
 * Together: bring back a lantern and one is set on the water near your landing, for anyone on the
 * shore to see tonight. Anonymous.
 * The haunting: out in the fog, an empty boat rows alongside you, its oars moving.
 */
import { banded, clamp, glow, paint, px } from './kit.js'

const W = 160
const H = 120
const HORIZON = 38
const CAM = 1.2
const F = 100
const VIEW = 46
const KNOCKS = 3

function sky() {
  return paint(W, HORIZON, (x, y) => {
    const star = (x * 37 + y * 11) % 173 === 0
    if (star && y < HORIZON - 6) return [190, 195, 215]
    return banded([[0, '#05060e'], [0.7, '#0c1022'], [1, '#1a2038']], y / HORIZON, x, y)
  })
}

export const NIGHT_ROWING = {
  id: 'rowing',
  title: 'Night Rowing',
  size: [W, H],
  controls: 'dirs',
  help: '← → (or tap left and right) to pull each oar · alternate to go, twice on one side to turn · Space (or tap the lantern) to turn back',
  fieldNote: 'The Great Lakes hold about a fifth of all the fresh surface water on Earth.',
  sounds: ['lapping', 'splash', 'knock'],

  create({ sound, finish, traces = null, landing = null, rng = Math.random }) {
    const back = sky()
    let s
    sound.loop('lapping', { volume: 0.35 })

    function reset() {
      s = {
        t: 0,
        z: 0,
        x: 0,
        v: 0,
        vx: 0,
        oil: 100,
        lanterns: 0,
        knocks: 0,
        last: null,
        lastAt: -9,
        oar: { left: 0, right: 0 },
        things: [],
        nextAt: 0,
        fog: 0,
        ghost: null,
        haunted: false,
        hurt: 0,
        over: false,
        started: false,
        message: '',
      }
    }
    function start() {
      reset()
      for (let z = 10; z < VIEW; z += 3.5) spawn(z) // the lake ahead, already there
    }
    start()

    const rough = () => Math.min(1, s.z / 220)

    function spawn(ahead = s.z + VIEW) {
      const r = rng()
      const x = s.x + (rng() - 0.5) * 26
      if (r < 0.32) s.things.push({ kind: 'rock', x, z: ahead, r: 0.7 + rng() * 0.8 })
      else if (r < 0.5) s.things.push({ kind: 'log', x, z: ahead, r: 1.6 + rng() * 1.2, drift: (rng() - 0.5) * 0.8 })
      else if (r < 0.62) s.things.push({ kind: 'fog', x: s.x + (rng() - 0.5) * 10, z: ahead, depth: 6 + rng() * 6 })
      else if (r < 0.88) s.things.push({ kind: 'lantern', x, z: ahead, r: 0.6, phase: rng() * 6 })
    }

    function stroke(side) {
      const gap = s.t - s.lastAt
      const rhythm = gap < 0.25 ? 0.4 : gap > 1.4 ? 0.7 : 1
      if (s.last && s.last !== side) {
        s.v += 2.1 * rhythm
      } else {
        s.v += 0.7
        s.vx += (side === 'left' ? 1 : -1) * 2.2 // pull on the left and the bow swings right
      }
      s.v = Math.min(9, s.v)
      s.last = side
      s.lastAt = s.t
      s.oar[side] = 1
      sound.play('splash', { volume: 0.12, rate: 1.7 + rng() * 0.3, pan: side === 'left' ? -0.5 : 0.5 })
    }

    function end(back) {
      s.over = true
      const distance = Math.floor(s.z)
      let score = distance + s.lanterns * 25
      if (back) {
        s.message = `You turned for home ${distance} lengths out${s.lanterns ? `, with ${s.lanterns} lantern${s.lanterns === 1 ? '' : 's'}` : ''}.`
        if (s.lanterns > 0) traces?.leave('rowing', 'lake', { bearing: landing ?? 0, out: Math.min(1, distance / 300) })
      } else {
        score = Math.floor(score / 2)
        s.message = s.knocks >= KNOCKS ? 'Swamped. The lake brought you back, eventually.' : 'Your lantern went out. The lake brought you back, eventually.'
      }
      finish({ score, keepsake: { distance, lanterns: s.lanterns }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        const tap = input.pressed && input.pointer
        let side = input.taps.has('left') ? 'left' : input.taps.has('right') ? 'right' : null
        let turnBack = input.taps.has('button') || input.taps.has('down')
        if (tap) {
          if (tap.y > 96 && Math.abs(tap.x - 80) < 12) turnBack = true
          else side = tap.x < 80 ? 'left' : 'right'
        }
        if (!s.started) {
          if (side) s.started = true
          else return
        }
        s.t += dt
        if (side) stroke(side)
        if (turnBack && s.z > 5) return end(true)
        s.v *= 1 - 0.33 * dt
        s.vx *= 1 - 1.3 * dt
        s.vx += (Math.sin(s.t * 0.7) * 0.6 * rough()) * dt // the chop pushes you about
        s.z += s.v * dt
        s.x += s.vx * dt
        s.oil -= 1.1 * dt
        s.oar.left = Math.max(0, s.oar.left - dt * 3)
        s.oar.right = Math.max(0, s.oar.right - dt * 3)
        s.hurt = Math.max(0, s.hurt - dt)
        while (s.z > s.nextAt) {
          s.nextAt += Math.max(1.6, 3.6 - s.z * 0.008)
          spawn()
        }
        s.fog = 0
        for (let i = s.things.length - 1; i >= 0; i -= 1) {
          const t = s.things[i]
          if (t.drift) t.x += t.drift * dt
          const dz = t.z - s.z
          const dx = t.x - s.x
          if (t.kind === 'fog' && dz < 0 && dz > -t.depth) s.fog = 1
          if (dz < 0.6 && dz > -0.6 && !t.done) {
            const reach = t.kind === 'log' ? t.r : t.r + 0.6
            if (Math.abs(dx) < reach) {
              if (t.kind === 'lantern') {
                t.done = true
                s.lanterns += 1
                s.oil = Math.min(100, s.oil + 18)
                sound.chime(784, { volume: 0.07, duration: 0.8 })
              } else if ((t.kind === 'rock' || t.kind === 'log') && s.hurt <= 0) {
                t.done = true
                s.v *= t.kind === 'rock' ? 0.15 : 0.45
                s.knocks += 1
                s.hurt = 1
                s.oil = Math.max(0, s.oil - 6)
                sound.play('knock', { volume: 0.55, rate: t.kind === 'rock' ? 0.6 : 0.9 })
                if (s.knocks >= KNOCKS) return end(false)
              }
            }
          }
          if (dz < -(t.depth || 2)) s.things.splice(i, 1)
        }
        // the haunting: once, deep in the fog, an empty boat keeps pace with you
        if (s.fog && !s.haunted && s.z > 50 && rng() < dt * 0.6) {
          s.haunted = true
          s.ghost = { side: rng() < 0.5 ? -1 : 1, t: 0 }
        }
        if (s.ghost && (s.ghost.t += dt) > 5) s.ghost = null
        if (s.oil <= 0) end(false)
      },

      draw(g, time) {
        const hy = HORIZON + Math.round(Math.sin(time * 0.9) * rough() * 3) // the swell lifts and drops you
        g.drawImage(back, 0, hy - HORIZON)
        g.fillStyle = '#05060e'
        if (hy > HORIZON) g.fillRect(0, 0, W, hy - HORIZON)
        // the water: wave lines rolling toward you
        const light = clamp(s.oil / 100, 0, 1)
        for (let y = hy; y < H; y += 1) {
          const dz = (CAM * F) / Math.max(0.5, y - hy)
          const fade = clamp(1 - dz / VIEW, 0, 1)
          const base = banded([[0, '#0e1426'], [1, '#04060c']], 1 - fade, 0, y)
          g.fillStyle = `rgb(${base.join(',')})`
          g.fillRect(0, y, W, 1)
          for (let x = 0; x < W; x += 1) {
            const wx = s.x + ((x - 80) * dz) / F
            const w = (s.z + dz) * 0.7 + Math.sin(wx * 0.9 + time) * 0.15 + Math.sin(wx * 0.31) * 0.25
            if (w - Math.floor(w) < 0.05 + 0.05 * fade) {
              g.fillStyle = `rgba(150,170,210,${(0.1 + 0.35 * fade).toFixed(2)})`
              g.fillRect(x, y, 1, 1)
            }
          }
        }
        // things on the water, far to near
        const seen = VIEW * (0.45 + 0.55 * light) * (s.fog ? 0.5 : 1)
        const sorted = s.things.filter((t) => t.z - s.z > 0.3 && t.z - s.z < VIEW).sort((a, b) => b.z - a.z)
        for (const t of sorted) {
          const dz = t.z - s.z
          const k = F / dz
          const sx = 80 + (t.x - s.x) * k
          const sy = hy + CAM * k
          const vis = clamp(1 - (dz - seen * 0.6) / (seen * 0.4), 0, 1)
          if (vis <= 0 || t.done) continue
          g.globalAlpha = vis
          if (t.kind === 'rock') {
            const r = Math.max(1, t.r * k * 0.5)
            px(g, sx - r, sy - r * 1.2, '#2a2c34', r * 2, r * 1.2)
            px(g, sx - r * 0.6, sy - r * 1.4, '#3e414c', r * 1.2, r * 0.4)
          } else if (t.kind === 'log') {
            const r = Math.max(2, t.r * k)
            px(g, sx - r, sy - Math.max(1, k * 0.18), '#3a2a1e', r * 2, Math.max(1, k * 0.25))
            px(g, sx - r, sy - Math.max(1, k * 0.18), '#5a4230', Math.max(1, k * 0.1), Math.max(1, k * 0.25))
          } else if (t.kind === 'lantern') {
            const bob = Math.sin(time * 2 + t.phase) * k * 0.05
            glow(g, sx, sy - k * 0.3 + bob, Math.max(3, k * 0.6), [255, 200, 110], 0.8)
            px(g, sx - Math.max(1, k * 0.08), sy - k * 0.35 + bob, '#ffe3a0', Math.max(1, k * 0.16), Math.max(1, k * 0.2))
          } else if (t.kind === 'fog') {
            g.globalAlpha = vis * 0.35
            for (let i = 0; i < 40; i += 1) px(g, ((i * 23 + Math.floor(time * 6)) % W), sy - (i % 7) * 2, 'rgba(180,190,210,0.5)', 8, 1)
          }
          g.globalAlpha = 1
        }
        if (s.fog) {
          g.fillStyle = 'rgba(150,160,180,0.18)'
          g.fillRect(0, 0, W, H)
        }
        if (s.ghost) {
          // an empty boat, keeping pace, its oars moving
          const gx = 80 + s.ghost.side * 46
          const fade = Math.min(1, s.ghost.t, 5 - s.ghost.t) * 0.55
          g.globalAlpha = fade
          px(g, gx - 14, 84, '#8a90a0', 28, 3)
          px(g, gx - 10, 87, '#6a7080', 20, 2)
          const swing = Math.sin(time * 4) * 5
          for (let i = 0; i < 10; i += 1) px(g, gx - 14 - i, 84 + i * 0.4 + swing * (i / 10), '#a8b0c0')
          for (let i = 0; i < 10; i += 1) px(g, gx + 14 + i, 84 + i * 0.4 + swing * (i / 10), '#a8b0c0')
          g.globalAlpha = 1
        }
        // your boat: the bow, the oars and the lantern
        glow(g, 80, 100, 18 * light + 4, [255, 190, 100], 0.4 + 0.5 * light)
        // looking forward from inside the boat: the gunwales meet at the bow, a thwart across
        for (let y = 0; y < 24; y += 1) {
          const half = Math.round(2 + y * 1.6)
          px(g, 80 - half, 97 + y, y < 3 ? '#3a2a1e' : '#22160f', half * 2, 1)
          px(g, 80 - half - 1, 97 + y, '#9a7040', 2, 1)
          px(g, 80 + half - 1, 97 + y, '#9a7040', 2, 1)
        }
        px(g, 58, 113, '#6b4a2a', 44, 3)
        px(g, 58, 113, '#8a6236', 44, 1)
        px(g, 79, 93, '#3a2a20', 2, 4)
        px(g, 78, 89, '#4d3a47', 4, 1)
        px(g, 78, 90, light > 0 ? '#ffd99a' : '#3a3030', 4, 3)
        if (light > 0) px(g, 79, 91, Math.floor(time * 7) % 3 ? '#fff3c4' : '#ffb35a', 2, 1)
        for (const side of ['left', 'right']) {
          const dir = side === 'left' ? -1 : 1
          const swing = s.oar[side]
          for (let i = 0; i < 26; i += 1) px(g, 80 + dir * (16 + i * 1.6), 110 - i * 0.2 + swing * i * 0.35, '#7a5530')
          if (swing > 0.5) px(g, 80 + dir * 54, 104 + swing * 6, 'rgba(200,220,255,0.6)', 3, 1)
        }
        // oil, and knocks taken
        px(g, 4, 4, '#1a1410', 30, 2)
        px(g, 4, 4, '#ffd99a', Math.round(30 * light), 2)
        for (let i = 0; i < KNOCKS; i += 1) px(g, 38 + i * 4, 4, i < KNOCKS - s.knocks ? '#8a6236' : '#2a2020', 2, 2)
      },

      status: () => ({
        score: Math.floor(s.z) + s.lanterns * 25,
        over: s.over,
        message: s.over ? s.message : !s.started ? 'Pull an oar (← or →) to push off.' : `${Math.floor(s.z)} lengths out · ${s.lanterns} lantern${s.lanterns === 1 ? '' : 's'}`,
      }),
      restart: start,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('lapping')
      },
    }
  },

  /** The keepsake: how far out you rowed, and the lanterns you gathered strung across the page. */
  drawKeepsake(g, { distance = 0, lanterns = 0 }, w, h) {
    g.fillStyle = '#3a2414'
    const len = clamp(distance / 300, 0.1, 1) * (w - 8)
    for (let x = 0; x < len; x += 2) g.fillRect(4 + x, h - 10 + Math.round(Math.sin(x * 0.3) * 1.5), 1, 1)
    g.fillRect(4, h - 14, 1, 6)
    for (let i = 0; i < Math.min(lanterns, 12); i += 1) {
      const x = 6 + i * 5.5
      const y = 10 + Math.round(Math.sin(i * 0.9) * 3)
      g.fillStyle = '#3a2414'
      g.fillRect(Math.round(x), y - 2, 1, 2)
      g.fillStyle = '#e2b93f'
      g.fillRect(Math.round(x) - 1, y, 3, 3)
    }
  },
}
