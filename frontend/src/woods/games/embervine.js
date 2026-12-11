/**
 * The Ember Vine (The Old Burn). Two charred snags lean toward each other across the clearing, a
 * long vine still burning along its length hung between their branches, and the wind swings it round
 * and round. You stand in its path: jump as it sweeps under you (hold for a higher jump). It speeds
 * up, stutters, surges, and slows to a stop and comes round the other way; later a second vine turns
 * against the first. Embers drop off it, and landing on one trips you. One miss and you're out.
 *
 * Together: the vine's swings (and its embers) come from the clock and the day. Rounds start every
 * eight seconds, and everyone who starts in the same round jumps exactly the same vine; anyone who
 * comes in after it's begun waits for the next.
 * The haunting: when you miss, the vine turns a few more times before it stops, as if someone were
 * still jumping it.
 */
import { banded, clamp, deviceCount, glow, note, paint, px, seeded, TAU } from './kit.js'

const W = 160
const H = 120
const GROUND = 104
const HANDS = [{ x: 30, y: 60 }, { x: 130, y: 60 }]
const REACH = 42 // how far the vine's middle swings above and below the hands
const ME = 80 // you stand in the middle
export const ROUND_EVERY = 8 // seconds between rounds starting
const STEP = 1 / 120 // the vine's motion is worked out in steps this long, the same for everyone
const JUMP_V = 98
const GRAVITY = 310
const HOLD_GRAVITY = 175 // while you hold the button on the way up
const SECOND_VINE = 45

/** The vine's speed (radians a second; negative: turning the other way) t seconds into a round. */
export function vineSpeed(t, events) {
  let w = Math.min(6.2, 2.4 + 0.045 * t)
  let dir = 1
  for (const e of events) {
    if (t < e.at) break
    const k = t - e.at
    if (e.kind === 'stutter' && k < 0.9) w *= 0.35
    else if (e.kind === 'surge' && k < 1.3) w *= 1.45
    else if (e.kind === 'reverse') {
      // slow to a stop, then come round the other way
      if (k < 0.8) w *= 1 - k / 0.8
      else {
        dir = -dir
        if (k < 1.6) w *= (k - 0.8) / 0.8
      }
    }
  }
  return w * dir
}

/** Each round's tricks, from the day and the round: the same for everyone in it. */
export function roundEvents(day, place, round) {
  const r = seeded(day, place, 'embervine', round)
  const out = []
  let at = 9 + r() * 5
  while (at < 240) {
    const u = r()
    out.push({ at, kind: u < 0.4 ? 'stutter' : u < 0.75 ? 'surge' : 'reverse' })
    at += 6 + r() * 7
  }
  return out
}

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y >= GROUND) {
      const fleck = (x * 13 + y * 7) % 23 === 0
      return fleck ? [70, 64, 66] : banded([[0, '#2a2223'], [1, '#141011']], (y - GROUND) / 16, x, y)
    }
    // the burn's reddened air, darker overhead
    return banded([[0, '#0c0810'], [0.6, '#24121a'], [1, '#3a1a1c']], y / GROUND, x, y, { spread: 0.12 })
  })
}

