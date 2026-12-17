/**
 * Fiddleheads (Fern Hollow). New fronds come up among the roots as tight curls and unfurl. Touch each
 * the moment it's fully open to shake its spores loose. Too early and it curls back up; too late and
 * it withers. Five withered and the round is over.
 *
 * Kinds of fern, each unfurling its own way: ostrich ferns, steady; bracken, quick and soon gone;
 * cinnamon ferns, whose rust-brown spore stalk rises a beat after the frond opens (touch the stalk);
 * and now and then a pale one that curls the wrong way, opens, folds shut and opens again. Only the
 * second time counts.
 *
 * The air turns slowly round the hollow, one way or the other, and spores drift on it to the next
 * frond round: an empty spot sprouts, and a frond still coming up opens sooner. Fronds set going by
 * the last one's spores make a chain, and score more; a chain can run all the way round. Later in
 * spring the air turns back the other way now and then.
 *
 * Ten days of spring: each day has fronds to open, and the hollow fills in, from four spots in bare
 * moss to eight round the rim and one in the middle, with more kinds, quicker.
 *
 * The haunting: once, a fiddlehead unfurls into a small pale hand, waves, and is a frond again.
 */
import { banded, clamp, glow, note, paint, px, TAU } from './kit.js'

const W = 160
const H = 120
const CX = 80
const CY = 68
const RX = 56
const RY = 32
const MISSES = 5
const CENTRE = 8
export const DAYS = 10

/** Where spot i is: 0 at the top, round clockwise like a compass to 7; 8 is the middle. */
export const spotXY = (i) => {
  if (i === CENTRE) return { x: CX, y: CY + 6 }
  const a = (i / 8) * TAU - Math.PI / 2
  return { x: Math.round(CX + Math.cos(a) * RX), y: Math.round(CY + Math.sin(a) * RY) }
}

/** The spot the arrows point at: ↑ is 0, ↑→ is 1, → is 2, and so on round. */
export function spotForArrows({ up, down, left, right }) {
  const dx = (right ? 1 : 0) - (left ? 1 : 0)
  const dy = (down ? 1 : 0) - (up ? 1 : 0)
  if (!dx && !dy) return null
  return (Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (TAU / 8)) + 8) % 8
}

/** The spots open in the hollow on day n: four, then eight round the rim, then one in the middle. */
export function spotsFor(n) {
  if (n <= 2) return [0, 2, 4, 6]
  if (n <= 4) return [0, 1, 2, 3, 4, 5, 6, 7]
  return [0, 1, 2, 3, 4, 5, 6, 7, CENTRE]
}

/** Day n of spring (1–10): how many fronds to open, how quickly they come, and which kinds. */
export function dayOf(n) {
  const f = (n - 1) / (DAYS - 1)
  return {
    n,
    need: 8 + 2 * (n - 1),
    unfurl: 1.25 - 0.6 * f,
    open: 0.8 - 0.4 * f,
    every: 1.8 - 1 * f, // about this long between new fiddleheads (besides the ones spores bring)
    kinds: [['ostrich', 1], ...(n >= 2 ? [['bracken', 0.45]] : []), ...(n >= 3 ? [['cinnamon', 0.3]] : []), ...(n >= 4 ? [['pale', 0.08]] : [])],
    patterns: n >= 3, // rings and runs round the hollow
    gusty: n >= 6, // the breeze shifts during the day
  }
}

/** How a kind comes up: its phases in order; a touch in 'open' shakes its spores, any other is too early. */
export function phasesOf(kind, d, rand = Math.random) {
  const curl = 0.5 + rand() * 0.6
  if (kind === 'bracken') return [['curl', curl * 0.6], ['unfurl', d.unfurl * 0.6], ['open', d.open * 0.65]]
  if (kind === 'cinnamon') return [['curl', curl], ['unfurl', d.unfurl], ['frond', 0.45], ['stalk', 0.55], ['open', d.open]]
  if (kind === 'pale') return [['curl', curl], ['unfurl', d.unfurl], ['fake', d.open * 0.9], ['fold', 0.45], ['reopen', 0.35], ['open', d.open]]
  return [['curl', curl], ['unfurl', d.unfurl], ['open', d.open]]
}

