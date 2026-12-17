/**
 * Top of the Stone (The Carried Stone). Climb the glacial erratic, anywhere the rock is rough, with
 * a short stamina wheel. Climbing drains it, quickest going up; hanging still drains it slowly.
 * Ledges are where you get your breath back, and moss on the face gives you a mouthful once (then
 * it's scuffed). Space leaps you a little way, at a heavy cost. Patches polished smooth by the ice
 * can't be held: go round them, or leap past. Run out and you let go, slipping back to the last
 * ledge you rested on; three slips and the climb is over. Reach the top, and there's a taller stone.
 *
 * As the stones get taller: crumbling lichen (hold it a moment and it comes away), wet streaks that
 * sap you twice as fast, pebbles rattling down from above, and gusts that lean on you. The stone is
 * slicker after dark. Today's stones are the same for everyone, and every one can be climbed: each
 * stretch between ledges has a clear way up and moss enough to make it.
 *
 * The haunting: at the top there's a handprint in the lichen, exactly the size of yours.
 */
import { banded, clamp, glow, paint, px, seeded, timeOfDay } from './kit.js'

const W = 160
const H = 120
const UP = 16 // climbing speeds, px a second
const SIDE = 18
const DOWN = 22
const WALK = 30
export const DRAIN = { still: 0.04, up: 0.16, move: 0.1 } // stamina a second
const REST = 0.8 // a ledge gives it back this fast
export const MOSS = 0.4
export const LEAP = { dist: 22, time: 0.22, cost: 0.3 }
const LICHEN_HOLD = 1 // seconds of holding before lichen comes away
export const SLIPS = 3
export const TOP = 10
const BODY = 5 // your middle is this far above your feet

const between = (a, b, t) => a + (b - a) * t

/** Where the stone's sides are at height y (it bulges and narrows as it goes up). */
export const edgesOf = (stone) => ({
  left: (y) => 16 + Math.sin(y * 0.03 + stone.a) * 5 + Math.sin(y * 0.11 + stone.b) * 2,
  right: (y) => W - 16 - Math.sin(y * 0.027 + stone.b) * 5 - Math.sin(y * 0.09 + stone.a) * 2,
})

/** How far a point is from a line segment. */
function toSegment(x, y, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return Math.hypot(a.x + dx * t - x, a.y + dy * t - y)
}

/**
 * Stone n (1 the first) of today: taller each time, with ledges, smooth patches, lichen, wet
 * streaks, and moss enough along the way up to make every stretch with breath to spare.
 */
