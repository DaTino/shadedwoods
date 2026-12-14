/**
 * Cairn (the boulder shores, and the top of Moonrise Knoll). A stone swings on a cord. Tap to drop
 * it. It lands, wobbles and settles, or brings the stack down. Every stone is a different shape
 * (today's stones are the same for everyone), and the wind gets up the higher you go. A stone
 * that misses the stack rolls away: three of those and you're done.
 *
 * Balance: each stone rests on the one below across the span where their flat faces meet. If the
 * weight of everything above a stone sits beyond that span, the stack goes over from there.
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
      if (!sprites.has(stone.seed)) sprites.set(stone.seed, stoneSprite(stone))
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
        tumbling: [],
        rolling: [],
        wobble: 0,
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

    function land() {
      const f = s.falling
      s.falling = null
      const top = s.stack[s.stack.length - 1]
      const overlap = Math.min(f.x + f.w * 0.4, top.x + top.w * 0.4) - Math.max(f.x - f.w * 0.4, top.x - top.w * 0.4)
      if (overlap <= 0) {
        // it rolls off the stack and away
        s.slips -= 1
        s.rolling.push({ ...f, y: topY(), vx: f.x < top.x ? -30 : 30, vy: 10, a: 0 })
        sound.play('strike', { volume: 0.3, rate: 0.6 })
        if (s.slips <= 0) return end('Three stones rolled away.')
        return hang()
      }
      const stone = { x: f.x, w: f.w, h: f.h, y: topY(), seed: f.seed }
      s.stack.push(stone)
      const off = Math.abs(stone.x - top.x)
      if (off < 1.5) s.perfect += 1
      s.score = height() * 10 + s.perfect * 5
      s.wobble = clamp(off / supportOf(top), 0, 1.5)
      sound.play('strike', { volume: 0.45, rate: 0.7 + Math.random() * 0.4 })
      const fall = topples(s.stack)
      if (fall) {
        const going = s.stack.splice(fall.from)
        s.score = height() * 10 + s.perfect * 5
        going.forEach((g, i) => s.tumbling.push({ ...g, vx: fall.side * (14 + i * 6), vy: 6, a: 0, spin: fall.side * (1.5 + i * 0.4) }))
        sound.play('strike', { volume: 0.5, rate: 0.5 })
        return end(`It went over at ${height() + going.length}.`)
      }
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

    return {
      update(dt, input) {
        if (!s.started) {
          if (input.pressed) s.started = true
          if (s.hanging) s.hanging.phase += dt * 0.5
          return
        }
        s.t += dt
        s.wobble = Math.max(0, s.wobble - dt * 1.2)
        // the view rises with the cairn
        const want = Math.max(0, topY() - 70)
        s.cam += (want - s.cam) * Math.min(1, dt * 3)
        for (const list of [s.tumbling, s.rolling]) {
          for (let i = list.length - 1; i >= 0; i -= 1) {
            const t = list[i]
            t.x += t.vx * dt
            t.y += t.vy * dt
            t.vy -= 120 * dt
            t.a += (t.spin || t.vx / 8) * dt
            if (t.y < s.cam - 40) list.splice(i, 1)
          }
        }
        if (s.over) return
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
        const drawStone = (st, img, a = 0, wob = 0) => {
          const x = Math.round(st.x - st.w / 2)
          const y = Math.round(screenY(st.y) - st.h)
          if (!a && !wob) return g.drawImage(img, x, y)
          g.save()
          g.translate(st.x, screenY(st.y) - st.h / 2)
          g.rotate(a + wob)
          g.drawImage(img, -st.w / 2, -st.h / 2)
          g.restore()
        }
        drawStone(s.stack[0], baseSprite)
        const wob = Math.sin(time * 18) * s.wobble * 0.05
        s.stack.slice(1).forEach((st, i) => drawStone(st, sprite(st), 0, wob * ((i + 1) / s.stack.length)))
        for (const t of [...s.tumbling, ...s.rolling]) drawStone(t, t.seed === 7 ? baseSprite : sprite(t), t.a)
        if (s.falling) drawStone(s.falling, sprite(s.falling))
        if (s.hanging) {
          const x = hangingX()
          const y = topY() + 44
          const pivot = { x: W / 2 + wind() * 0.5, y: screenY(y + CORD + 4) }
          // the cord
          const steps = 16
          for (let i = 0; i <= steps; i += 1) px(g, pivot.x + ((x - pivot.x) * i) / steps, pivot.y + ((screenY(y) - s.hanging.h - pivot.y) * i) / steps, '#8a7a5a')
          drawStone({ ...s.hanging, x, y }, sprite(s.hanging))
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
        message: s.over ? s.message : !s.started ? 'Space or tap to drop the stone.' : `${height()} stones${Math.abs(wind()) > 2 ? ' · the wind is up' : ''}`,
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
