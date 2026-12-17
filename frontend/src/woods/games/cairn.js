/**
 * Cairn (the boulder shores, and the top of Moonrise Knoll). A stone swings on a cord. Tap to drop
 * it. Every stone is a different shape (today's stones are the same for everyone), and the wind gets
 * up the higher you go.
 *
 * Balance: each stone rests on the one below across the span where their flat faces meet. If the
 * weight of everything above a stone sits beyond that span, it goes over from there: the stones
 * tip about that edge together, come apart, and tumble down to the shore, and the round is over.
 * A stack that stands but has its weight near an edge rocks toward that edge before it settles, more
 * the nearer it is. A stone that misses the stack, or tips off the top on its own, rolls away: three
 * of those and you're done.
 *
 * Together: your tallest cairn of the day is left standing where you built it, for anyone walking
 * by. (The haunting, glimpsed when you pass it later, is in the woods.)
 */
import { canvas, clamp, glow, px, seeded } from './kit.js'

const W = 120
const H = 160
const BASE = { x: 60, w: 44, h: 12 }
const CORD = 26
const SLIPS = 3
const G = 220 // gravity, for tumbling stones (pixels/s²)

/** Today's stones: width, height and a seed for each one's shape. */
export function stoneFor(day, i) {
  const r = seeded(day, 'cairn', i)
  return { w: Math.round(12 + r() * 16 - Math.min(6, i * 0.15)), h: Math.round(5 + r() * 5), seed: Math.floor(r() * 1e6) }
}

/** A stone drawn small: round-shouldered, flat-ish top and bottom, lit from the upper left. */
export function stoneSprite(stone) {
  const { w, h, seed } = stone
  const r = seeded('stone', seed)
  const bumps = Array.from({ length: h }, () => r())
  const tone = 0.75 + r() * 0.35
  const tint = r() < 0.4 ? [1.08, 1.0, 0.9] : [0.97, 1.0, 1.06] // warm granite, or cool slate
  return canvas(w, h, (g) => {
    for (let y = 0; y < h; y += 1) {
      const v = (y + 0.5) / h
      const round = Math.pow(Math.max(0, 1 - Math.abs(v * 2 - 1) ** 3), 0.5)
      const half = (w / 2) * (0.55 + 0.45 * round) - bumps[y] * 1.2
      for (let x = 0; x < w; x += 1) {
        const dx = x + 0.5 - w / 2
        if (Math.abs(dx) > half) continue
        const light = 1 - (v * 0.5 + (dx / w + 0.5) * 0.5)
        const k = clamp(light + ((x * 7 + y * 13) % 5) * 0.04, 0, 1)
        const c = Math.round((60 + k * 90) * tone)
        g.fillStyle = `rgb(${Math.round(c * tint[0])},${Math.round(c * tint[1])},${Math.round(c * tint[2])})`
        g.fillRect(x, y, 1, 1)
      }
    }
  })
}

const supportOf = (s) => s.w * 0.32 // half the flat span a stone rests on, or holds up

/**
 * Will the stack stand? stack: [{x, w, h}] from the bottom (the base) up. Returns the index of the
 * lowest stone that goes over (everything from it up falls), and which way, or null if it stands.
 */
export function topples(stack) {
  for (let k = 1; k < stack.length; k += 1) {
    let mass = 0
    let moment = 0
    for (let j = k; j < stack.length; j += 1) {
      const m = stack[j].w * stack[j].h
      mass += m
      moment += m * stack[j].x
    }
    const com = moment / mass
    const lo = Math.max(stack[k].x - supportOf(stack[k]), stack[k - 1].x - supportOf(stack[k - 1]))
    const hi = Math.min(stack[k].x + supportOf(stack[k]), stack[k - 1].x + supportOf(stack[k - 1]))
    if (com < lo - 0.5) return { from: k, side: -1 }
    if (com > hi + 0.5) return { from: k, side: 1 }
  }
  return null
}

/**
 * Where a standing stack is nearest to going over: the joint (stack index `from`) whose weight
 * above sits closest to the edge of what holds it up. ratio: how far in from that edge, as a share
 * of half the span (1 dead centre, 0 on the edge); side: which edge; px, py: that edge (world).
 */
