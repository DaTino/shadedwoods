/**
 * Night Rowing (from your boat, wherever you landed). Push off and row: alternate left and right
 * in rhythm to keep moving; pull twice on one side to turn. Pass between rocks and drifting logs,
 * and gather the floating lanterns. The farther out, the rougher the water, and your boat's lantern
 * is burning down. Turn back in time.
 *
 * Fog banks sit low on the water: dark rolling clouds you can see coming, to row round or into.
 * Inside, you see only a little way ahead, but that's where lanterns gather, glimmering through
 * the fog, along with the odd rock. Every lantern you've gathered lets you see further through fog.
 *
 * Together: bring back a lantern and one is set on the water near your landing, for anyone on the
 * shore to see tonight. Anonymous.
 * The haunting: in the fog, an empty boat rows alongside you, its oars dipping in time with yours.
 */
import { banded, clamp, glow, paint, px } from './kit.js'

const W = 160
const H = 120
const HORIZON = 38
const CAM = 1.2
const F = 100
const VIEW = 46
const KNOCKS = 3
const FOG_MURK = [30, 36, 50] // the fog's own colour: dim, not bright

/** How far ahead you can see inside fog, with this many lanterns gathered (lengths). */
export const fogSight = (lanterns) => Math.min(VIEW, 9 + lanterns * 5)
/** How thick a fog bank looks from outside, with this many lanterns gathered: 0 clear … 1 solid. */
export const fogThickness = (lanterns) => Math.max(0.3, 0.88 - lanterns * 0.11)
/** The fog bank you're in, if any. */
export const inFog = (things, x, z) => things.find((t) => t.kind === 'fog' && z >= t.z && z <= t.z + t.depth && Math.abs(x - t.x) <= t.w) ?? null

function sky() {
  return paint(W, HORIZON, (x, y) => {
    const star = (x * 37 + y * 11) % 173 === 0
    if (star && y < HORIZON - 6) return [190, 195, 215]
    return banded([[0, '#05060e'], [0.7, '#0c1022'], [1, '#1a2038']], y / HORIZON, x, y)
  })
}

/** A fog bank, seen from outside: a low dark cloud on the water, its top rolling, hiding what's in it. */
function drawBank(g, bank, k, sx, sy, vis, time, lanterns) {
  const half = Math.max(3, bank.w * k)
  const tall = Math.max(4, 2.2 * k)
  const left = Math.round(sx - half)
  const right = Math.round(sx + half)
  const thick = fogThickness(lanterns)
  for (let x = left; x <= right; x += 1) {
    if (x < 0 || x >= W) continue
    const edge = Math.min(x - left, right - x) / Math.max(1, half) // thinner at its ends
    // billows, sized in the lake's own units so they grow as you come closer
    const wx = bank.x + (x - sx) / k
    const billow = Math.sqrt(Math.abs(Math.sin(wx * 0.9 + bank.seed + time * 0.15)))
    const top = tall * (0.5 + 0.4 * billow + 0.1 * Math.sin(wx * 2.3 + bank.seed)) * Math.min(1, edge * 3 + 0.2)
    const y0 = Math.round(sy - top)
    const a = vis * thick * Math.min(1, edge * 4 + 0.3)
    g.fillStyle = `rgba(${FOG_MURK.join(',')},${a.toFixed(2)})`
    g.fillRect(x, y0, 1, Math.max(1, Math.round(sy + 2 - y0)))
    g.fillStyle = `rgba(58,66,86,${(a * 0.8).toFixed(2)})` // its rounded top catching what light there is
    g.fillRect(x, y0, 1, 1)
  }
}