/** Which way a phase leaves the frond: 0 a curl, 1 fully open. */
function openness(phase, u) {
  if (phase === 'curl') return u * 0.1
  if (phase === 'unfurl') return 0.1 + u * 0.8
  if (phase === 'fold') return 1 - u * 0.7
  if (phase === 'reopen') return 0.3 + u * 0.7
  return 1
}

const LOOKS = {
  ostrich: { curl: '#5a8a3a', unfurl: '#7aaa48', open: '#a8dc70', glow: [190, 255, 150] },
  bracken: { curl: '#7a8a34', unfurl: '#a0b84a', open: '#c8e060', glow: [220, 255, 130], coarse: true },
  cinnamon: { curl: '#5a8a3a', unfurl: '#7aaa48', open: '#8ab858', glow: [255, 170, 100] },
  pale: { curl: '#9aa496', unfurl: '#c4ccbe', open: '#e4e8dc', glow: [220, 230, 255], flip: true },
}

function backdrop() {
  return paint(W, H, (x, y) => {
    const dx = (x - CX) / (RX + 22)
    const dy = (y - CY) / (RY + 20)
    const d = Math.hypot(dx, dy)
    // roots crossing the hollow's rim
    const root = Math.abs(Math.sin(x * 0.11 + y * 0.05) * 18 - (y - 30)) < 1.2 || Math.abs(Math.sin(x * 0.07 - 1) * 14 - (y - 100)) < 1
    if (root && d > 0.75) return [58, 44, 32]
    if (d > 1) return banded([[0, '#16120e'], [1, '#0c0a08']], Math.min(1, (d - 1) * 2), x, y)
    return banded([[0, '#26301e'], [1, '#1a2214']], d, x, y, { spread: 0.12 })
  })
}

/** A frond at its spot: open (0 a curl, 1 fully open). Coarse for bracken; flipped curls the wrong way. */
function drawFrond(g, x, y, open, color, lean = 0, { coarse = false, flip = false } = {}) {
  const tall = Math.round(3 + open * 10)
  const side = flip ? -1 : 1
  for (let k = 0; k < tall; k += 1) px(g, x + Math.round(lean * k * 0.15), y - k, color)
  const top = { x: x + Math.round(lean * tall * 0.15), y: y - tall }
  if (open < 0.95) {
    // the curl at the top: tighter the less it's open
    const r = Math.max(1, Math.round(2.5 - open * 1.5))
    for (let a = 0; a < TAU * (1.4 - open); a += 0.5) px(g, top.x + side * Math.round(Math.cos(a) * r * (1 - a / 12)), top.y + Math.round(Math.sin(a) * r * (1 - a / 12)), color)
  }
  // the pinnae, opening out along the stem
  const pairs = Math.floor(open * (coarse ? 4 : 5))
  for (let k = 0; k < pairs; k += 1) {
    const yy = y - 3 - k * (coarse ? 3 : 2)
    const len = Math.max(1, Math.round((5 - k) * open * (coarse ? 1.25 : 0.9)))
    px(g, x - len + Math.round(lean * (y - yy) * 0.15), yy, color, len, 1)
    px(g, x + 1 + Math.round(lean * (y - yy) * 0.15), yy, color, len, 1)
  }
}

