/**
 * A Night in the Ring (the Mushroom Ring, at night). Step into the fairy ring and dance, and time
 * outside runs wild: nights and days flicker past, the moon waxes and wanes, the woods turn through
 * the year's twelve moons (the Wolf Moon's deep snow, the Pink Moon's phlox, the Hunter's Moon's
 * falling leaves). The old stories say you come out a year and a day later. So step out (Space) when
 * the world comes round to the night you came in on: the same moon, the same shape of the moon, and
 * dark. Too soon or too late, and the time you're off is lost. Five nights, the dance quicker each.
 *
 * Together: tonight's five nights are the same for everyone.
 * The haunting: now and then, stepping out, your lantern stands where you left it at the ring's
 * edge, rusted through as if it had lain there for years. Then it's your lantern, as you left it.
 */
import { canvas, clamp, disc, glow, line, note, px, seeded } from './kit.js'

const W = 160
const H = 120
export const NIGHTS = 5
export const DAYS_PER_MOON = 4 // full, waning, dark, waxing
export const YEAR = 12 * DAYS_PER_MOON // the ring's year: twelve moons exactly, so they come round together
export const SECONDS_PER_DAY = [0.8, 0.7, 0.62, 0.55, 0.5] // the dance, quicker each night
export const NIGHT_HALF = 0.3 // how far either side of midnight is dark enough
const ENTER = 2.8
const OUT = 3
const SKY = 72 // the horizon
const GROUND = 76

export const PHASES = ['full', 'waning', 'dark', 'waxing']

/** The year's twelve moons, and how the woods look under each. */
export const MOONS = [
  { name: 'Wolf Moon', leaves: null, snow: 1, ground: ['#c8d2e0', '#98a6bc'], moon: '#e8eef8', extra: 'wolf' },
  { name: 'Snow Moon', leaves: null, snow: 1, ground: ['#d2dae6', '#a2aec2'], moon: '#e4ecf6', extra: 'snowfall' },
  { name: 'Worm Moon', leaves: null, snow: 0, ground: ['#5a4a32', '#3e3222'], moon: '#ece6d4', extra: 'thaw' },
  { name: 'Pink Moon', leaves: '#9ab86a', fill: 0.35, ground: ['#5a7a3a', '#3e5a2a'], flowers: ['#e48ab8', '#f2aed0'], moon: '#f4dce4' },
  { name: 'Flower Moon', leaves: '#7ab04a', fill: 0.75, ground: ['#4e8a3a', '#36682a'], flowers: ['#f4e05a', '#ffffff', '#a88ae0', '#e86a5a'], moon: '#f6f0dc' },
  { name: 'Strawberry Moon', leaves: '#3e8a3a', fill: 1, ground: ['#3e7a32', '#2a5a24'], flowers: ['#d8323a', '#c82a30'], moon: '#f2d8b0', extra: 'fireflies' },
  { name: 'Buck Moon', leaves: '#2e6e30', fill: 1, ground: ['#3a6e2c', '#28521e'], moon: '#f4e6c4', extra: 'deer' },
  { name: 'Sturgeon Moon', leaves: '#4a6e2c', fill: 1, ground: ['#7a8a3e', '#5a6a2c'], moon: '#f0d8a8', extra: 'haze' },
  { name: 'Harvest Moon', leaves: '#a0a03a', turn: '#d4a032', fill: 1, ground: ['#b09444', '#806a2c'], moon: '#f0a850', big: true, extra: 'harvest' },
  { name: "Hunter's Moon", leaves: '#c8502a', turn: '#e0902a', fill: 0.8, ground: ['#7a5a30', '#5a4020'], moon: '#f4c890', extra: 'falling' },
  { name: 'Beaver Moon', leaves: null, snow: 0, ground: ['#6a5034', '#4a3824'], fallen: true, moon: '#e8e8f0', extra: 'frost' },
  { name: 'Cold Moon', leaves: null, snow: 0.6, ground: ['#c0cad8', '#94a2b8'], moon: '#f0f4fa', extra: 'snowfall' },
]