export function stoneFor(day, n) {
  const r = seeded(day, 'topofstone', n)
  const stone = { n, tall: Math.min(600, 240 + 60 * (n - 1)), a: r() * 6, b: r() * 6, pebbles: n >= 3, gusts: n >= 4 }
  const { left, right } = edgesOf(stone)
  const { tall } = stone
  // ledges, from the ground up
  const gapMin = Math.min(80, 50 + 5 * (n - 1))
  const gapMax = Math.min(130, 75 + 10 * (n - 1))
  const ledges = [{ x0: 0, x1: W, y: tall - 6, ground: true }]
  for (let y = tall - 6; ; ) {
    y -= gapMin + r() * (gapMax - gapMin)
    if (y < TOP + 34) break
    const lo = left(y) + 6
    const hi = right(y) - 6
    const w = 26 + r() * 18
    const x0 = lo + r() * (hi - lo - w)
    ledges.push({ x0: Math.round(x0), x1: Math.round(x0 + w), y: Math.round(y) })
  }
  // the way up: ledge to ledge, then over the top
  const way = ledges.map((l) => ({ x: (l.x0 + l.x1) / 2, y: l.y - BODY }))
  way[0].x = 80
  way.push({ x: 66 + r() * 28, y: TOP - 2 })
  const nearWay = (x, y, pad) => way.some((p, i) => i < way.length - 1 && toSegment(x, y, p, way[i + 1]) < pad)
  const nearLedge = (x, y, pad) => ledges.some((l) => Math.abs(y - l.y) < pad + 3 && x > l.x0 - pad && x < l.x1 + pad)
  const inside = (x, y, pad) => x > left(y) + pad && x < right(y) - pad
  // polished smooth patches, never across the way up
  stone.smooth = []
  for (let k = 0, want = Math.round(((2 + n * 0.8) * tall) / 240); k < 400 && stone.smooth.length < want; k += 1) {
    const p = { x: 30 + r() * 100, y: 24 + r() * (tall - 50), rx: 7 + r() * 10, ry: 6 + r() * 8 }
    if (!inside(p.x, p.y, 4) || nearWay(p.x, p.y, Math.max(p.rx, p.ry) + 8) || nearLedge(p.x, p.y, Math.max(p.rx, p.ry))) continue
    stone.smooth.push(p)
  }
  const inSmooth = (x, y, pad = 0) => stone.smooth.some((p) => ((x - p.x) / (p.rx + pad)) ** 2 + ((y - p.y) / (p.ry + pad)) ** 2 < 1)
  // lichen: you can hold it, for a moment
  stone.lichen = []
  for (let k = 0, want = Math.round(((1 + n * 0.6) * tall) / 240); k < 400 && stone.lichen.length < want; k += 1) {
    const p = { x: 30 + r() * 100, y: 24 + r() * (tall - 50), r: 6 + r() * 3 }
    if (!inside(p.x, p.y, 4) || nearWay(p.x, p.y, p.r + 5) || nearLedge(p.x, p.y, p.r) || inSmooth(p.x, p.y, p.r)) continue
    stone.lichen.push(p)
  }
  // wet streaks, where water runs down (from the second stone)
  stone.wet = []
  for (let k = 0, want = n >= 2 ? Math.min(4, Math.round((n - 1) * 0.7 + r())) : 0; k < want; k += 1) {
    const y0 = 20 + r() * (tall - 80)
    stone.wet.push({ x: Math.round(32 + r() * 90), w: Math.round(5 + r() * 6), y0, y1: y0 + 40 + r() * 90 })
  }
  // moss along the way: enough for each stretch, assuming the worst of wet rock and a dark night
  stone.moss = []
  for (let i = 0; i < way.length - 1; i += 1) {
    const a = way[i]
    const b = way[i + 1]
    const need = ((a.y - b.y) * DRAIN.up * 1.55) / UP
    const extra = Math.max(0, Math.ceil((need - 0.9) / MOSS)) + (r() < 0.35 ? 1 : 0)
    for (let k = 1; k <= extra; k += 1) {
      const t = k / (extra + 1)
      stone.moss.push({ x: Math.round(between(a.x, b.x, t) + (r() - 0.5) * 8), y: Math.round(between(a.y, b.y, t)) })
    }
  }
  // and a little more, off the way, to tempt you
  for (let k = 0; k < 40 && stone.moss.length < way.length + 2 + n; k += 1) {
    const p = { x: Math.round(30 + r() * 100), y: Math.round(30 + r() * (tall - 60)) }
    if (inside(p.x, p.y, 6) && !inSmooth(p.x, p.y, 3)) stone.moss.push(p)
  }
  return Object.assign(stone, { ledges, way })
}

/** What's under your hands at a point: 'air', 'smooth', 'lichen', 'wet' or 'rock'. */
export function surface(stone, x, y) {
  const { left, right } = edgesOf(stone)
  if (y < TOP - 4 || y > stone.tall || x < left(y) + 2 || x > right(y) - 2) return 'air'
  if (stone.smooth.some((p) => ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 < 1)) return 'smooth'
  for (const p of stone.lichen) if (Math.hypot(x - p.x, y - p.y) < p.r) return p.gone ? 'smooth' : 'lichen'
  if (stone.wet.some((w) => x >= w.x && x <= w.x + w.w && y >= w.y0 && y <= w.y1)) return 'wet'
  return 'rock'
}
const holdable = (kind) => kind === 'rock' || kind === 'wet' || kind === 'lichen'