export const FIDDLEHEADS = {
  id: 'fiddleheads',
  title: 'Fiddleheads',
  size: [W, H],
  controls: 'dirs',
  help: 'Arrows point at a frond (two together for the corners), Space the middle one, or tap a frond · touch each the moment it opens · its spores drift round the hollow to the next',
  fieldNote: 'Ferns never flower. They spread by spores, from the undersides of their fronds.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    const pick = () => {
      const kinds = s.d.kinds
      let r = rng() * kinds.reduce((a, [, w]) => a + w, 0)
      for (const [kind, w] of kinds) if ((r -= w) < 0) return kind
      return 'ostrich'
    }
    const active = (i) => s.spots_.includes(i)

    function reset() {
      s = {
        t: 0,
        spots: Array.from({ length: 9 }, () => ({ state: 'idle' })),
        spots_: [],
        day: 0,
        d: null,
        opened: 0,
        next: 1.2,
        score: 0,
        combo: 0,
        misses: 0,
        caught: 0,
        chainShown: 0,
        chainFor: 0,
        clouds: [],
        ferns: [], // the hollow filling in: grown ferns and sporelings, drawn behind
        motes: Array.from({ length: 12 }, (_, k) => ({ a: (k / 12) * TAU + rng() * 0.4, r: 0.45 + rng() * 0.6 })),
        swirl: 1, // which way the air turns round the hollow: 1 clockwise, -1 the other way
        spin: 0,
        gustAt: Infinity,
        rest: 0,
        aim: null,
        marks: [], // where you touched, and how it went
        hand: rng() < 0.4 ? 20 + rng() * 40 : Infinity, // when the haunting comes, if it does
        over: false,
      }
      startDay(1)
    }

    function startDay(n) {
      s.day = n
      s.d = dayOf(n)
      s.spots_ = spotsFor(n)
      s.opened = 0
      s.next = 1
      s.swirl = rng() < 0.5 ? 1 : -1
      s.gustAt = s.d.gusty ? s.t + 10 + rng() * 6 : Infinity
      // the hollow fills in: a few more grown ferns round the rim each day
      for (let k = 0; k < 3 + n && s.ferns.length < 90; k += 1) {
        // out on the rim, between the spots, so they're never mistaken for one
        const a = ((Math.floor(rng() * 8) + 0.5) / 8) * TAU - Math.PI / 2 + (rng() - 0.5) * 0.35
        const r = 1.22 + rng() * 0.22
        s.ferns.push({ x: CX + Math.cos(a) * RX * r, y: CY + 8 + Math.sin(a) * RY * r, lean: (rng() - 0.5) * 4, size: 0.6 + rng() * 0.4, grown: true })
      }
    }

    function sprout(i, delay = 0, kind = pick(), chain = 0) {
      if (!active(i) || s.spots[i].state !== 'idle') return false
      s.spots[i] = { state: 'grow', kind, phases: phasesOf(kind, s.d, rng), k: 0, t: -delay, chain }
      return true
    }

    function spawn() {
      const growing = s.spots.filter((sp) => sp.state === 'grow').length
      if (growing >= Math.max(2, Math.floor(s.spots_.length * 0.6))) return
      const free = s.spots_.filter((i) => s.spots[i].state === 'idle')
      if (!free.length) return
      const r = s.d.patterns ? rng() : 0
      if (r < 0.6) sprout(free[Math.floor(rng() * free.length)])
      else if (r < 0.82) {
        // a ring: one after another round the hollow
        const rim = s.spots_.filter((i) => i !== CENTRE)
        const start = Math.floor(rng() * rim.length)
        const dir = rng() < 0.5 ? 1 : -1
        const kind = pick()
        for (let k = 0; k < 3; k += 1) sprout(rim[(start + dir * k + rim.length * 4) % rim.length], k * 0.3, kind)
      } else {
        // a run: two at once
        for (let k = 0; k < 2; k += 1) sprout(free[Math.floor(rng() * free.length)])
      }
    }

    /** The next spot round the hollow from spot i, the way the air turns (dir 1 clockwise, -1 not). */
    function downwind(i, dir) {
      const rim = s.spots_.filter((j) => j !== CENTRE)
      if (i === CENTRE) return rim[Math.floor(rng() * rim.length)] // from the middle, they go anywhere
      return rim[(rim.indexOf(i) + dir + rim.length) % rim.length]
    }

    function release(i, kind, chain) {
      // the pale one's spores go the wrong way, against the air
      const dir = kind === 'pale' ? -s.swirl : s.swirl
      s.clouds.push({ from: i, target: downwind(i, dir), dx: kind === 'cinnamon' ? 3 : 0, dir, kind, chain, t: 0, dur: 1.2 })
    }

    /** Where a cloud of spores is: round the rim on the turning air, or straight out from the middle. */
    function cloudAt(c) {
      const k = c.t / c.dur
      const a = spotXY(c.from)
      const b = spotXY(c.target)
      let x = a.x + (b.x - a.x) * k
      let y = a.y + (b.y - a.y) * k
      if (c.from !== CENTRE && c.target !== CENTRE) {
        const from = (c.from / 8) * TAU - Math.PI / 2
        let turn = ((c.target - c.from) / 8) * TAU
        while (c.dir > 0 && turn <= 0) turn += TAU
        while (c.dir < 0 && turn >= 0) turn -= TAU
        x = CX + Math.cos(from + turn * k) * RX * 0.95
        y = CY + Math.sin(from + turn * k) * RY * 0.95
      }
      return { x: x + c.dx * (1 - k), y: y - 11 + 6 * k - Math.sin(k * Math.PI) * 4 }
    }

    /** Spores settling on a spot: an empty one sprouts, and a frond still coming up opens sooner. */
    function settle(j, kind, chain) {
      const sp = s.spots[j]
      if (sp.state === 'idle') return sprout(j, 0.15, kind === 'pale' ? 'ostrich' : kind, chain)
      if (sp.state === 'grow' && sp.phases[sp.k][0] !== 'open') {
        if (sp.t < 0) sp.t = 0
        sp.t += (sp.phases[sp.k][1] - sp.t) * 0.5
        sp.chain = Math.max(sp.chain, chain)
        sp.nudged = 0.5
        return true
      }
      return false
    }

    function touch(i) {
      if (i == null || !active(i)) return
      const sp = s.spots[i]
      if (sp.state !== 'grow' || sp.t < 0) return
      const phase = sp.phases[sp.k][0]
      if (phase === 'open') return caught(i)
      // too early: it curls back up
      s.spots[i] = { state: 'back', t: 0, dur: 0.4, kind: sp.kind, from: openness(phase, clamp(sp.t / sp.phases[sp.k][1], 0, 1)) }
      s.combo = 0
      s.marks.push({ i, t: 0.4, color: '#c8a060' })
    }

    function caught(i) {
      const sp = s.spots[i]
      s.combo = Math.min(10, s.combo + 1)
      s.score += 10 + s.combo * 2 + sp.chain * 5 + (sp.kind === 'cinnamon' ? 5 : sp.kind === 'pale' ? 10 : 0)
      s.caught += 1
      s.opened += 1
      if (sp.chain >= 2) {
        s.chainShown = 1.6
        s.chainFor = sp.chain
      }
      s.spots[i] = { state: 'idle' }
      s.marks.push({ i, t: 0.3, color: '#f0f0c0' })
      release(i, sp.kind, sp.chain + 1)
      sound.play('leaf', { volume: 0.3, rate: 1.4 })
      sound.chime(note(s.combo + 2 + Math.min(4, sp.chain)), { volume: 0.06, duration: 0.5 })
      if (s.opened >= s.d.need) dayDone()
    }

    function miss(i) {
      s.misses += 1
      s.combo = 0
      s.marks.push({ i, t: 0.4, color: '#8a5a3a' })
      sound.play('leaf', { volume: 0.15, rate: 0.6 })
      if (s.misses >= MISSES) end(false)
    }

    function dayDone() {
      s.score += 25 * s.day
      if (s.day >= DAYS) return end(true)
      // what's still coming up sinks back into the moss, no harm done
      s.spots = s.spots.map((sp) => (sp.state === 'grow' && sp.t >= 0 ? { state: 'fade', t: 0, dur: 0.6, kind: sp.kind, from: openness(sp.phases[sp.k][0], clamp(sp.t / sp.phases[sp.k][1], 0, 1)) } : sp.state === 'grow' ? { state: 'idle' } : sp))
      s.clouds = []
      s.rest = 2.4
      sound.chime(note(9), { volume: 0.06, duration: 1.2 })
    }

    function end(done) {
      s.over = true
      const n = s.caught
      const message = done ? `By the tenth day the hollow is full of ferns. ${n} fronds shook their spores loose.` : `${n} frond${n === 1 ? '' : 's'} shook their spores loose, by day ${s.day}.`
      s.message = message
      finish({ score: s.score, keepsake: { spores: s.caught, days: s.day }, message })
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt

        // the air turning round the hollow, and the motes it carries; later it turns back now and then
        if (s.t >= s.gustAt) {
          s.swirl = -s.swirl
          s.gustAt = s.t + 12 + rng() * 6
        }
        s.spin += clamp(s.swirl * 0.4 - s.spin, -dt * 0.5, dt * 0.5)
        for (const m of s.motes) m.a += (s.spin * dt) / m.r

        // touching: a tap on a frond, the arrows pointing at one, or Space for the middle
        if (!s.rest) {
          if (input.pressed && input.pointer && !input.taps.has('button')) {
            let best = null
            for (const k of s.spots_) {
              const p = spotXY(k)
              const d = Math.hypot(p.x - input.pointer.x, p.y - 6 - input.pointer.y)
              if (d < 18 && (!best || d < best.d)) best = { k, d }
            }
            if (best) touch(best.k)
          } else if (input.taps.has('button')) touch(CENTRE)
          const arrows = ['up', 'down', 'left', 'right'].filter((k) => input.taps.has(k))
          if (arrows.length) {
            // a moment to catch the second arrow of a corner (when there are corners)
            s.aim ??= { t: s.spots_.includes(1) ? 0.06 : 0, keys: new Set() }
            for (const k of arrows) s.aim.keys.add(k)
          }
          if (s.aim) {
            for (const k of ['up', 'down', 'left', 'right']) if (input[k]) s.aim.keys.add(k)
            if ((s.aim.t -= dt) <= 0) {
              const keys = s.aim.keys
              s.aim = null
              touch(spotForArrows({ up: keys.has('up'), down: keys.has('down'), left: keys.has('left'), right: keys.has('right') }))
            }
          }
        }
        if (s.over) return

        if (s.rest > 0) {
          if ((s.rest -= dt) <= 0) {
            s.rest = 0
            startDay(s.day + 1)
          }
        } else if ((s.next -= dt) <= 0) {
          spawn()
          s.next = s.d.every * (0.7 + rng() * 0.6)
        }
        if (s.t > s.hand && !s.rest) {
          const free = s.spots_.find((i) => s.spots[i].state === 'idle')
          if (free != null) s.spots[free] = { state: 'hand', t: 0, dur: 1.8 }
          s.hand = Infinity
        }

        s.spots.forEach((sp, i) => {
          if (sp.state === 'idle') return
          sp.t += dt
          if (sp.nudged) sp.nudged = Math.max(0, sp.nudged - dt)
          if (sp.state === 'grow') {
            while (sp.t >= 0 && sp.t >= sp.phases[sp.k][1]) {
              sp.t -= sp.phases[sp.k][1]
              if (sp.k === sp.phases.length - 1) {
                s.spots[i] = { state: 'wither', t: 0, dur: 0.8, kind: sp.kind }
                miss(i)
                return
              }
              sp.k += 1
            }
          } else if (sp.t > sp.dur) s.spots[i] = { state: 'idle' }
        })

        s.clouds = s.clouds.filter((c) => {
          if ((c.t += dt) < c.dur) return true
          if (s.rest) return false
          if (!settle(c.target, c.kind, c.chain) && s.ferns.length < 90) {
            // nothing there to take them: a sporeling comes up in the moss beside it
            const p = spotXY(c.target)
            s.ferns.push({ x: p.x + (rng() < 0.5 ? -1 : 1) * (6 + rng() * 4), y: p.y + 1 + rng() * 4, lean: (rng() - 0.5) * 3, size: 0.25 + rng() * 0.2 })
          }
          return false
        })
        s.marks = s.marks.filter((m) => (m.t -= dt) > 0)
        s.chainShown = Math.max(0, s.chainShown - dt)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the hollow greening as the days go
        glow(g, CX, CY, 70, [90, 150, 60], 0.012 * s.day)
        for (const f of s.ferns) drawFrond(g, Math.round(f.x), Math.round(f.y), f.size, f.grown ? '#2e4626' : '#344e28', f.lean)
        // which way the air is turning: motes drifting round over the moss
        for (const m of s.motes) px(g, CX + Math.cos(m.a) * RX * m.r, CY + 4 + Math.sin(m.a) * RY * m.r, 'rgba(220,230,170,0.25)')

        s.spots.forEach((sp, i) => {
          if (!active(i) && sp.state === 'idle') return
          const { x, y } = spotXY(i)
          px(g, x - 2, y + 1, '#120e0a', 5, 1) // a dark spot in the moss
          if (sp.state === 'idle' || sp.t < 0) return
          const look = LOOKS[sp.kind] || LOOKS.ostrich
          const u = clamp(sp.t / (sp.dur || sp.phases?.[sp.k]?.[1] || 1), 0, 1)
          if (sp.state === 'grow') {
            const phase = sp.phases[sp.k][0]
            const open = openness(phase, u)
            const isOpen = phase === 'open' || phase === 'fake'
            const ending = phase === 'open' && u > 0.6 && Math.floor(time * 16) % 2
            const color = phase === 'curl' ? look.curl : isOpen || phase === 'frond' || phase === 'stalk' ? (ending && sp.kind !== 'cinnamon' ? '#f0f8d8' : look.open) : look.unfurl
            if (isOpen && sp.kind !== 'cinnamon') glow(g, x, y - 8, 9, look.glow, 0.35 * (1 - (phase === 'open' ? u * 0.5 : 0)))
            if (sp.nudged) glow(g, x, y - 6, 6, [230, 240, 170], sp.nudged * 0.6)
            drawFrond(g, x, y, open, color, 0, look)
            if (sp.kind === 'cinnamon' && (phase === 'stalk' || phase === 'open')) {
              // the spore stalk, rising beside the frond, rust-brown
              const rise = phase === 'stalk' ? u : 1
              const h = Math.round(2 + rise * 8)
              px(g, x + 3, y - h, '#7a4220', 1, h)
              if (phase === 'open') glow(g, x + 3, y - h, 7, look.glow, 0.45 * (1 - u * 0.5))
              px(g, x + 2, y - h - 2, phase === 'open' ? (ending ? '#f0c080' : '#d08040') : '#a05a2a', 3, 3)
            }
          } else if (sp.state === 'wither') drawFrond(g, x, y + Math.round(u * 3), 1 - u * 0.4, '#7a5a30', 3)
          else if (sp.state === 'back') drawFrond(g, x, y, sp.from * (1 - u), look.unfurl, 0, look)
          else if (sp.state === 'fade') drawFrond(g, x, y + Math.round(u * 2), sp.from * (1 - u), look.unfurl, 0, look)
          else if (sp.state === 'hand') {
            // the haunting: a small pale hand, waving, then a frond again
            px(g, x, y - 8, '#d8dcd0', 1, 8)
            const wave = Math.round(Math.sin(sp.t * 9) * 1)
            px(g, x - 2 + wave, y - 12, '#e8ece0', 5, 3)
            for (let f = 0; f < 4; f += 1) px(g, x - 2 + f + wave, y - 14 - (f % 3 === 0 ? 0 : 1), '#e8ece0')
            px(g, x - 3 + wave, y - 11, '#e8ece0')
          }
        })

        // spores, drifting on the breeze
        for (const c of s.clouds) {
          const k = c.t / c.dur
          const { x: cx, y: cy } = cloudAt(c)
          const color = c.kind === 'pale' ? '220,228,240' : c.kind === 'cinnamon' ? '240,190,130' : '230,240,170'
          for (let n = 0; n < 9; n += 1) {
            const a = (n / 9) * TAU + c.t * 2
            const r = 1.5 + Math.min(1, c.t * 3) * 3
            px(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, `rgba(${color},${(0.9 - k * 0.5).toFixed(2)})`)
          }
        }

        // where you touched
        for (const m of s.marks) {
          const p = spotXY(m.i)
          px(g, p.x - 5, p.y + 3, m.color, 3, 1)
          px(g, p.x + 3, p.y + 3, m.color, 3, 1)
        }
        // misses, as withered leaves in one corner; the days of spring in the other
        for (let k = 0; k < MISSES; k += 1) px(g, 4 + k * 5, 4, k < s.misses ? '#7a5a30' : '#3a4a2a', 3, 3)
        for (let k = 0; k < DAYS; k += 1) px(g, W - 6 - (DAYS - 1 - k) * 4, 5, k < s.day - (s.rest ? 0 : 1) ? '#a8dc70' : k === s.day - 1 ? '#5a7a3a' : '#2a3420', 2, 2)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : s.rest
            ? `The hollow fills in. Day ${s.day + 1} of ${DAYS}.`
            : s.chainShown
              ? `a chain of ${s.chainFor}`
              : s.combo >= 3
                ? `${s.combo} in a row`
                : `Day ${s.day} · ${s.opened} of ${s.d.need} open`,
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

  /** The keepsake: a pressed frond, spotted with spores along its underside. */
  drawKeepsake(g, { spores = 0 }, w, h) {
    g.fillStyle = '#4a6a2a'
    const x0 = 8
    const y = Math.floor(h / 2)
    g.fillRect(x0, y, w - 16, 1)
    for (let k = 0; k < 9; k += 1) {
      const x = x0 + 4 + k * 6
      const len = 9 - Math.abs(k - 3)
      g.fillRect(x, y - len, 1, len)
      g.fillRect(x, y + 1, 1, len)
    }
    g.fillStyle = '#8a5a2a'
    for (let k = 0; k < Math.min(60, spores); k += 1) g.fillRect(x0 + 5 + ((k * 7) % 52), y + 2 + ((k * 3) % 6), 1, 1)
  },
}