/** Where in the year (and the day) t days after stepping in on day d0 at midnight: {moon (look), phase, frac (0 midnight … 0.5 noon)}. */
export function momentAt(d0, t) {
  const total = d0 + t
  const frac = ((total % 1) + 1) % 1
  // (a moon's look turns at noon of its last day, so its full-moon night is well inside it)
  const moon = ((Math.floor((total + 0.5) / DAYS_PER_MOON) % 12) + 12) % 12
  const phase = ((Math.floor(total) % DAYS_PER_MOON) + DAYS_PER_MOON) % DAYS_PER_MOON
  return { moon, phase, frac, dark: frac < NIGHT_HALF || frac > 1 - NIGHT_HALF }
}

/** Tonight's five nights (the same for everyone): the moon and the shape of it you step in under, each night. */
export function nightsFor(day) {
  const r = seeded(day, 'ringnight')
  const used = new Set()
  return Array.from({ length: NIGHTS }, () => {
    let moon
    do moon = Math.floor(r() * 12)
    while (used.has(moon))
    used.add(moon)
    const phase = Math.floor(r() * DAYS_PER_MOON)
    return { moon, phase, d0: moon * DAYS_PER_MOON + phase }
  })
}

/** How close a step out t days after stepping in comes to a year and a day: {score, perfect, line}. */
export function judge(t, nameAt) {
  const off = Math.abs(t - YEAR)
  const soon = t < YEAR
  if (off <= NIGHT_HALF) return { score: 100, perfect: true, off, line: 'Only a night has passed.' }
  const score = Math.max(0, Math.round(80 - 10 * off))
  if (off < 1) return { score, off, line: 'So nearly: the right moon, but by daylight.' }
  if (off < DAYS_PER_MOON) {
    const n = Math.round(off)
    return { score, off, line: `${n === 1 ? 'A night' : `${n} nights`} too ${soon ? 'soon' : 'late'}.` }
  }
  if (off < YEAR) {
    const m = Math.round(off / DAYS_PER_MOON)
    return { score, off, line: `${m === 1 ? 'A moon' : `${m} moons`} too ${soon ? 'soon' : 'late'}: you came out under the ${nameAt}.` }
  }
  return { score, off, line: 'You danced on and on. Years had gone.' }
}

// ---- the look of it ----

