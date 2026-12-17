/**
 * Hold Back the Dark (Deep Shade, at night). Your lantern sits by the cold blue fire, and shapes of
 * mist creep in from the dark toward it. Tap a shape to flare your lantern at it and drive it back.
 * Each flare burns oil; fireflies drift through, and catching one in a flare refills it. Hold out
 * until the little clock reaches dawn. Each night you keep, the next comes in faster waves.
 *
 * Together: the waves come from the clock, so everyone in Deep Shade faces the same ones, and the
 * more shades are there, the more sides the dark comes from.
 * The haunting: when you win, the last shape doesn't go back into the dark. It sits down by the fire.
 */
import { banded, clamp, deviceCount, disc, glow, line, paint, px, sharedClock, TAU } from './kit.js'

const W = 160
const H = 120
const FX = 80
const FY = 66
const NIGHT = 90 // seconds from dusk to dawn
const EMBERS = 5
const FLARE_COST = 8
const RANGE = 72
const CONE = 0.38

const SIDES = [
  { name: 'west', angle: Math.PI },
  { name: 'east', angle: 0 },
  { name: 'north', angle: -Math.PI / 2 },
  { name: 'south', angle: Math.PI / 2 },
]

/** A hooded shape of mist: a round head, widening, its hem ragged and stirring. squat: sitting. */
function drawShape(g, x, y, size, wob, color, squat = 1) {
  const tall = Math.round(size * 3 * squat)
  for (let row = 0; row < tall; row += 1) {
    const v = row / tall
    const half = v < 0.3 ? 0.5 + Math.sin((v / 0.3) * (Math.PI / 2)) * size * 0.5 : size * 0.5 + v * size * (squat < 1 ? 0.9 : 0.5)
    const sway = Math.sin(wob * 2 + row * 0.5) * v * squat
    for (let dx = -Math.round(half); dx <= Math.round(half); dx += 1) {
      if (v > 0.75 && ((dx + row + Math.floor(wob * 6)) & 1)) continue
      px(g, x + dx + sway, y - tall + row, color)
    }
  }
  px(g, x - 1, y - tall + 2, 'rgba(10,12,20,0.9)') // where eyes would be
  px(g, x + 1, y - tall + 2, 'rgba(10,12,20,0.9)')
}

function backdrop() {
  return paint(W, H, (x, y) => {
    const d = Math.hypot(x - FX, (y - FY) * 1.3)
    // the cold fire's little circle of light, then the thickest dark in the woods
    return banded([[0, '#1f3550'], [0.25, '#10192c'], [0.55, '#070a14'], [1, '#020306']], d / 90, x, y, { spread: 0.12 })
  })
}