export const EMBER_VINE = {
  id: 'embervine',
  title: 'The Ember Vine',
  size: [W, H],
  help: 'Space (or tap) to jump the vine as it sweeps under you · hold for a higher jump',
  fieldNote: 'Jack pine cones stay sealed until a fire’s heat opens them.',
  sounds: ['fire', 'throw', 'burn', 'leaf'],

  create({ sound, finish, day = 'today', place = 'clearing_20', storage, now = () => Date.now() }) {
    const back = backdrop()
    let s
    sound.loop('fire', { volume: 0.25 })

    function reset() {
      const t = now() / 1000
      const round = Math.ceil(t / ROUND_EVERY + 1e-6) // the next round to start
      s = {
        round,
        startsAt: round * ROUND_EVERY,
        events: roundEvents(day, place, round),
        t: 0, // seconds into the round (from the clock)
        stepT: 0,
        phi: 0, // the vine's angle: 0 overhead, π at your feet
        turns: 0,
        y: 0, // your feet, above the ground
        vy: 0,
        hold: 0,
        stumble: 0,
        embers: [],
        jumps: 0,
        out: false, // missed: the vine keeps turning a while, then stops
        outAt: 0,
        over: false,
        puffs: [],
        message: '',
      }
    }
    reset()

    const vineY = (phi) => HANDS[0].y - REACH * Math.cos(phi)
    const inFront = (phi) => Math.sin(phi) > 0
    const second = () => s.t > SECOND_VINE
    const phi2 = () => -s.phi + Math.PI // the second vine turns against the first

    // crossed the bottom (π) between a and b, either way round?
    const crossedBottom = (a, b) => {
      const ka = Math.floor((a - Math.PI) / TAU)
      const kb = Math.floor((b - Math.PI) / TAU)
      return ka !== kb
    }

    function advanceVine(t) {
      // step the vine forward to t, in fixed steps: everyone in this round sees the same swings
      const before = s.phi
      while (s.stepT < t) {
        let w = vineSpeed(s.stepT, s.events)
        if (s.out) w *= clamp(1 - (s.stepT - s.outAt - 2.5) / 2, 0, 1) // the haunting: it slows, then stops
        s.phi += w * STEP
        s.stepT += STEP
      }
      return before
    }

    function miss(why) {
      if (s.out) return
      s.out = true
      s.outAt = s.t
      s.message = why
      sound.play('burn', { volume: 0.6 })
      deviceCount('embervine-rounds', 1, storage)
    }

    /** Once the vine has stopped (the haunting plays out first), the round is over. */
    function done() {
      s.over = true
      const best = s.jumps
      finish({ score: best, keepsake: { jumps: best }, message: best ? `${best} jump${best === 1 ? '' : 's'}. ${s.message}` : s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        const t = now() / 1000 - s.startsAt
        if (t < 0) return // waiting for the round to start
        s.t = t
        const before = advanceVine(t)
        if (s.out) {
          // as if someone were still jumping it: a puff of ash where you stood, each time it passes
          if (crossedBottom(before, s.phi)) s.puffs.push({ x: ME, t: 0 })
          s.puffs = s.puffs.filter((p) => (p.t += dt) < 0.5)
          if (s.t - s.outAt > 5) done()
          return
        }
        // you
        const grounded = s.y <= 0
        s.stumble = Math.max(0, s.stumble - dt)
        if (input.pressed && grounded && s.stumble <= 0) {
          s.vy = JUMP_V
          s.hold = 0.2
        }
        if (s.vy > 0 && input.held && s.hold > 0) {
          s.hold -= dt
          s.vy -= HOLD_GRAVITY * dt
        } else {
          s.vy -= GRAVITY * dt
        }
        const wasUp = s.y > 0
        s.y = Math.max(0, s.y + s.vy * dt)
        if (s.y <= 0) {
          s.vy = 0
          if (wasUp) {
            sound.play('leaf', { volume: 0.15, rate: 1.5 })
            const ember = s.embers.find((e) => e.landed && Math.abs(e.x - ME) < 3)
            if (ember) {
              s.stumble = 0.4 // landed on an ember: you can't jump for a moment
              ember.gone = true
              sound.play('hiss', { volume: 0.35 })
            }
          }
        }
        // the vine sweeping under your feet (and the second one, later)
        const vines = [[before, s.phi]]
        if (second()) vines.push([-before + Math.PI, phi2()])
        for (const [a, b] of vines) {
          if (!crossedBottom(a, b)) continue
          sound.play('throw', { volume: 0.25, rate: 0.8 + Math.min(0.6, Math.abs(vineSpeed(s.t, s.events)) / 10) })
          if (s.y < 2.5) return miss(s.stumble > 0 ? 'An ember tripped you.' : 'The vine caught your feet.')
          s.jumps += 1
          if (s.jumps % 10 === 0) sound.chime(note(Math.min(9, s.jumps / 10 + 3)), { volume: 0.07, duration: 0.7 })
        }
        // embers drop off the vine when it's high
        const turn = Math.floor(s.phi / TAU)
        if (turn !== s.turns) {
          s.turns = turn
          const r = seeded(day, place, 'ember', s.round, turn)
          if (s.t > 15 && r() < 0.45) s.embers.push({ x: ME - 6 + r() * 12, y: vineY(0) + 6, vy: 0, landed: false, life: 1.8 })
        }
        for (const e of s.embers) {
          if (!e.landed) {
            e.vy += 120 * dt
            e.y += e.vy * dt
            if (e.y >= GROUND - 1) {
              e.y = GROUND - 1
              e.landed = true
            }
          } else {
            e.life -= dt
          }
        }
        s.embers = s.embers.filter((e) => !e.gone && e.life > 0)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the two charred snags, leaning in, holding the vine
        for (const [i, h] of HANDS.entries()) {
          const base = i === 0 ? 14 : 146
          for (let y = GROUND; y > 24; y -= 1) {
            const x = base + ((GROUND - y) / (GROUND - 24)) * (i === 0 ? 8 : -8)
            px(g, x - 1, y, '#120e12', 3, 1)
            px(g, i === 0 ? x + 2 : x - 1, y, (y >> 2) % 3 ? '#3a1e1a' : '#5a2a1e') // the fire's light on the inner side
          }
          px(g, Math.min(base + 6, h.x), h.y, '#1a1418', Math.abs(h.x - base) + 1, 2) // the branch that holds it
          px(g, base - 4 + (i === 0 ? 0 : 2), 40, '#120e12', 6, 1)
          px(g, base + (i === 0 ? 2 : -6), 30, '#120e12', 5, 1)
        }
        const drawVine = (phi) => {
          const mid = vineY(phi)
          const cy = 2 * mid - HANDS[0].y // control point, so the curve's middle is at mid
          const front = inFront(phi)
          const lit = s.out ? 0.5 : 1
          for (let i = 0; i <= 140; i += 1) {
            const u = i / 140
            const x = (1 - u) ** 2 * HANDS[0].x + 2 * (1 - u) * u * 80 + u * u * HANDS[1].x
            const y = (1 - u) ** 2 * HANDS[0].y + 2 * (1 - u) * u * cy + u * u * HANDS[1].y
            const flick = (Math.floor(time * 12) + (i >> 1)) % 5
            const c = flick === 0 ? '#ffd27a' : flick < 3 ? '#ff7c3c' : '#c8421e'
            g.globalAlpha = (front ? 1 : 0.55) * lit
            px(g, x, y, c, 1, front ? 2 : 1)
          }
          g.globalAlpha = 1
          if (front) glow(g, 80, mid, 7, [255, 120, 60], 0.35 * lit)
        }
        const vines = [s.phi]
        if (second()) vines.push(phi2())
        // behind you first, then you, then in front
        for (const p of vines) if (!inFront(p)) drawVine(p)
        for (const e of s.embers) {
          px(g, e.x, e.y, Math.floor(time * 10) % 2 ? '#ff9447' : '#c8421e')
          if (e.landed) glow(g, e.x, e.y, 2.5, [255, 120, 60], 0.6)
        }
        if (!s.out) {
          // you: a pale shade, arms out for balance when you jump
          const y = GROUND - s.y
          const up = s.y > 0
          px(g, ME - 1, y - 9, '#d8d0c4', 3, 7)
          px(g, ME - 1, y - 10, '#ece6da', 2, 1)
          px(g, ME - 1, y - 2, '#6a6258', 1, 2)
          px(g, ME + 1, y - 2, '#6a6258', 1, 2)
          if (up) {
            px(g, ME - 3, y - 8, '#d8d0c4', 2, 1)
            px(g, ME + 2, y - 8, '#d8d0c4', 2, 1)
          }
          if (s.stumble > 0 && Math.floor(time * 12) % 2) px(g, ME - 1, y - 11, '#ff9447')
        }
        for (const p of s.puffs) for (const dx of [-2, -1, 1, 2]) px(g, p.x + dx * (1 + p.t * 6), GROUND - 1 - p.t * 4, 'rgba(160,150,150,0.5)')
        for (const p of vines) if (inFront(p)) drawVine(p)
        // the count, as notches along the top
        for (let i = 0; i < Math.min(50, s.jumps); i += 1) px(g, 4 + (i % 25) * 3 + Math.floor(i / 25), 4 + Math.floor(i / 25) * 3, '#ff9447', 1, 2)
      },

      status: () => {
        const wait = s.startsAt - now() / 1000
        return {
          score: s.jumps,
          over: s.over || s.out,
          message: s.out
            ? s.message
            : wait > 0
              ? `The vine starts turning in ${Math.ceil(wait)}…`
              : second()
                ? 'Two vines now.'
                : `${s.jumps} jump${s.jumps === 1 ? '' : 's'}`,
        }
      },
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('fire')
      },
    }
  },

  /** The keepsake: your longest run, as notches burnt into a stick. */
  drawKeepsake(g, { jumps = 0 }, w, h) {
    const y = Math.floor(h / 2)
    g.fillStyle = '#5a3d22'
    g.fillRect(3, y - 2, w - 6, 5)
    g.fillStyle = '#7a5530'
    g.fillRect(3, y - 2, w - 6, 1)
    g.fillStyle = '#1a0e0a'
    const n = Math.min(jumps, 60)
    for (let i = 0; i < n; i += 1) {
      const x = 5 + (i % 30) * 2
      const row = Math.floor(i / 30)
      g.fillRect(x + row, y - 2 + row * 3, 1, i % 5 === 4 ? 4 : 2)
    }
  },
}