export function precarious(stack) {
  let best = null
  for (let k = 1; k < stack.length; k += 1) {
    let mass = 0
    let moment = 0
    for (let j = k; j < stack.length; j += 1) {
      const m = stack[j].w * stack[j].h
      mass += m
      moment += m * stack[j].x
    }
    const com = moment / mass
    const lo = Math.max(stack[k].x - supportOf(stack[k]), stack[k - 1].x - supportOf(stack[k - 1]))
    const hi = Math.min(stack[k].x + supportOf(stack[k]), stack[k - 1].x + supportOf(stack[k - 1]))
    const side = hi - com < com - lo ? 1 : -1
    const ratio = clamp(Math.min(hi - com, com - lo) / Math.max(0.5, (hi - lo) / 2), 0, 1)
    if (!best || ratio < best.ratio) best = { from: k, side, ratio, px: side > 0 ? hi : lo, py: stack[k].y }
  }
  return best
}

export const CAIRN = {
  id: 'cairn',
  title: 'Cairn',
  size: [W, H],
  help: 'Space or tap to drop the stone · stack them as high as they’ll stand',
  fieldNote: 'On real trails, cairns mark the way, so leave them be, and don’t build new ones.',
  sounds: ['strike', 'lapping'],

  create({ sound, finish, day = 'today', place = 'cairn', traces = null }) {
    const sprites = new Map()
    const sprite = (stone) => {
      if (!sprites.has(stone.seed)) sprites.set(stone.seed, stone.seed === 7 ? baseSprite : stoneSprite(stone))
      return sprites.get(stone.seed)
    }
    const baseSprite = stoneSprite({ w: BASE.w, h: BASE.h, seed: 7 })
    let s
    sound.loop('lapping', { volume: 0.25 })

    function reset() {
      s = {
        t: 0,
        stack: [{ x: BASE.x, w: BASE.w, h: BASE.h, y: 0, seed: 7 }],
        next: 0,
        hanging: null,
        falling: null,
        tip: null, // stones going over an edge together: {stones, side, px, py, a, w, r, phi0, slip, message}
        rock: null, // stones rocking on an edge, then settling: {from, side, px, py, amp, t}
        loose: [], // stones tumbling free, or lying where they came to rest
        dust: [],
        ending: null, // {message, t}: the fall plays out, then the round ends
        slips: SLIPS,
        perfect: 0,
        score: 0,
        cam: 0,
        over: false,
        started: false,
        message: '',
      }
      hang()
    }

    const topY = () => {
      const top = s.stack[s.stack.length - 1]
      return top.y + top.h
    }
    const height = () => s.stack.length - 1
    const wind = () => Math.sin(s.t * 0.35) * Math.min(10, height() * 0.5)
    const scoreNow = () => height() * 10 + s.perfect * 5

    function hang() {
      const stone = stoneFor(day, s.next)
      s.next += 1
      s.hanging = { ...stone, phase: 0 }
    }

    function hangingX() {
      const h = s.hanging
      const amp = 0.45 + Math.min(0.45, height() * 0.02)
      const speed = 2 + Math.min(1.6, height() * 0.05)
      return W / 2 + Math.sin(h.phase * speed) * amp * CORD * 1.6 + wind() * 0.5
    }

    function drop() {
      const h = s.hanging
      s.falling = { ...h, x: hangingX(), y: topY() + 44, vy: 0 }
      s.hanging = null
    }

    function puff(x, y, n = 4, spread = 1) {
      for (let i = 0; i < n; i += 1) s.dust.push({ x, y, vx: (i - (n - 1) / 2) * 9 * spread, vy: 6 + i * 2, t: 0 })
    }

    /** Let a stone go: it falls, spins, bounces and comes to rest on the shore. */
    function loosen(st, cx, cy, vx, vy, a = 0, spin = 0) {
      s.loose.push({ seed: st.seed, w: st.w, h: st.h, x: cx, cy, vx, vy, a, spin })
    }

    /** Some stones go over the edge they're resting on: from stack index `from` up, toward `side`. */
    function tipOver(from, side, slip, message = '') {
      const below = s.stack[from - 1]
      const stones = s.stack.splice(from)
      const first = stones[0]
      const px = side > 0 ? Math.min(first.x + supportOf(first), below.x + supportOf(below)) : Math.max(first.x - supportOf(first), below.x - supportOf(below))
      const py = first.y
      let mass = 0
      let mx = 0
      let my = 0
      for (const st of stones) {
        const m = st.w * st.h
        mass += m
        mx += m * st.x
        my += m * (st.y + st.h / 2)
      }
      const dx = Math.max(0.3, (mx / mass - px) * side) // how far its weight is past the edge
      const dy = my / mass - py
      s.tip = { stones, side, px, py, a: 0, w: slip ? 0.8 : 0.35, r: Math.hypot(dx, dy), phi0: Math.atan2(dx, dy), slip, message }
      s.rock = null
    }

    /** The tipping stones, wherever they've got to: [{st, cx, cy, a}] (a: clockwise, as drawn). */
    function tipped() {
      const { stones, side, px, py, a } = s.tip
      const t = side * a
      const cos = Math.cos(t)
      const sin = Math.sin(t)
      return stones.map((st) => {
        const ox = st.x - px
        const oy = st.y + st.h / 2 - py
        return { st, ox: ox * cos + oy * sin, oy: -ox * sin + oy * cos, a: t }
      })
    }

    /** Over the point of no return: the stones come apart and fall on their own. */
    function release() {
      const { side, px, py, w, slip, message } = s.tip
      const spin = side * w
      for (const { st, ox, oy, a } of tipped()) loosen(st, px + ox, py + oy, spin * oy + side * 4, -spin * ox, a, spin * 0.8)
      s.tip = null
      sound.play('strike', { volume: 0.35, rate: 0.55 })
      if (!slip) return windDown(message)
      s.score = scoreNow()
      if (s.slips <= 0) return windDown('Three stones rolled away.')
      hang()
    }

    function windDown(message) {
      s.ending = { message, t: 2.2 }
    }

    function land() {
      const f = s.falling
      s.falling = null
      const top = s.stack[s.stack.length - 1]
      const overlap = Math.min(f.x + f.w * 0.4, top.x + top.w * 0.4) - Math.max(f.x - f.w * 0.4, top.x - top.w * 0.4)
      if (overlap <= 0) {
        // it misses the stack and goes on down past it
        s.slips -= 1
        loosen(f, f.x, topY() + f.h / 2, f.x < top.x ? -14 : 14, f.vy * 0.6, 0, f.x < top.x ? -2 : 2)
        sound.play('strike', { volume: 0.3, rate: 0.6 })
        if (s.slips <= 0) return windDown('Three stones rolled away.')
        return hang()
      }
      const stone = { x: f.x, w: f.w, h: f.h, y: topY(), seed: f.seed }
      s.stack.push(stone)
      sound.play('strike', { volume: 0.45, rate: 0.7 + Math.random() * 0.4 })
      puff(stone.x, stone.y, 3, 0.6)
      const fall = topples(s.stack)
      if (fall) {
        if (fall.from === s.stack.length - 1) {
          // only the new stone: it tips off the edge and away, like a stone that missed
          s.slips -= 1
          return tipOver(fall.from, fall.side, true)
        }
        const went = height()
        return tipOver(fall.from, fall.side, false, `It went over at ${went}.`)
      }
      if (Math.abs(stone.x - top.x) < 1.5) s.perfect += 1
      s.score = scoreNow()
      // stood, but if the weight sits near an edge, it rocks toward it before it settles
      const edge = precarious(s.stack)
      if (edge && edge.ratio < 0.45) s.rock = { ...edge, amp: 0.04 + 0.22 * (1 - edge.ratio / 0.45), t: 0 }
      hang()
    }

    reset()

    function end(message) {
      s.over = true
      s.message = height() > 0 ? `${message} ${height()} stones stood.` : message
      const stones = s.stack.slice(1, 41).map((st) => [st.w, st.h, Math.round((st.x - BASE.x) * 10) / 10, st.seed])
      if (stones.length >= 3) traces?.leave('cairn', place, { stones })
      finish({ score: s.score, keepsake: { stones }, message: s.message })
    }

    function moveLoose(dt) {
      for (let i = s.loose.length - 1; i >= 0; i -= 1) {
        const b = s.loose[i]
        b.vy -= G * dt
        b.x += b.vx * dt
        b.cy += b.vy * dt
        b.a += b.spin * dt
        // what it lands on: the base's top, or the shore
        const onBase = Math.abs(b.x - BASE.x) < BASE.w / 2 - 2
        const floor = onBase ? BASE.h : 0
        const half = Math.abs(Math.cos(b.a)) * (b.h / 2) + Math.abs(Math.sin(b.a)) * (b.w / 2)
        if (b.cy - half < floor) {
          b.cy = floor + half
          if (b.vy < -30) {
            puff(b.x, floor, 3, 0.8)
            sound.play('strike', { volume: Math.min(0.4, -b.vy / 300), rate: 0.8 + Math.random() * 0.4 })
            b.vy = -b.vy * 0.28
            b.vx *= 0.6
            b.spin *= 0.45
          } else {
            b.vy = 0
            b.vx *= Math.max(0, 1 - dt * 5) // it scrapes to a stop
            b.spin *= Math.max(0, 1 - dt * 8)
            b.a += (Math.round(b.a / Math.PI) * Math.PI - b.a) * Math.min(1, dt * 5) // and lies flat
            if (onBase) b.vx += Math.sign(b.x - BASE.x || 1) * 60 * dt // off the base's edge
          }
        }
        if (b.x < -30 || b.x > W + 30) s.loose.splice(i, 1)
      }
      if (s.loose.length > 24) s.loose.splice(0, s.loose.length - 24)
      s.dust = s.dust.filter((d) => {
        d.t += dt
        d.x += d.vx * dt
        d.y += d.vy * dt
        return d.t < 0.5
      })
    }

    return {
      update(dt, input) {
        if (!s.started) {
          if (input.pressed) s.started = true
          if (s.hanging) s.hanging.phase += dt * 0.5
          return
        }
        s.t += dt
        // the view rises with the cairn (and comes down to see it fall)
        const want = Math.max(0, topY() - 70)
        s.cam += (want - s.cam) * Math.min(1, dt * 3)
        moveLoose(dt)
        if (s.over) return
        if (s.rock) {
          s.rock.t += dt
          if (s.rock.t > 1.8) s.rock = null
        }
        if (s.tip) {
          // tipping over the edge: the further its weight has swung past, the faster it goes
          const tip = s.tip
          tip.w += (G / Math.max(6, tip.r)) * Math.sin(tip.phi0 + tip.a) * 0.8 * dt
          tip.a += tip.w * dt
          if (tip.a > 0.55) release()
          return
        }
        if (s.ending) {
          s.ending.t -= dt
          if (s.ending.t <= 0) end(s.ending.message)
          return
        }
        if (s.hanging) {
          s.hanging.phase += dt
          if (input.pressed) drop()
        } else if (s.falling) {
          const f = s.falling
          f.vy -= 260 * dt
          f.y += f.vy * dt
          f.x += wind() * dt * 0.6
          if (f.y <= topY()) land()
        }
      },

      draw(g, time) {
        // a night sky over the lake, darker the higher you build
        const k = clamp(s.cam / 300, 0, 1)
        g.fillStyle = `rgb(${Math.round(20 - 10 * k)},${Math.round(26 - 12 * k)},${Math.round(46 - 18 * k)})`
        g.fillRect(0, 0, W, H)
        for (let i = 0; i < 40; i += 1) {
          const x = (i * 53) % W
          const y = ((i * 97 + Math.floor(s.cam * 0.3)) % H + H) % H
          if ((i + Math.floor(time)) % 7) px(g, x, y, 'rgba(210,215,235,0.6)')
        }
        const screenY = (y) => H - 8 - (y - s.cam)
        // the lake and the shore
        const ground = screenY(0)
        if (ground < H) {
          px(g, 0, ground, '#1a2430', W, H - ground)
          for (let x = 0; x < W; x += 3) px(g, x, ground + 2 + ((x * 7 + Math.floor(time * 3)) % 4), 'rgba(140,170,210,0.25)', 2, 1)
          px(g, 0, ground, '#5a5048', W, 2)
        }
        /** A stone by its centre (world), turned clockwise by a. */
        const drawAt = (st, cx, cy, a = 0) => {
          const img = sprite(st)
          if (!a) return g.drawImage(img, Math.round(cx - st.w / 2), Math.round(screenY(cy) - st.h / 2))
          g.save()
          g.translate(cx, screenY(cy))
          g.rotate(a)
          g.drawImage(img, -st.w / 2, -st.h / 2)
          g.restore()
        }
        // the cairn: rocking on an edge, if it's settling
        const r = s.rock
        const rocked = r ? r.side * r.amp * Math.exp(-2.4 * r.t) * Math.abs(Math.sin(8 * r.t)) : 0
        s.stack.forEach((st, i) => {
          if (!r || i < r.from || !rocked) return drawAt(st, st.x, st.y + st.h / 2)
          const ox = st.x - r.px
          const oy = st.y + st.h / 2 - r.py
          drawAt(st, r.px + ox * Math.cos(rocked) + oy * Math.sin(rocked), r.py - ox * Math.sin(rocked) + oy * Math.cos(rocked), rocked)
        })
        if (s.tip) for (const { st, ox, oy, a } of tipped()) drawAt(st, s.tip.px + ox, s.tip.py + oy, a)
        for (const b of s.loose) drawAt(b, b.x, b.cy, b.a)
        for (const d of s.dust) px(g, d.x, screenY(d.y), `rgba(190,175,150,${(0.7 * (1 - d.t / 0.5)).toFixed(2)})`)
        if (s.falling) drawAt(s.falling, s.falling.x, s.falling.y + s.falling.h / 2)
        if (s.hanging) {
          const x = hangingX()
          const y = topY() + 44
          const pivot = { x: W / 2 + wind() * 0.5, y: screenY(y + CORD + 4) }
          // the cord
          const steps = 16
          for (let i = 0; i <= steps; i += 1) px(g, pivot.x + ((x - pivot.x) * i) / steps, pivot.y + ((screenY(y) - s.hanging.h - pivot.y) * i) / steps, '#8a7a5a')
          drawAt(s.hanging, x, y + s.hanging.h / 2)
        }
        // the wind, once it's up
        if (Math.abs(wind()) > 2) {
          for (let i = 0; i < 6; i += 1) {
            const x = (((time * 40 * Math.sign(wind()) + i * 37) % W) + W) % W
            px(g, x, 20 + i * 17, 'rgba(200,210,230,0.3)', 4, 1)
          }
        }
        for (let i = 0; i < SLIPS; i += 1) px(g, 4 + i * 5, 4, i < s.slips ? '#a8a49c' : '#2a2f44', 3, 2)
        if (s.over && height() > 0) glow(g, s.stack[s.stack.length - 1].x, screenY(topY()) - 3, 6, [255, 230, 170], 0.4)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : !s.started
            ? 'Space or tap to drop the stone.'
            : s.tip
              ? s.tip.slip
                ? 'Too far over the edge: it tips off.'
                : 'Too much weight past the edge: it’s going over…'
              : s.ending
                ? s.ending.message
                : s.rock && s.rock.amp > 0.09 && s.rock.t < 1.2
                  ? 'It rocks on the edge… and settles.'
                  : `${height()} stones${Math.abs(wind()) > 2 ? ' · the wind is up' : ''}`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('lapping')
      },
    }
  },

  /** The keepsake: a sketch of your tallest cairn. */
  drawKeepsake(g, { stones = [] }, w, h) {
    const all = [[BASE.w, BASE.h, 0, 7], ...stones]
    const tall = all.reduce((a, st) => a + st[1], 0)
    const k = Math.min(1, (h - 4) / tall, (w - 4) / BASE.w)
    let y = h - 2
    for (const [sw, sh, sx] of all) {
      const ww = Math.max(2, Math.round(sw * k * 0.9))
      const hh = Math.max(1, Math.round(sh * k))
      g.fillStyle = '#3a2414'
      g.fillRect(Math.round(w / 2 + sx * k - ww / 2), y - hh, ww, hh)
      g.fillStyle = '#c7aa74'
      if (hh > 2) g.fillRect(Math.round(w / 2 + sx * k - ww / 2) + 1, y - hh + 1, Math.max(1, ww - 2), 1)
      y -= hh
    }
  },
}