const mix = (a, b, u) => {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const [x, y] = [p(a), p(b)]
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * u)).join(',')})`
}

/** The treeline and the meadow, by day, under each of the twelve moons. */
function paintMoons() {
  const r = seeded('ringnight', 'trees')
  const trees = []
  for (let x = -6; x < W + 8; x += 7 + Math.floor(r() * 8)) {
    trees.push({ x, pine: r() < 0.4, h: 20 + Math.floor(r() * 18), w: 7 + Math.floor(r() * 6), seed: r() })
  }
  const far = []
  for (let x = 0; x < W; x += 4 + Math.floor(r() * 4)) far.push({ x, h: 6 + Math.floor(r() * 8) })
  const dots = Array.from({ length: 70 }, () => ({ x: Math.floor(r() * W), y: GROUND + 2 + Math.floor(r() * 26), k: r() }))
  return MOONS.map((m) => {
    const rr = seeded('ringnight', 'leaves', m.name)
    return canvas(W, H, (g) => {
      // the far woods: small pines, bluish with the distance
      for (const f of far) {
        for (let y = 0; y < f.h; y += 1) {
          const half = Math.floor((y / f.h) * 3)
          px(g, f.x - half, SKY - f.h + y + 2, '#2c3c3e', half * 2 + 1, 1)
          if (m.snow && y % 3 === 1) px(g, f.x - half, SKY - f.h + y + 2, '#b8c4d4', half + 1, 1)
        }
      }
      px(g, 0, SKY + 1, '#2c3c3e', W, GROUND - SKY)
      // the meadow beyond the ring
      for (let y = GROUND - 4; y < H; y += 1) px(g, 0, y, mix(m.ground[0], m.ground[1], (y - GROUND + 4) / (H - GROUND + 4)), W, 1)
      if (m.extra === 'thaw') for (const d of dots.slice(0, 14)) px(g, d.x, d.y, d.k < 0.5 ? '#c8d2e0' : '#3a4a5a', 4 + Math.floor(d.k * 5), 1) // the last snow, and puddles
      if (m.fallen) for (const d of dots) px(g, d.x, d.y, d.k < 0.5 ? '#8a5a2a' : '#a8703a') // fallen leaves
      if (m.extra === 'harvest') for (const d of dots) px(g, d.x, d.y - 2, '#d8b450', 1, 3) // tall gold grass
      if (m.flowers) for (const d of dots) if (d.k < 0.6) px(g, d.x, d.y, m.flowers[Math.floor(d.k * 10) % m.flowers.length])
      // the treeline
      for (const t of trees) {
        const base = GROUND - 1
        if (t.pine) {
          for (let y = 0; y < t.h; y += 1) {
            const half = Math.floor((y / t.h) * (t.w / 2)) + (y % 5 === 4 ? -1 : 0)
            px(g, t.x - half, base - t.h + y, '#1e3a28', half * 2 + 1, 1)
            if (m.snow && y % 5 === 1) px(g, t.x - half, base - t.h + y, '#dfe6ee', Math.max(1, half), 1)
          }
          px(g, t.x, base, '#2a1e14', 1, 2)
          continue
        }
        // a broadleaf: its trunk and branches, and (in leaf) its crown
        px(g, t.x, base - t.h + 6, '#3a2e24', 2, t.h - 5)
        const top = base - t.h
        line(g, t.x, top + 10, t.x - 5, top + 3, '#3a2e24')
        line(g, t.x + 1, top + 8, t.x + 6, top + 2, '#3a2e24')
        line(g, t.x, top + 14, t.x - 4, top + 10, '#3a2e24')
        if (m.leaves) {
          for (let k = 0; k < 9; k += 1) {
            if (rr() > m.fill) continue
            const bx = t.x + Math.round((rr() - 0.5) * t.w * 1.4)
            const by = top + 2 + Math.round(rr() * 12)
            disc(g, bx, by, 2 + Math.floor(rr() * 2), m.turn && rr() < 0.45 ? m.turn : m.leaves)
          }
        }
        if (m.snow) {
          px(g, t.x - 5, top + 3, '#dfe6ee', 2, 1)
          px(g, t.x + 5, top + 2, '#dfe6ee', 2, 1)
          px(g, t.x - 4, top + 10, '#dfe6ee', 2, 1)
        }
      }
      if (m.extra === 'deer') {
        // a stag at the edge of the trees
        const x = 118
        const y = GROUND + 1
        px(g, x, y - 6, '#6a4a2e', 8, 3)
        px(g, x + 7, y - 9, '#6a4a2e', 2, 4)
        px(g, x + 8, y - 10, '#6a4a2e', 2, 2)
        for (const lx of [x, x + 2, x + 5, x + 7]) px(g, lx, y - 3, '#4a3020', 1, 3)
        line(g, x + 8, y - 11, x + 6, y - 15, '#8a7050')
        line(g, x + 9, y - 11, x + 11, y - 15, '#8a7050')
        px(g, x + 5, y - 14, '#8a7050')
        px(g, x + 12, y - 14, '#8a7050')
      }
    })
  })
}

/** The moon, waxing or waning: lit on the right as it waxes, on the left as it wanes. */
function drawMoon(g, x, y, r, phase, tint) {
  x = Math.round(x)
  y = Math.round(y)
  for (let dy = -r; dy <= r; dy += 1) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.6))
    if (phase === 0) px(g, x - half, y + dy, tint, half * 2 + 1, 1)
    else if (phase === 2) {
      // dark: only the faintest rim
      px(g, x - half, y + dy, '#1c2232')
      px(g, x + half, y + dy, '#1c2232')
    } else {
      px(g, x - half, y + dy, '#262c40', half * 2 + 1, 1)
      if (phase === 1) px(g, x - half, y + dy, tint, half + 1, 1)
      else px(g, x, y + dy, tint, half + 1, 1)
    }
  }
}

/** Your lantern, set down at the ring's edge: as you left it, or (rusted) as if years had gone. */
function drawLantern(g, x, y, rusted, time) {
  const frame = rusted ? '#6a3a1e' : '#b08a3a'
  px(g, x - 2, y - 9, frame, 5, 1)
  px(g, x - 1, y - 11, frame, 3, 2)
  px(g, x, y - 13, frame, 1, 2)
  px(g, x - 2, y - 8, frame, 1, 7)
  px(g, x + 2, y - 8, frame, 1, 7)
  px(g, x - 2, y - 1, frame, 5, 1)
  if (rusted) {
    px(g, x - 1, y - 8, '#1e1812', 3, 7) // the glass, black, cracked
    px(g, x, y - 6, '#4a2a16')
    px(g, x - 1, y - 3, '#8a4a22')
    px(g, x + 2, y - 5, '#8a4a22') // rust, eating through
    px(g, x - 2, y - 4, '#3a2214')
    return
  }
  glow(g, x, y - 5, 7, [244, 208, 128], 0.5 + 0.08 * Math.sin(time * 7))
  px(g, x - 1, y - 8, '#f4d888', 3, 7)
  px(g, x, y - 6, '#fff4c8', 1, 3)
}

export const A_NIGHT_IN_THE_RING = {
  id: 'ringnight',
  title: 'A Night in the Ring',
  size: [W, H],
  help: 'Remember the night you step in · the woods race through the year · Space (or tap) to step out when the same moon comes round, the same shape, in the dark',
  fieldNote: 'A fairy ring is one fungus, spreading out underground a little each year; its mushrooms come up round the edge. The moons’ names come down from Native American, colonial and European ways of keeping the year.',
  sounds: ['night', 'leaf'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const looks = paintMoons()
    // and each, by night (darkened where there's land, not sky, so a low moon isn't dimmed)
    const darks = looks.map((c) =>
      canvas(W, H, (g) => {
        g.drawImage(c, 0, 0)
        g.globalCompositeOperation = 'source-atop'
        g.fillStyle = 'rgba(6,8,20,0.82)'
        g.fillRect(0, 0, W, H)
      }),
    )
    const nights = nightsFor(day)
    const stars = Array.from({ length: 50 }, (_, k) => ({ x: (k * 53 + 7) % W, y: (k * 29 + 3) % (SKY - 12), b: (k * 37) % 7 }))
    sound.loop('night', { volume: 0.25 })
    let s

    function reset() {
      s = { t: 0, n: 0, phase: 'enter', phaseT: 0, days: 0, results: [], score: 0, rust: rng() < 0.5 ? Math.floor(rng() * NIGHTS) : -1, out: null, over: false }
      sound.chime(note(2), { volume: 0.05 })
    }
    reset()

    const night = () => nights[s.n]
    const now = () => momentAt(night().d0, s.days)

    function stepOut() {
      const at = now()
      const verdict = judge(s.days, MOONS[at.moon].name)
      s.results.push(verdict.score)
      s.score += verdict.score
      s.out = { ...verdict, at, rusted: s.rust === s.n }
      s.phase = 'out'
      s.phaseT = 0
      if (verdict.perfect) {
        sound.chime(note(7), { volume: 0.06, duration: 0.8 })
        sound.chime(note(9), { volume: 0.06, duration: 1, delay: 0.2 })
      } else sound.chime(note(-3), { volume: 0.05, duration: 0.9 })
      sound.play('leaf', { volume: 0.2, rate: 0.8 })
    }

    function end() {
      s.over = true
      const perfect = s.results.filter((v) => v === 100).length
      finish({ score: s.score, keepsake: { nights: s.results, perfect }, message: `${perfect === NIGHTS ? 'All five nights' : `${perfect} of five nights`} home on time.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.phaseT += dt
        if (s.phase === 'enter') {
          if (s.phaseT >= ENTER) {
            s.phase = 'dance'
            s.phaseT = 0
            s.days = 0
            sound.chime(note(4), { volume: 0.04, duration: 0.5 })
          }
          return
        }
        if (s.phase === 'out') {
          if (s.phaseT >= OUT) {
            if (s.n + 1 >= NIGHTS) return end()
            s.n += 1
            s.phase = 'enter'
            s.phaseT = 0
            s.days = 0
            s.out = null
            sound.chime(note(2), { volume: 0.05 })
          }
          return
        }
        // the dance: time outside runs, quicker each night
        const before = now().moon
        s.days += dt / SECONDS_PER_DAY[s.n]
        if (now().moon !== before) sound.play('leaf', { volume: 0.06, rate: 1.4 })
        if (s.phaseT > 0.4 && input.pressed) return stepOut()
        if (s.days > YEAR * 1.5) stepOut() // (you danced on, and on)
      },

      draw(g, time) {
        const at = s.phase === 'enter' ? momentAt(night().d0, 0) : s.phase === 'out' ? s.out.at : now()
        const look = MOONS[at.moon]
        const total = night().d0 + (s.phase === 'enter' ? 0 : s.phase === 'out' ? s.days : s.days)
        // how high the sun is: −1 midnight … 1 noon
        const sun = -Math.cos(at.frac * Math.PI * 2)
        const daylight = clamp((sun + 0.15) / 0.55, 0, 1)
        const dusk = clamp(1 - Math.abs(sun) / 0.3, 0, 1)
        // the sky
        for (let y = 0; y < SKY; y += 2) {
          const u = y / SKY
          const nightC = mix('#04060f', '#141c32', u)
          const dayC = mix('#4a6a9a', '#a8bcd0', u)
          const duskC = mix('#1e2446', '#c4745a', u)
          g.fillStyle = nightC
          g.fillRect(0, y, W, 2)
          if (daylight > 0) {
            g.globalAlpha = daylight
            g.fillStyle = dayC
            g.fillRect(0, y, W, 2)
          }
          if (dusk > 0) {
            g.globalAlpha = dusk * 0.7
            g.fillStyle = duskC
            g.fillRect(0, y, W, 2)
          }
          g.globalAlpha = 1
        }
        const starry = clamp(1 - daylight * 2, 0, 1) * (at.phase === 0 ? 0.5 : at.phase === 2 ? 1 : 0.75)
        for (const st of stars) if (starry > 0 && (st.b + Math.floor(time * 2)) % 7 !== 0) px(g, st.x, st.y, `rgba(210,216,240,${(starry * (0.4 + st.b / 12)).toFixed(2)})`)
        // the sun by day, the moon by night (rising at dusk, setting at dawn)
        if (sun > -0.1) {
          const u = (at.frac - 0.25) / 0.5
          disc(g, 18 + u * 124, SKY - 4 - Math.max(0, sun) * 50, 3, '#f0e4b4')
        }
        const moonUp = -sun
        if (moonUp > -0.1) {
          const u = (((at.frac + 0.5) % 1) - 0.25) / 0.5
          const mx = 18 + u * 124
          const my = SKY - 4 - Math.max(0, moonUp) * (look.big ? 34 : 48)
          if (at.phase !== 2) glow(g, mx, my, 10, [220, 226, 240], 0.25 * (at.phase === 0 ? 1 : 0.6))
          drawMoon(g, mx, my, look.big ? 6 : 5, at.phase, look.moon)
        }
        // the woods: this moon's look (crossing into the next at the turn of the moon)
        const into = ((total + 0.5) % DAYS_PER_MOON + DAYS_PER_MOON) % DAYS_PER_MOON
        // (and the dark over them, lifted by the moon: least at the full, most when it's dark)
        const dark = (1 - daylight) * (at.phase === 0 ? 0.72 : at.phase === 2 ? 1 : 0.85)
        const woods = (k, alpha) => {
          g.globalAlpha = alpha
          g.drawImage(looks[k], 0, 0)
          g.globalAlpha = alpha * dark
          g.drawImage(darks[k], 0, 0)
          g.globalAlpha = 1
        }
        woods(at.moon, 1)
        if (s.phase === 'dance' && into < 0.5) woods((at.moon + 11) % 12, 1 - into / 0.5)
        // what's about, this moon
        if (look.extra === 'snowfall') for (let k = 0; k < 26; k += 1) px(g, (k * 37 + Math.sin(time + k) * 4 + W) % W, (k * 23 + time * (10 + (k % 3) * 4)) % H, 'rgba(232,238,246,0.8)')
        if (look.extra === 'falling') for (let k = 0; k < 10; k += 1) px(g, (k * 41 + Math.sin(time * 1.3 + k) * 8 + W) % W, (k * 31 + time * 9) % H, k % 2 ? '#d0602e' : '#e0a030')
        if (look.extra === 'fireflies' && daylight < 0.3) for (let k = 0; k < 12; k += 1) if (Math.sin(time * 2.1 + k * 1.7) > 0.4) px(g, (k * 47 + 9) % W, GROUND - 6 + ((k * 13) % 26) + Math.sin(time + k) * 2, '#d0f070')
        if (look.extra === 'haze') {
          g.fillStyle = 'rgba(200,200,180,0.12)'
          g.fillRect(0, GROUND - 6, W, 10)
        }
        if (look.extra === 'frost' && daylight < 0.4) for (let k = 0; k < 14; k += 1) if (Math.sin(time * 3 + k * 2.3) > 0.7) px(g, (k * 53 + 11) % W, GROUND + 4 + ((k * 17) % 22), '#e8f0ff')
        if (look.extra === 'wolf' && daylight < 0.4) {
          // on the snowy rise, at night: a wolf, its eyes catching the moon
          const x = 130
          const y = GROUND - 2
          px(g, x, y - 5, '#3a4250', 9, 3)
          px(g, x + 8, y - 8, '#3a4250', 3, 3)
          px(g, x + 9, y - 9, '#3a4250')
          px(g, x - 2, y - 6, '#3a4250', 3, 1)
          for (const lx of [x, x + 2, x + 6, x + 8]) px(g, lx, y - 2, '#3a4250', 1, 3)
          px(g, x + 10, y - 7, '#e8e0a0')
        }
        // the ring round you: pale caps, glowing a little more in the dark, dancing
        const dancing = s.phase === 'dance'
        for (let k = 0; k < 16; k += 1) {
          const a = (k / 16) * Math.PI * 2
          const near = Math.sin(a) > 0
          const x = 80 + Math.cos(a) * 74
          const y = 104 + Math.sin(a) * 12 - (dancing ? Math.abs(Math.sin(time * 3 + k)) * 1.5 : 0)
          const size = near ? 3 : 2
          if (daylight < 0.6) glow(g, x, y - 2, 4, [232, 226, 200], 0.3 * (1 - daylight))
          px(g, x - size, y - size, '#e8e0c8', size * 2 + 1, size)
          px(g, x - size + 1, y - size - 1, '#f4eedc', size * 2 - 1, 1)
          px(g, x, y, '#c8bea4', 1, size)
        }
        // the fair lights, dancing round the ring with you
        if (dancing && daylight < 0.7) {
          for (let k = 0; k < 4; k += 1) {
            const a = time * (0.9 + k * 0.17) + k * 1.6
            px(g, 80 + Math.cos(a) * 58, 100 + Math.sin(a) * 9 - 4, 'rgba(240,244,210,0.8)')
          }
        }
        // your lantern, at the ring's edge, where you set it down
        drawLantern(g, 26, 114, s.phase === 'out' && s.out.rusted && s.phaseT < 1.6, time)

        // the night you came in on, kept in the corner: the moon's shape, and the woods' colour
        const n = night()
        const kept = MOONS[n.moon]
        g.fillStyle = 'rgba(8,10,20,0.7)'
        g.fillRect(W - 30, 2, 28, 15)
        drawMoon(g, W - 22, 9, 4, n.phase, kept.moon)
        px(g, W - 13, 4, kept.leaves ?? (kept.snow ? '#dfe6ee' : kept.ground[0]), 6, 4)
        px(g, W - 13, 9, kept.ground[0], 6, 4)
        // and the five nights
        for (let k = 0; k < NIGHTS; k += 1) {
          const done = s.results[k]
          const c = done === undefined ? (k === s.n ? `rgba(232,226,200,${(0.5 + 0.4 * Math.sin(time * 4)).toFixed(2)})` : '#3a3a44') : done === 100 ? '#f4ecc8' : done >= 40 ? '#a89a72' : '#5a5448'
          px(g, 4 + k * 6, 4, c, 4, 4)
        }
      },

      status() {
        const n = night()
        const kept = `${MOONS[n.moon].name}, ${PHASES[n.phase]}`
        let message
        if (s.phase === 'enter') message = `Night ${s.n + 1} of ${NIGHTS}. You step into the ring under the ${kept}. Remember it.`
        else if (s.phase === 'out') message = s.out.line
        else {
          const at = now()
          message = at.moon === n.moon ? `The ${MOONS[n.moon].name} again… you came in on the ${PHASES[n.phase]} moon, in the dark.` : `Under the ${MOONS[at.moon].name} · you came in under the ${kept}`
        }
        return { score: s.score, over: s.over, message }
      },
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: your five nights, as moons: bright for each you came home on time. */
  drawKeepsake(g, { nights = [] }, w, h) {
    nights.forEach((v, k) => {
      const x = Math.round(8 + k * ((w - 16) / Math.max(1, NIGHTS - 1)))
      g.fillStyle = v === 100 ? '#f4ecc8' : v >= 40 ? '#a89a72' : '#5a5448'
      for (let dy = -4; dy <= 4; dy += 1) {
        const half = Math.floor(Math.sqrt(16 - dy * dy + 2))
        g.fillRect(x - half, Math.round(h / 2) + dy, half * 2 + 1, 1)
      }
    })
  },
}