function stoneArt(stone) {
  const { left, right } = edgesOf(stone)
  return paint(W, stone.tall, (x, y) => {
    if (y < 4 + Math.abs(x - 80) * 0.06 || x < left(y) || x > right(y)) return banded([[0, '#0a0c12'], [1, '#141824']], y / stone.tall, x, y)
    for (const l of stone.ledges) {
      if (x >= l.x0 && x <= l.x1 && y >= l.y && y < l.y + 4) return y === l.y ? [130, 128, 124] : banded([[0, '#4a4a50'], [1, '#28282e']], (y - l.y) / 4, x, y)
    }
    for (const p of stone.smooth) {
      const d = ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2
      if (d < 1) return d < 0.25 && (x + y) % 5 === 0 ? [150, 152, 158] : banded([[0, '#8a8c92'], [1, '#6c6e74']], d, x, y, { spread: 0.05 })
    }
    for (const w of stone.wet) if (x >= w.x && x <= w.x + w.w && y >= w.y0 && y <= w.y1) return (y * 3 + x) % 11 === 0 ? [90, 110, 130] : banded([[0, '#2a3038'], [1, '#22262e']], (x - w.x) / w.w, x, y)
    if ((x * 5 + y * 11) % 67 === 0) return [40, 40, 44] // cracks
    return banded([[0, '#5a5a5e'], [0.5, '#46464c'], [1, '#34343a']], (x - left(y)) / (right(y) - left(y)), x, y, { spread: 0.12 })
  })
}