export const HOLD_BACK_THE_DARK = {
  id: 'darkness',
  title: 'Hold Back the Dark',
  size: [W, H],
  help: 'Tap a shape to flare at it (or aim with ← →, Space to flare) · flare the fireflies for oil · hold out till dawn',
  fieldNote: 'Your eyes need twenty minutes in the dark to see their best, and one bright flash undoes it.',
  sounds: ['burn', 'night'],

  create({ sound, finish, day = 'today', place = 'clearing_5', shades = 1, storage, now = () => Date.now(), rng = Math.random }) {
    const back = backdrop()
    const kept = deviceCount('darkness-nights', 0, storage)
    const pace = 1 + Math.min(0.8, kept * 0.12) // each night you've kept, the next comes faster
    const sides = SIDES.slice(0, clamp(1 + shades, 2, 4))
    let s
    let waves
    sound.loop('night', { volume: 0.35 })

    function reset() {
      waves = sharedClock({ day, place, game: 'darkness', period: 0.9, now })
      s = {
        t: 0,
        score: 0,
        oil: 100,
        embers: EMBERS,
        aim: Math.PI,
        shapes: [],
        flies: [],
        flares: [],
        banished: 0,
        over: false,
        won: false,
        started: false,
        sitter: null,
        message: '',
      }
    }
    reset()

    const progress = () => clamp(s.t / NIGHT, 0, 1)

    function spawn({ rand, at }) {
      const r = rand()
      if (r < 0.16) {
        // a firefly, drifting across
        const y = 20 + rand() * 80
        const left = rand() < 0.5
        s.flies.push({ x: left ? -4 : W + 4, y, vx: (left ? 1 : -1) * (10 + rand() * 8), wob: rand() * 6, age: at })
        return
      }
      const keep = rand()
      if (keep > 0.35 + 0.65 * progress()) return // the waves thicken toward dawn
      const side = sides[Math.floor(rand() * sides.length)]
      const a = side.angle + (rand() - 0.5) * 1.1
      const r0 = 92 + rand() * 10
      s.shapes.push({ a, r: r0 - at * 6, speed: (5 + rand() * 4) * pace, size: 3 + Math.floor(rand() * 3), wob: rand() * 6, hp: rand() < 0.15 + 0.2 * progress() ? 2 : 1, push: 0 })
    }

    const shapePos = (sh) => ({ x: FX + Math.cos(sh.a) * sh.r, y: FY + Math.sin(sh.a) * sh.r * 0.8 })

    function flare(toward) {
      const weak = s.oil < FLARE_COST
      s.oil = Math.max(0, s.oil - FLARE_COST)
      const range = weak ? 26 : RANGE
      const a = toward
      s.aim = a
      s.flares.push({ a, range, t: 0 })
      sound.play('burn', { volume: weak ? 0.2 : 0.45, rate: 1.6 })
      for (let i = s.shapes.length - 1; i >= 0; i -= 1) {
        const sh = s.shapes[i]
        const p = shapePos(sh)
        const d = Math.hypot(p.x - (FX - 6), p.y - FY)
        const da = Math.abs(((Math.atan2(p.y - FY, p.x - (FX - 6)) - a + Math.PI * 3) % TAU) - Math.PI)
        if (d < range && da < CONE + 4 / Math.max(8, d)) {
          sh.hp -= 1
          sh.push = 1
          if (sh.hp <= 0) {
            s.shapes.splice(i, 1)
            s.banished += 1
            s.score += 10
          }
        }
      }
      for (let i = s.flies.length - 1; i >= 0; i -= 1) {
        const f = s.flies[i]
        const d = Math.hypot(f.x - (FX - 6), f.y - FY)
        const da = Math.abs(((Math.atan2(f.y - FY, f.x - (FX - 6)) - a + Math.PI * 3) % TAU) - Math.PI)
        if (d < range + 6 && da < CONE + 6 / Math.max(8, d)) {
          s.flies.splice(i, 1)
          s.oil = Math.min(100, s.oil + 22)
          s.score += 5
          sound.chime(659, { volume: 0.06, duration: 0.5 })
        }
      }
    }

    function end(won) {
      s.over = true
      s.won = won
      if (won) {
        const nights = deviceCount('darkness-nights', 1, storage)
        s.score += 200 + Math.round(s.oil) + s.embers * 20
        s.message = `Dawn. You kept the fire through the night (${nights} kept, all told).`
        // the haunting: the last shape left sits down by the fire
        const last = s.shapes.sort((a, b) => a.r - b.r)[0]
        s.sitter = last ? { side: Math.cos(last.a) < 0 ? -1 : 1 } : { side: rng() < 0.5 ? -1 : 1 }
        s.shapes = [] // the rest go back into the dark
        finish({ score: s.score, keepsake: { nights }, message: s.message })
      } else {
        s.message = 'The fire went out.'
        finish({ score: s.score, keepsake: { nights: deviceCount('darkness-nights', 0, storage) }, message: s.message })
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        const tap = input.pressed && input.pointer && !input.taps.has('button') ? input.pointer : null // (Space flares where you've aimed)
        if (!s.started) {
          waves.poll()
          if (tap || input.pressed || input.left || input.right) s.started = true
          else return
        }
        s.t += dt
        s.aim += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 2.4 * dt
        if (tap) flare(Math.atan2(tap.y - FY, tap.x - (FX - 6)))
        else if (input.pressed) flare(s.aim)
        for (const slot of waves.poll()) spawn(slot)
        for (let i = s.shapes.length - 1; i >= 0; i -= 1) {
          const sh = s.shapes[i]
          sh.wob += dt
          if (sh.push > 0) {
            sh.r += 60 * sh.push * dt
            sh.push = Math.max(0, sh.push - dt * 2)
          } else {
            sh.r -= sh.speed * dt
          }
          if (sh.r < 9) {
            s.shapes.splice(i, 1)
            s.embers -= 1
            sound.play('hiss', { volume: 0.6 })
            if (s.embers <= 0) return end(false)
          }
        }
        for (let i = s.flies.length - 1; i >= 0; i -= 1) {
          const f = s.flies[i]
          f.age += dt
          f.x += f.vx * dt
          if (f.x < -8 || f.x > W + 8) s.flies.splice(i, 1)
        }
        s.flares = s.flares.filter((f) => (f.t += dt) < 0.3)
        if (s.t >= NIGHT) end(true)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const dawn = s.over && s.won
        if (dawn) {
          g.fillStyle = 'rgba(110, 80, 120, 0.16)'
          g.fillRect(0, 0, W, H)
          g.fillStyle = 'rgba(200, 140, 120, 0.12)'
          g.fillRect(0, 0, W, 24)
        }
        // the cold blue fire, smaller with every ember lost
        const k = s.embers / EMBERS
        glow(g, FX, FY, 10 + 14 * k, [90, 150, 255], 0.5 + 0.5 * k)
        const flick = Math.floor(time * 8) % 3
        px(g, FX - 4, FY + 3, '#2a2a33', 9, 2)
        if (s.embers > 0) {
          px(g, FX - 2, FY - 2 - Math.round(3 * k), '#4a7fd0', 5, 5 + Math.round(3 * k))
          px(g, FX - 1, FY - 1 - Math.round(2 * k) - (flick === 1 ? 1 : 0), '#9fd4ff', 3, 3 + Math.round(2 * k))
          px(g, FX, FY, '#e8f4ff')
        }
        // your lantern, with oil in it
        const lx = FX - 6
        glow(g, lx, FY + 1, 5 + s.oil / 25, [255, 200, 120], 0.25 + s.oil / 250)
        px(g, lx - 1, FY - 2, '#4d3a47', 3, 1)
        px(g, lx - 1, FY - 1, '#ffd99a', 3, 4)
        px(g, lx, FY, s.oil > 0 ? '#fff3c4' : '#5a4030')
        // flares
        for (const f of s.flares) {
          const fade = 1 - f.t / 0.3
          for (let r = 6; r < f.range; r += 2) {
            const spread = Math.tan(CONE) * r
            for (let w = -spread; w <= spread; w += 2.5) {
              const x = lx + Math.cos(f.a) * r - Math.sin(f.a) * w
              const y = FY + Math.sin(f.a) * r + Math.cos(f.a) * w
              if (((Math.round(x) + Math.round(y)) & 1) === 0) px(g, x, y, `rgba(255,214,150,${(0.5 * fade * (1 - r / f.range)).toFixed(2)})`)
            }
          }
        }
        // the aim, faintly
        if (!s.over) {
          for (let r = 10; r < 26; r += 4) px(g, lx + Math.cos(s.aim) * r, FY + Math.sin(s.aim) * r, 'rgba(255,220,170,0.35)')
        }
        // shapes of mist
        for (const sh of s.shapes) {
          const p = shapePos(sh)
          const near = clamp(1 - sh.r / 90, 0, 1)
          const c = sh.hp > 1 ? `rgba(150,160,200,${0.35 + near * 0.5})` : `rgba(190,200,225,${0.3 + near * 0.5})`
          drawShape(g, p.x, p.y, sh.size, sh.wob, c)
        }
        for (const f of s.flies) {
          const on = Math.sin(f.age * 4 + f.wob) > -0.3
          if (on) {
            glow(g, f.x, f.y + Math.sin(f.age * 2) * 3, 3, [230, 255, 150], 0.8)
            px(g, f.x, f.y + Math.sin(f.age * 2) * 3, '#eaff9e')
          }
        }
        // the haunting: one shape stays, and sits by the fire
        if (s.sitter) drawShape(g, FX + s.sitter.side * 11, FY + 4, 4, time * 0.4, 'rgba(190,200,225,0.8)', 0.6)
        // the little clock: the moon going down toward dawn
        const p = progress()
        line(g, 128, 10, 154, 10, '#2a2f44')
        disc(g, 128 + 26 * p, 10 - Math.sin(p * Math.PI) * 5, 1.5, dawn ? '#ffb070' : '#d8dcf0')
        // embers left, and oil
        for (let i = 0; i < EMBERS; i += 1) px(g, 4 + i * 4, 4, i < s.embers ? '#9fd4ff' : '#1a2233', 2, 2)
        px(g, 4, 9, '#1a1410', 30, 1)
        px(g, 4, 9, '#ffd99a', Math.round(30 * (s.oil / 100)), 1)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over ? s.message : !s.started ? `Tap the dark to begin. It comes from ${sides.length} sides tonight.` : `${s.banished} driven back`,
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

  /** The keepsake: a tally of the nights you've kept, notched like a post. */
  drawKeepsake(g, { nights = 0 }, w, h) {
    const n = Math.min(nights, 40)
    g.fillStyle = '#3a2414'
    for (let i = 0; i < n; i += 1) {
      const group = Math.floor(i / 5)
      const k = i % 5
      const x = 6 + (group % 6) * 11 + (k < 4 ? k * 2 : 0)
      const y = 6 + Math.floor(group / 6) * 14
      if (k < 4) g.fillRect(x, y, 1, 10)
      else for (let j = 0; j < 9; j += 1) g.fillRect(x - 1 + j, y + 8 - j, 1, 1)
    }
    if (!n) return
    g.fillStyle = '#4a7fd0'
    g.fillRect(w - 8, h - 8, 3, 4)
    g.fillStyle = '#9fd4ff'
    g.fillRect(w - 7, h - 7, 1, 2)
  },
}