/** The empty boat, side on, at (x, y) (its waterline), facing the way you row. */
function drawGhostBoat(g, x, y, side, stroke, alpha) {
  g.globalAlpha = alpha
  const hull = [
    [-15, -4, 30], // the gunwale, bow and stern rising
    [-14, -3, 28],
    [-13, -2, 26],
    [-11, -1, 22],
    [-8, 0, 16],
  ]
  for (const [dx, dy, w] of hull) px(g, x + dx, y + dy, dy === -4 ? '#c0c8d6' : '#8c96aa', w, 1)
  px(g, x - 16, y - 6, '#8c96aa', 2, 3) // the stem
  px(g, x + 14, y - 5, '#8c96aa', 2, 2) // the stern
  px(g, x - 2, y - 5, '#6c7488', 4, 1) // an empty seat
  // its oar: from the rowlock, down into the water, swinging as yours does
  const reach = 14
  const sweep = -0.6 + stroke * 1.1
  for (let i = 0; i <= reach; i += 1) {
    const ox = x + Math.round(Math.sin(sweep) * i)
    const oy = y - 4 + Math.round(Math.cos(sweep) * i * 0.7)
    px(g, ox, oy, i > reach - 4 ? '#c0c8d6' : '#a8b0c0', i > reach - 4 ? 2 : 1, 1)
  }
  px(g, x - 18, y + 1, 'rgba(200,215,235,0.5)', 36, 1) // its waterline
  g.globalAlpha = 1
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
        fogIn: null, // the bank you're rowing through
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

    /** A fog bank across the water, with lanterns gathered in it (and perhaps a rock). */
    function fogBank(ahead) {
      const bank = { kind: 'fog', x: s.x + (rng() - 0.5) * 16, z: ahead, depth: 8 + rng() * 8, w: 4 + rng() * 5, seed: rng() * 100 }
      s.things.push(bank)
      const inside = () => ({ x: bank.x + (rng() - 0.5) * bank.w * 1.5, z: bank.z + 1 + rng() * (bank.depth - 2) })
      for (let i = 0, n = 2 + (rng() < 0.5 ? 1 : 0); i < n; i += 1) s.things.push({ kind: 'lantern', ...inside(), r: 0.6, phase: rng() * 6 })
      if (rng() < 0.6) s.things.push({ kind: 'rock', ...inside(), r: 0.7 + rng() * 0.6 })
    }

    function spawn(ahead = s.z + VIEW) {
      const r = rng()
      const x = s.x + (rng() - 0.5) * 26
      // (never inside a fog bank: those bring their own)
      if (s.things.some((t) => t.kind === 'fog' && ahead > t.z - 2 && ahead < t.z + t.depth + 2 && Math.abs(x - t.x) < t.w + 2)) return
      if (r < 0.3) s.things.push({ kind: 'rock', x, z: ahead, r: 0.7 + rng() * 0.8 })
      else if (r < 0.47) s.things.push({ kind: 'log', x, z: ahead, r: 1.6 + rng() * 1.2, drift: (rng() - 0.5) * 0.8 })
      else if (r < 0.58 && !s.things.some((t) => t.kind === 'fog' && t.z + t.depth > ahead - 10)) fogBank(ahead)
      else if (r < 0.8) s.things.push({ kind: 'lantern', x, z: ahead, r: 0.6, phase: rng() * 6 })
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
        const tap = input.pressed && input.pointer && !input.taps.has('button') // (Space turns back; it isn't a tap)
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
        s.fogIn = inFog(s.things, s.x, s.z)
        for (let i = s.things.length - 1; i >= 0; i -= 1) {
          const t = s.things[i]
          if (t.drift) t.x += t.drift * dt
          const dz = t.z - s.z
          const dx = t.x - s.x
          if (t.kind !== 'fog' && dz < 0.6 && dz > -0.6 && !t.done) {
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
        // the haunting: once, deep in the fog, an empty boat keeps pace with you, and is gone when the fog clears
        if (s.fogIn && !s.haunted && s.z > 50 && s.z - s.fogIn.z > 2 && rng() < dt * 0.6) {
          s.haunted = true
          s.ghost = { side: rng() < 0.5 ? -1 : 1, t: 0, leaving: 0 }
        }
        if (s.ghost) {
          s.ghost.t += dt
          if (!s.fogIn || s.ghost.t > 8) s.ghost.leaving += dt
          if (s.ghost.leaving > 1.2) s.ghost = null
        }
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
        // things on the water, far to near (a fog bank by its near edge, so it hides what's in it)
        const open = VIEW * (0.45 + 0.55 * light)
        const seen = s.fogIn ? Math.min(open, fogSight(s.lanterns)) : open
        const sorted = s.things.filter((t) => t !== s.fogIn && t.z - s.z > 0.3 && t.z - s.z < VIEW).sort((a, b) => b.z - a.z)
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
            drawBank(g, t, k, sx, sy, vis, time, s.lanterns)
          }
          g.globalAlpha = 1
        }
        if (s.fogIn) {
          // inside: a dim murk all round, thinner the more lanterns you've gathered, drifting past
          const thick = fogThickness(s.lanterns)
          g.fillStyle = `rgba(${FOG_MURK.join(',')},${(0.25 + 0.45 * thick).toFixed(2)})`
          g.fillRect(0, 0, W, H)
          for (let i = 0; i < 26; i += 1) {
            const y = hy - 6 + ((i * 37) % 60)
            const x = (((i * 53 + time * (8 + (i % 5) * 3)) % (W + 40)) + W + 40) % (W + 40) - 20
            px(g, x, y, `rgba(44,52,70,${(0.35 * thick).toFixed(2)})`, 14 + (i % 4) * 4, 2)
          }
        }
        if (s.ghost) {
          // an empty rowing boat, side on, keeping pace with you; its oar dips when yours do
          const fade = Math.min(1, s.ghost.t / 1.5) * (1 - Math.min(1, s.ghost.leaving / 1.2)) * 0.6
          drawGhostBoat(g, 80 + s.ghost.side * 50, hy + 30 + Math.round(Math.sin(time * 0.9) * 1), s.ghost.side, Math.max(s.oar.left, s.oar.right), fade)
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
        message: s.over
          ? s.message
          : !s.started
            ? 'Pull an oar (← or →) to push off.'
            : `${Math.floor(s.z)} lengths out · ${s.lanterns} lantern${s.lanterns === 1 ? '' : 's'}${s.fogIn ? ' · in the fog' : ''}`,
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