export const TOP_OF_THE_STONE = {
  id: 'topofstone',
  title: 'Top of the Stone',
  size: [W, H],
  controls: 'dirs',
  help: 'Arrows climb (or hold a finger where to go) · Space leaps, for a lot of breath (or tap twice) · rest on ledges · moss gives a mouthful · smooth rock can’t be held',
  fieldNote: 'The ice carried some boulders hundreds of miles from the rock they broke from.',
  sounds: ['strike', 'leaf', 'night'],

  create({ sound, finish, day = 'today', now = () => Date.now(), dayLight, rng = Math.random }) {
    let s
    let art
    sound.loop('night', { volume: 0.2 })
    const slick = timeOfDay(now, dayLight) === 'night'

    function startStone(n) {
      s.n = n
      s.stone = stoneFor(day, n)
      for (const m of s.stone.moss) m.eaten = false
      for (const p of s.stone.lichen) Object.assign(p, { held: 0, gone: false })
      art = stoneArt(s.stone)
      s.ledge = s.stone.ledges[0]
      s.x = 80
      s.y = s.ledge.y
      s.mode = 'stand'
      s.stamina = 1
      s.minY = s.y
      s.route = [[s.x, s.y]]
      s.pebbles = []
      s.nextPebble = 4 + rng() * 4
      s.gust = null
      s.nextGust = 6 + rng() * 6
      s.camY = clamp(s.y - 70, 0, s.stone.tall - H)
    }

    function reset() {
      s = { t: 0, n: 1, banked: 0, tops: 0, slips: 0, over: false, message: '', said: '', saidT: 0, lastTap: -9, climbAnim: 0, full: 0, crumbs: [] }
      startStone(1)
    }

    const say = (text, t = 2) => {
      s.said = text
      s.saidT = t
    }
    const heightScore = () => Math.round((s.stone.tall - s.minY) / 2)
    const score = () => s.banked + heightScore()

    function slip(why) {
      s.slips += 1
      sound.play('leaf', { volume: 0.3, rate: 0.6 })
      if (s.slips >= SLIPS) {
        s.over = true
        s.mode = 'fall'
        s.fall = { from: s.y, to: s.stone.tall + 20, t: 0 }
        const n = s.tops
        s.message = `${why} That was the third time. ${n} stone${n === 1 ? '' : 's'} climbed.`
        finish({ score: score(), keepsake: { route: s.route, top: n > 0, tall: s.stone.tall, stones: n }, message: s.message })
        return
      }
      // back to the last ledge you rested on, or (if you'd climbed down past it) the next one below
      if (s.ledge.y < s.y) s.ledge = s.stone.ledges.filter((l) => l.y >= s.y).reduce((a, l) => (l.y < a.y ? l : a), s.stone.ledges[0])
      s.mode = 'fall'
      s.fall = { from: s.y, to: s.ledge.y, t: 0 }
      say(`${why} You slip back to the ledge.`, 2.5)
    }

    function leap(dx, dy) {
      if (s.stamina <= 0.05) return
      if (!dx && !dy) dy = -1
      const len = Math.hypot(dx, dy)
      s.jump = { fromX: s.x, fromY: s.y, toX: s.x + (dx / len) * LEAP.dist * 0.8, toY: s.y + (dy / len) * LEAP.dist, t: 0 }
      s.stamina -= LEAP.cost
      s.mode = 'jump'
      sound.play('strike', { volume: 0.25, rate: 1.1 })
    }

    /** Your feet moved from y0 to y1 at x: did you come onto a ledge? */
    function ledgeCrossed(x, y0, y1) {
      for (const l of s.stone.ledges) {
        if (x < l.x0 + 1 || x > l.x1 - 1) continue
        if ((y0 > l.y && y1 <= l.y) || (y0 < l.y && y1 >= l.y)) return l
      }
      return null
    }

    function stand(l) {
      s.mode = 'stand'
      s.y = l.y
      s.ledge = l
      s.x = clamp(s.x, l.x0 + 2, l.x1 - 2)
    }

    function topped() {
      s.mode = 'top'
      s.tops += 1
      s.minY = TOP
      s.banked += heightScore() + 150
      s.minY = s.stone.tall // nothing more to count on this stone
      s.topT = 2.6
      say('You reached the top.', 2.6)
      sound.chime(523, { volume: 0.06, duration: 1 })
    }

    function climbAt(nx, ny) {
      const kind = surface(s.stone, nx, ny - BODY)
      return holdable(kind)
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) {
          if (s.fall) {
            s.fall.t += dt
            s.y = between(s.fall.from, s.fall.to, clamp(s.fall.t / 0.9, 0, 1) ** 2)
          }
          return
        }
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        s.crumbs = s.crumbs.filter((c) => (c.t += dt) < 1)
        const stone = s.stone

        // which way you're climbing: the arrows, or a finger held where to go
        let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0)
        if (input.touching && input.pointer) {
          const ox = input.pointer.x - s.x
          const oy = input.pointer.y + s.camY - (s.y - BODY)
          if (Math.abs(ox) > 3) dx = Math.sign(ox)
          if (Math.abs(oy) > 3) dy = Math.sign(oy)
        }
        let leapNow = input.taps.has('button')
        const tap = input.pressed && input.pointer && !input.taps.has('button') ? input.pointer : null
        if (tap) {
          if (s.t - s.lastTap < 0.35) leapNow = true
          s.lastTap = s.t
        }

        if (s.mode === 'top') {
          if ((s.topT -= dt) <= 0) startStone(s.n + 1)
        } else if (s.mode === 'fall') {
          s.fall.t += dt
          const k = clamp(s.fall.t / 0.7, 0, 1)
          s.y = between(s.fall.from, s.fall.to, k * k)
          if (k >= 1) {
            s.x = clamp(s.x, s.ledge.x0 + 2, s.ledge.x1 - 2)
            stand(s.ledge)
          }
        } else if (s.mode === 'jump') {
          const j = s.jump
          j.t += dt
          const k = clamp(j.t / LEAP.time, 0, 1)
          const y0 = s.y
          s.x = between(j.fromX, j.toX, k)
          s.y = between(j.fromY, j.toY, k)
          const l = ledgeCrossed(s.x, y0, s.y)
          if (l) stand(l)
          else if (s.y - BODY <= TOP) topped()
          else if (k >= 1) {
            if (!climbAt(s.x, s.y)) slip(surface(stone, s.x, s.y - BODY) === 'smooth' ? 'Smooth rock: nothing to hold.' : 'Nothing there to hold.')
            else if (s.stamina <= 0) slip('Out of breath.')
            else s.mode = 'climb'
          }
        } else if (s.mode === 'stand') {
          s.stamina = Math.min(1, s.stamina + REST * dt)
          if (dx) s.x = clamp(s.x + dx * WALK * dt, s.ledge.x0 + 2, s.ledge.x1 - 2)
          if (leapNow) leap(dx, -1) // from a ledge, always up (and across, if you like)
          else if (dy < 0 && climbAt(s.x, s.y - 3)) {
            s.mode = 'climb'
            s.y -= 1
          } else if (dy > 0 && !s.ledge.ground && climbAt(s.x, s.y + 5)) {
            s.mode = 'climb'
            s.y += 5
          }
        } else if (s.mode === 'climb') {
          if (leapNow) leap(dx, dy)
          else {
            const nx = clamp(s.x + dx * SIDE * dt, 4, W - 4)
            const ny = s.y + (dy < 0 ? -UP : DOWN) * Math.abs(dy) * dt
            const y0 = s.y
            if (dx && climbAt(nx, s.y)) s.x = nx
            if (dy && climbAt(s.x, ny)) s.y = ny
            const moved = s.y !== y0
            if (dx || dy) s.climbAnim += dt * 8
            // the gust leans on you
            if (s.gust && s.gust.blowing) {
              const gx = s.x + s.gust.dir * 6 * dt
              if (climbAt(gx, s.y)) s.x = gx
            }
            const kind = surface(stone, s.x, s.y - BODY)
            let drain = dy < 0 && moved ? DRAIN.up : dx || dy ? DRAIN.move : DRAIN.still
            if (kind === 'wet') drain *= 2
            if (slick) drain *= 1.2
            if (s.gust?.blowing) drain += 0.06
            s.stamina -= drain * dt
            const l = ledgeCrossed(s.x, y0, s.y)
            if (l) stand(l)
            else if (s.y - BODY <= TOP) topped()
            else if (kind === 'lichen') {
              const p = stone.lichen.find((q) => !q.gone && Math.hypot(s.x - q.x, s.y - BODY - q.y) < q.r)
              if (p && (p.held += dt) >= LICHEN_HOLD) {
                p.gone = true
                for (let k = 0; k < 8; k += 1) s.crumbs.push({ x: p.x + (rng() - 0.5) * p.r * 2, y: p.y + (rng() - 0.5) * p.r, t: 0 })
                sound.play('leaf', { volume: 0.25, rate: 1.6 })
                slip('The lichen came away.')
              }
            }
            if (s.mode === 'climb' && s.stamina <= 0) slip('Out of breath.')
          }
        }

        // moss: a mouthful, once
        if (s.mode === 'climb' || s.mode === 'jump') {
          for (const m of stone.moss) {
            if (m.eaten || Math.hypot(m.x - s.x, m.y - (s.y - BODY)) > 6) continue
            m.eaten = true
            s.stamina = Math.min(1, s.stamina + MOSS)
            sound.play('leaf', { volume: 0.2, rate: 1.2 })
          }
        }

        // pebbles, rattling down from above
        if (stone.pebbles && s.mode !== 'top') {
          if ((s.nextPebble -= dt) <= 0) {
            s.pebbles.push({ x: clamp(s.x + (rng() - 0.5) * 50, 26, W - 26), y: s.camY - 30, warn: 0.7 })
            s.nextPebble = Math.max(2.5, 7 - s.n * 0.4) * (0.6 + rng() * 0.8)
            sound.play('strike', { volume: 0.1, rate: 2 })
          }
          for (const p of s.pebbles) {
            if (p.warn > 0) {
              p.warn -= dt
              continue
            }
            p.y += 110 * dt
            if (!p.hit && (s.mode === 'climb' || s.mode === 'stand') && Math.abs(p.x - s.x) < 4 && Math.abs(p.y - (s.y - BODY)) < 6) {
              p.hit = true
              s.stamina -= 0.3
              sound.play('strike', { volume: 0.3, rate: 0.9 })
              if (s.mode === 'climb' && s.stamina <= 0) slip('A pebble knocked the breath out of you.')
            }
          }
          s.pebbles = s.pebbles.filter((p) => !p.hit && p.y < s.camY + H + 20)
        }
        // gusts, leaning on you from one side
        if (stone.gusts && s.mode !== 'top') {
          if (!s.gust && (s.nextGust -= dt) <= 0) s.gust = { dir: rng() < 0.5 ? -1 : 1, t: 2.6, blowing: false }
          if (s.gust) {
            s.gust.t -= dt
            s.gust.blowing = s.gust.t < 2 // a moment's warning first
            if (s.gust.t <= 0) {
              s.gust = null
              s.nextGust = Math.max(5, 12 - s.n) * (0.7 + rng() * 0.6)
            }
          }
        }

        // how high you've been, and your way up
        if (s.mode !== 'top' && s.y < s.minY) s.minY = s.y
        const last = s.route[s.route.length - 1]
        if (Math.hypot(last[0] - s.x, last[1] - s.y) > 10 && s.mode !== 'fall') s.route.push([Math.round(s.x), Math.round(s.y)])
        s.full = s.stamina >= 1 && s.mode === 'stand' ? s.full + dt : 0
        s.camY += (clamp(s.y - 70, 0, s.stone.tall - H) - s.camY) * Math.min(1, dt * 4)
      },

      draw(g, time) {
        const stone = s.stone
        const cy = Math.round(s.camY)
        g.drawImage(art, 0, -cy)
        // the top: lichen, and a handprint in it, the size of yours
        if (cy < 40) {
          px(g, 60, 6 - cy, '#6a7a4a', 40, 4)
          px(g, 77, 7 - cy, '#3a4430', 5, 3)
          for (let f = 0; f < 4; f += 1) px(g, 76 + f * 2, 5 - cy, '#3a4430', 1, 2)
          px(g, 82, 8 - cy, '#3a4430', 1, 1)
        }
        // lichen, trembling as it lets go
        for (const p of stone.lichen) {
          if (p.gone || p.y + p.r < cy || p.y - p.r > cy + H) continue
          const shake = p.held > 0.45 ? Math.round(Math.sin(time * 40)) : 0
          for (let a = 0; a < 18; a += 1) {
            const rr = p.r * (0.3 + ((a * 7) % 10) / 14)
            px(g, p.x + Math.cos(a * 2.4) * rr + shake, p.y - cy + Math.sin(a * 2.4) * rr * 0.8, a % 3 ? '#a8b070' : '#c8cc8a', 2, 1)
          }
        }
        for (const c of s.crumbs) px(g, c.x, c.y - cy + c.t * 40, `rgba(168,176,112,${(1 - c.t).toFixed(2)})`, 2, 1)
        // moss tufts
        for (const m of stone.moss) {
          if (m.y < cy - 6 || m.y > cy + H + 6) continue
          const y = m.y - cy
          if (m.eaten) px(g, m.x - 2, y, '#4a3e2a', 4, 1)
          else {
            px(g, m.x - 3, y - 1, '#4a8a34', 6, 3)
            px(g, m.x - 2, y - 2, '#6aba44', 4, 1)
            px(g, m.x - 1, y - 3, '#8ad45a', 2, 1)
          }
        }
        // pebbles, and the dust that warns of them
        for (const p of s.pebbles) {
          if (p.warn > 0) {
            if (Math.floor(time * 12) % 2) for (let k = 0; k < 3; k += 1) px(g, p.x - 2 + k * 2, 2 + k, 'rgba(180,170,150,0.7)')
          } else px(g, p.x - 1, p.y - cy - 1, '#9a948a', 2, 2)
        }
        // a gust: streaks across the face
        if (s.gust) {
          const a = s.gust.blowing ? 0.35 : 0.15
          for (let k = 0; k < 7; k += 1) {
            const y = (k * 17 + Math.floor(time * 7)) % H
            const x = (((time * 140 * s.gust.dir + k * 53) % (W + 40)) + W + 40) % (W + 40) - 20
            px(g, x, y, `rgba(210,220,230,${a})`, 12, 1)
          }
        }
        // you
        const x = Math.round(s.x)
        const y = Math.round(s.y - cy)
        if (!(s.over && s.fall && s.fall.t > 0.8)) {
          if (s.mode === 'stand' || s.mode === 'top') {
            px(g, x - 1, y - 9, '#d8d0c4', 3, 7)
            px(g, x - 1, y - 10, '#ece6da', 2, 1)
            px(g, x - 1, y - 2, '#6a6258', 1, 2)
            px(g, x + 1, y - 2, '#6a6258', 1, 2)
          } else {
            // clinging to the rock, reaching
            const reach = Math.floor(s.climbAnim) % 2
            px(g, x - 1, y - 8, '#d8d0c4', 3, 6)
            px(g, x - 1, y - 9, '#ece6da', 2, 1)
            px(g, x - 2, y - 11 + reach, '#d8d0c4', 1, 3) // arms up
            px(g, x + 2, y - 10 - reach, '#d8d0c4', 1, 3)
            px(g, x - 2, y - 2 - reach, '#6a6258', 1, 2) // legs
            px(g, x + 2, y - 2 + reach - 1, '#6a6258', 1, 2)
          }
        }
        // your stamina: a small wheel beside you, gone when you're rested
        if (s.full < 0.8 && !s.over) {
          const cx = x + 8
          const cyw = y - 10
          const low = s.stamina < 0.3
          for (let k = 0; k < 20; k += 1) {
            const a = -Math.PI / 2 + (k / 20) * Math.PI * 2
            const on = k / 20 < s.stamina
            px(g, cx + Math.cos(a) * 4, cyw + Math.sin(a) * 4, on ? (low ? (Math.floor(time * 8) % 2 ? '#e05030' : '#f08050') : '#8ad45a') : '#2a2e28')
          }
        }
        // slips, in the corner; how high, down the side
        for (let k = 0; k < SLIPS; k += 1) px(g, 4 + k * 5, 4, k < s.slips ? '#6a6258' : '#d8d0c4', 3, 3)
        px(g, W - 5, 4, '#2a2a30', 2, 40)
        px(g, W - 6, 4 + Math.round(40 * clamp(s.y / stone.tall, 0, 1)), '#e8d8b0', 4, 1)
        if (s.mode === 'top') glow(g, 80, 10 - cy, 30, [220, 230, 255], 0.3)
      },

      status: () => {
        const kind = s.mode === 'climb' ? surface(s.stone, s.x, s.y - BODY) : ''
        return {
          score: score(),
          over: s.over,
          message: s.over
            ? s.message
            : s.saidT
              ? s.said
              : kind === 'lichen'
                ? 'Lichen: keep moving!'
                : kind === 'wet'
                  ? 'Wet rock: it saps you.'
                  : s.gust && !s.gust.blowing
                    ? 'The wind is getting up.'
                    : slick && s.mode === 'climb'
                      ? 'The stone is slick after dark.'
                      : `Stone ${s.n}${s.slips ? ` · ${s.slips} slip${s.slips === 1 ? '' : 's'}` : ''}`,
        }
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

  /** The keepsake: your route up the stone. */
  drawKeepsake(g, { route = [], top = false, tall = 420 }, w, h) {
    g.fillStyle = '#46464c'
    g.fillRect(w / 2 - 14, 2, 28, h - 4)
    g.fillStyle = top ? '#e8d8b0' : '#c8b898'
    let last = null
    for (const [x, y] of route) {
      const px2 = w / 2 - 14 + (x / W) * 28
      const py = 2 + (y / tall) * (h - 4)
      g.fillRect(px2, py, 2, 2)
      if (last) for (let k = 1; k < 5; k += 1) g.fillRect(last[0] + ((px2 - last[0]) * k) / 5, last[1] + ((py - last[1]) * k) / 5, 1, 1)
      last = [px2, py]
    }
  },
}
