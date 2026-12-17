/**
 * Procedural pixel art for the twilight woods: every sprite is drawn pixel by pixel into an
 * atlas, in the twilight palette, moonlit from the upper right.
 *
 * Alpha carries meaning: 0 = transparent, 255 = normal (lit by the world), GLOW_ALPHA = self-lit
 * (fire, lanterns, glowing caps, runes, spirits): those pixels shine through the dark.
 */
import { makeRng } from './map/rng.js'
import { PALETTE as P, rgb } from './palette.js'

export const GLOW_ALPHA = 190

export function makeSprite(w, h, draw) {
  const data = new Uint8ClampedArray(w * h * 4)
  const set = (x, y, color, glow = false) => {
    x = Math.round(x)
    y = Math.round(y)
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const [r, g, b] = rgb(color)
    const i = (y * w + x) * 4
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = glow ? GLOW_ALPHA : 255
  }
  const has = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 0
  const line = (x0, y0, x1, y1, color, glow) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let i = 0; i <= n; i += 1) set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, color, glow)
  }
  draw({ set, has, line, w, h })
  return { w, h, data }
}

export const pick = (pal, t) => pal[Math.max(0, Math.min(pal.length - 1, Math.floor(t * pal.length)))]

/**
 * Fill a shape given by inside(x, y), shaded by a light from the upper right, with dithered
 * noise and a moonlit rim on its lit edge.
 */
export function shadeShape(s, rng, pal, inside, { cx, cy, rx, ry, rim = P.rim, rimChance = 0.55, noise = 0.28 }) {
  for (let y = 0; y < s.h; y += 1) {
    for (let x = 0; x < s.w; x += 1) {
      if (!inside(x, y)) continue
      const t = 0.5 + 0.5 * (((x - cx) / rx) * 0.75 - ((y - cy) / ry) * 0.5) + (rng.next() - 0.5) * noise
      s.set(x, y, pick(pal, t))
    }
  }
  if (!rim) return
  for (let y = 0; y < s.h; y += 1) {
    for (let x = 0; x < s.w; x += 1) {
      if (!inside(x, y) || x < cx) continue
      const edge = !inside(x + 1, y) || !inside(x, y - 1)
      if (edge && rng.next() < rimChance) s.set(x, y, rim)
    }
  }
}

export const blobs = (list) => (x, y) => list.some(([bx, by, r]) => (x - bx) ** 2 + (y - by) ** 2 <= r * r)

// ---------------------------------------------------------------- trees

function pine(rng) {
  return makeSprite(22, 46, (s) => {
    const cx = 10.5
    for (let y = 37; y < 46; y += 1) {
      s.set(10, y, P.bark[1])
      s.set(11, y, P.bark[0])
    }
    const tiers = []
    let top = 1
    for (let t = 0; t < 5; t += 1) {
      const h = 7 + t * 1.3
      tiers.push([top, h, t])
      top += h * 0.58
    }
    const inside = (x, y) =>
      tiers.some(([start, h, t]) => {
        if (y < start || y > Math.min(39, start + h)) return false
        const k = (y - start) / h
        return Math.abs(x - cx) <= 0.8 + k * (2.8 + t * 1.5)
      })
    // jagged edges: knock out some boundary pixels
    const ragged = (x, y) => inside(x, y) && !(!inside(x - 1, y) || !inside(x + 1, y) ? rng.next() < 0.3 : false)
    const keep = new Set()
    for (let y = 0; y < 46; y += 1) for (let x = 0; x < 22; x += 1) if (ragged(x, y)) keep.add(`${x},${y}`)
    shadeShape(s, rng, P.pine, (x, y) => keep.has(`${x},${y}`), { cx, cy: 18, rx: 9, ry: 20, rimChance: 0.6 })
  })
}

/** Autumn leaves: a crown in pal, thinned (gaps where leaves have dropped) with a few falling. */
function autumnCrown(s, rng, pal, list, { cx, cy, rx, ry, thin = 0.18, falling = 6, below = 0 }) {
  const inside = blobs(list)
  shadeShape(s, rng, pal, (x, y) => inside(x, y) && rng.next() > thin, { cx, cy, rx, ry, rimChance: 0.35 })
  for (let i = 0; i < falling; i += 1) s.set(rng.range(2, s.w - 2), rng.range(cy + ry * 0.6, below || s.h - 2), pick(pal, rng.range(0.5, 1)))
}

function oak(rng, pal) {
  return makeSprite(30, 38, (s) => {
    for (let y = 22; y < 38; y += 1) {
      s.set(14, y, P.bark[1])
      s.set(15, y, P.bark[2])
      if (y > 33) s.set(13, y, P.bark[0])
    }
    s.line(15, 26, 21, 18, P.bark[2])
    s.line(14, 27, 8, 19, P.bark[1])
    s.line(15, 22, 18, 9, P.bark[1])
    const list = [[15, 12, 8.5]]
    for (let i = 0; i < 6; i += 1) list.push([rng.range(7, 23), rng.range(5, 19), rng.range(4, 7)])
    autumnCrown(s, rng, pal, list, { cx: 15, cy: 12, rx: 13, ry: 11, thin: 0.2, falling: 8 })
  })
}

function maple(rng, pal) {
  return makeSprite(24, 42, (s) => {
    for (let y = 26; y < 42; y += 1) {
      s.set(11, y, P.bark[1])
      s.set(12, y, P.bark[2])
    }
    s.line(12, 30, 16, 22, P.bark[2])
    s.line(11, 31, 7, 24, P.bark[1])
    const list = [[12, 14, 8], [12, 8, 6], [7, 17, 5], [17, 17, 5], [12, 21, 5.5]]
    autumnCrown(s, rng, pal, list, { cx: 12, cy: 14, rx: 10, ry: 12, thin: 0.1, falling: 7 })
  })
}

function birch(rng, pal = P.gold) {
  return makeSprite(14, 46, (s) => {
    for (let y = 8; y < 46; y += 1) {
      s.set(6, y, P.birch[0])
      s.set(7, y, P.birch[1])
      if (rng.next() < 0.18) {
        s.set(6, y, P.birch[3])
        s.set(7, y, P.birch[2])
      }
    }
    s.line(7, 20, 11, 15, P.birch[1])
    s.line(6, 24, 2, 19, P.birch[1])
    const list = []
    for (let i = 0; i < 6; i += 1) list.push([rng.range(3, 11), rng.range(2, 22), rng.range(1.8, 3.3)])
    autumnCrown(s, rng, pal, list, { cx: 7, cy: 11, rx: 6, ry: 11, thin: 0.3, falling: 5 })
  })
}

/** A deciduous tree that has dropped its leaves: trunk, limbs and a haze of fine twigs. */
function bareTree(rng) {
  return makeSprite(30, 44, (s) => {
    for (let y = 16; y < 44; y += 1) {
      s.set(14, y, P.bark[1])
      s.set(15, y, P.bark[2])
      if (y > 39) s.set(13, y, P.bark[0])
    }
    const branch = (x, y, angle, len, depth) => {
      const x1 = x + Math.cos(angle) * len
      const y1 = y - Math.sin(angle) * len
      s.line(x, y, x1, y1, depth < 2 ? P.bark[2] : P.bark[1])
      if (depth >= 2 && Math.cos(angle) > 0.2 && rng.next() < 0.5) s.set(x1, y1, P.rim)
      if (depth < 4) {
        const kids = depth < 2 ? 2 : rng.int(1, 2)
        for (let k = 0; k < kids; k += 1) branch(x1, y1, angle + rng.range(-0.7, 0.7), len * rng.range(0.55, 0.72), depth + 1)
      }
    }
    branch(14.5, 17, Math.PI / 2 + rng.range(-0.15, 0.15), 7, 0)
    for (let i = 0; i < 3; i += 1) {
      const side = i % 2 ? 1 : -1
      branch(14.5, rng.range(19, 28), Math.PI / 2 - side * rng.range(0.5, 1), rng.range(6, 9), 1)
    }
    // the last few leaves hanging on
    for (let i = 0; i < 5; i += 1) s.set(rng.range(4, 26), rng.range(3, 22), pick(rng.next() < 0.5 ? P.rust : P.amber, rng.range(0.4, 1)))
  })
}

/** Tall straight trunk, crown far overhead (Veilwood's avenues). */
function pole(rng) {
  return makeSprite(12, 60, (s) => {
    for (let y = 10; y < 60; y += 1) {
      s.set(5, y, pick(P.birch, 0.45 + rng.range(-0.1, 0.1)))
      s.set(6, y, pick(P.birch, 0.75 + rng.range(-0.1, 0.1)))
    }
    for (let i = 0; i < 4; i += 1) s.line(6, rng.range(8, 18), rng.range(0, 12), rng.range(0, 6), P.bark[2])
    const list = [[6, 6, 4], [3, 9, 2.5], [9, 9, 2.5]]
    autumnCrown(s, rng, P.gold, list, { cx: 6, cy: 6, rx: 5, ry: 5, thin: 0.45, falling: 3, below: 30 })
  })
}

function deadTree(rng) {
  return makeSprite(26, 42, (s) => {
    for (let y = 12; y < 42; y += 1) {
      s.set(12, y, P.bark[1])
      s.set(13, y, P.bark[2])
    }
    const branch = (x, y, angle, len, depth) => {
      const x1 = x + Math.cos(angle) * len
      const y1 = y - Math.sin(angle) * len
      s.line(x, y, x1, y1, depth === 0 ? P.bark[2] : P.bark[1])
      if (Math.cos(angle) > 0) s.set(x1, y1, P.rim)
      if (depth < 2) {
        branch(x1, y1, angle + rng.range(0.2, 0.6), len * 0.6, depth + 1)
        branch(x1, y1, angle - rng.range(0.2, 0.6), len * 0.55, depth + 1)
      }
    }
    branch(12.5, 13, Math.PI / 2 + rng.range(-0.2, 0.2), 6, 0)
    for (let i = 0; i < 4; i += 1) {
      const side = i % 2 ? 1 : -1
      branch(12.5, rng.range(16, 30), Math.PI / 2 - side * rng.range(0.6, 1.1), rng.range(5, 9), 0)
    }
  })
}

function giantTree(rng, pal, { w, h, lanterns = 0 }) {
  return makeSprite(w, h, (s) => {
    const cx = w / 2
    for (let y = Math.floor(h * 0.55); y < h; y += 1) {
      const spread = y > h - 9 ? (y - (h - 9)) * 1.6 : 0 // roots flaring into the ground
      for (let x = Math.floor(cx - 4 - spread); x <= cx + 4 + spread; x += 1) {
        s.set(x, y, pick(P.bark, 0.25 + ((x - cx + 4) / 10) * 0.6 + (rng.next() - 0.5) * 0.2))
      }
    }
    const list = [[cx, h * 0.3, w * 0.33]]
    for (let i = 0; i < 9; i += 1) list.push([rng.range(w * 0.18, w * 0.82), rng.range(h * 0.1, h * 0.5), rng.range(w * 0.13, w * 0.22)])
    shadeShape(s, rng, pal, blobs(list), { cx, cy: h * 0.3, rx: w * 0.45, ry: h * 0.3 })
    for (let i = 0; i < lanterns; i += 1) {
      const x = rng.range(w * 0.2, w * 0.8)
      const y = rng.range(h * 0.42, h * 0.58)
      s.line(x, y - 4, x, y - 1, P.wood[1])
      s.set(x, y, P.lantern, true)
      s.set(x + 1, y, P.fire[1], true)
      s.set(x, y + 1, P.fire[2], true)
    }
  })
}

// ---------------------------------------------------------------- ground cover and props

/** Fronds radiating from the root: green ferns in the hollows, rust bracken everywhere else. */
function fern(rng, pal = P.fernGreen, { w = 14, h = 8, fronds = 7 } = {}) {
  return makeSprite(w, h, (s) => {
    const cx = Math.floor(w / 2)
    for (let i = 0; i < fronds; i += 1) {
      const ex = rng.range(0, w - 1)
      const ey = rng.range(0, h * 0.5)
      s.line(cx, h - 1, ex, ey, pal[i % 2 ? 2 : 1])
      const mx = (cx + ex) / 2
      const my = (h - 1 + ey) / 2
      s.set(mx + 1, my, pal[1])
      s.set(mx - 1, my, pal[1])
      s.set(ex, ey, pal[3])
    }
  })
}

function bush(rng, pal) {
  return makeSprite(16, 9, (s) => {
    const list = [[8, 6, 5], [4, 6, 3.5], [12, 6, 3.5], [8, 3, 3.5]]
    autumnCrown(s, rng, pal, list, { cx: 8, cy: 5, rx: 8, ry: 4, thin: 0.12, falling: 0 })
  })
}

/** A thorny pillar to frame a way through the brambles. */
function brambleTall(rng) {
  return makeSprite(16, 30, (s) => {
    for (let i = 0; i < 14; i += 1) {
      let x = rng.range(3, 13)
      let y = 29
      for (let k = 0; k < 34; k += 1) {
        x += rng.range(-1, 1) + (x < 4 ? 0.6 : x > 12 ? -0.6 : 0)
        y -= rng.range(0.4, 1)
        s.set(x, y, pick(P.bramble, rng.next()))
        if (rng.next() < 0.18) s.set(x + (rng.next() < 0.5 ? 1 : -1), y - 1, P.bramble[3])
      }
    }
    for (let i = 0; i < 6; i += 1) s.set(rng.range(2, 14), rng.range(4, 26), pick(P.crimson, rng.range(0.5, 1)))
  })
}

/** Stones stacked on the hilltop. */
function cairn(rng) {
  return makeSprite(12, 16, (s) => {
    const stones = [[6, 13, 5.5, 2.6], [6, 9.5, 4.2, 2.1], [6.5, 6.4, 3.2, 1.8], [6, 3.6, 2.2, 1.4], [6.5, 1.5, 1.3, 1]]
    for (const [cx, cy, rx, ry] of stones) {
      const inside = (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
      shadeShape(s, rng, P.stone, inside, { cx, cy, rx, ry, rimChance: 0.5 })
    }
  })
}

/** A crooked post with a bough reaching out, a lantern hanging from it. */
function lanternHang() {
  return makeSprite(20, 26, (s) => {
    s.line(2, 25, 3, 12, P.bark[1])
    s.line(3, 12, 1, 3, P.bark[1])
    s.line(3, 25, 4, 12, P.bark[2])
    s.line(4, 12, 2, 3, P.bark[2])
    s.line(1, 3, 13, 6, P.bark[2])
    s.line(1, 4, 13, 7, P.bark[1])
    s.line(13, 6, 18, 2, P.bark[1])
    s.line(12, 7, 12, 13, P.wood[1])
    for (let y = 14; y <= 19; y += 1) {
      s.set(11, y, P.wood[1])
      s.set(14, y, P.wood[2])
      s.set(12, y, y % 2 ? P.fire[1] : P.lantern, true)
      s.set(13, y, P.lantern, true)
    }
    for (let x = 11; x <= 14; x += 1) {
      s.set(x, 13, P.wood[2])
      s.set(x, 20, P.wood[1])
    }
  })
}

/** A small lantern set down on the ground. */
function lanternGround() {
  return makeSprite(7, 9, (s) => {
    for (let x = 1; x <= 5; x += 1) {
      s.set(x, 1, P.wood[2])
      s.set(x, 8, P.wood[1])
    }
    s.set(3, 0, P.wood[2])
    for (let y = 2; y <= 7; y += 1) {
      s.set(1, y, P.wood[1])
      s.set(5, y, P.wood[2])
      for (let x = 2; x <= 4; x += 1) s.set(x, y, y < 4 ? P.lantern : y < 6 ? P.fire[1] : P.fire[2], true)
    }
  })
}

/** A still, robed figure: hood up, face hidden. */
function hooded(rng) {
  return makeSprite(12, 30, (s) => {
    const inside = (x, y) => {
      if (y < 2 || y > 29) return false
      const head = ((x - 6) / 3) ** 2 + ((y - 6) / 4.2) ** 2 <= 1
      const body = y >= 7 && Math.abs(x - 6) <= 2.6 + (y - 7) * 0.14
      return head || body
    }
    shadeShape(s, rng, P.robe, inside, { cx: 6, cy: 14, rx: 5, ry: 14, rim: P.violetGlow[2], rimChance: 0.45, noise: 0.15 })
    for (let y = 5; y <= 8; y += 1) for (let x = 5; x <= 7; x += 1) s.set(x, y, '#030207') // the empty hood
  })
}

/** Great roots arching out of the ground. */
function roots(rng) {
  return makeSprite(18, 16, (s) => {
    for (let i = 0; i < 5; i += 1) {
      const x0 = rng.range(2, 16)
      let x = x0
      let y = 15
      const dir = x0 < 9 ? 1 : -1
      for (let k = 0; k < 18; k += 1) {
        const t = k / 18
        x += dir * rng.range(0.2, 0.7)
        y = 15 - Math.sin(t * Math.PI) * rng.range(8, 13)
        s.set(x, y, pick(P.bark, 0.4 + rng.range(-0.2, 0.3)))
        s.set(x, y + 1, P.bark[0])
        if (k % 4 === 0 && rng.next() < 0.6) s.set(x, y - 1, pick(P.moss2, rng.next()))
      }
    }
  })
}

/** A low drift of mist, drawn semi-transparent (dithered) at ground level. */
function mist(rng) {
  return makeSprite(40, 10, (s) => {
    for (let y = 0; y < 10; y += 1) {
      for (let x = 0; x < 40; x += 1) {
        const d = ((x - 20) / 20) ** 2 + ((y - 6) / 5) ** 2
        if (d < 1 && rng.next() < 1 - d * 0.7) s.set(x, y, y < 4 ? '#a7aed4' : P.mist)
      }
    }
  })
}

function boulder(rng) {
  return makeSprite(16, 10, (s) => {
    const inside = (x, y) => ((x - 7.5) / 7.5) ** 2 + ((y - 6) / 5) ** 2 <= 1 && y < 10
    shadeShape(s, rng, P.stone, inside, { cx: 7.5, cy: 5, rx: 7.5, ry: 5, rimChance: 0.3 })
    for (let x = 2; x < 13; x += 1) if (rng.next() < 0.7) s.set(x, x % 3 === 0 ? 2 : 1, pick(P.moss2, rng.next()))
  })
}

/** A dark stone for a ring round a fire (the fire lights it; a pale one would glare). */
function hearthStone(rng) {
  return makeSprite(10, 7, (s) => {
    const inside = (x, y) => ((x - 4.5) / 4.5) ** 2 + ((y - 4) / 3.5) ** 2 <= 1
    shadeShape(s, rng, P.stone.slice(0, 3), inside, { cx: 4.5, cy: 3.5, rx: 4.5, ry: 3.5, rimChance: 0.15 })
  })
}

function standingStone(rng, { w = 9, h = 22, runes = true } = {}) {
  return makeSprite(w, h, (s) => {
    const r = w - 2
    const inside = (x, y) => x >= 1 && x <= r && y >= 1 && !((x === 1 || x === r) && y < 3) && !(y < 2 && (x < 3 || x > r - 2))
    shadeShape(s, rng, P.stone, inside, { cx: w / 2, cy: h * 0.35, rx: w / 2, ry: h / 2, rimChance: 0.4 })
    for (let i = 0; i < 8; i += 1) s.set(rng.int(1, r), rng.int(Math.floor(h * 0.6), h - 1), pick(P.moss2, rng.next()))
    if (!runes) return
    const ry = rng.int(Math.floor(h * 0.25), Math.floor(h * 0.45))
    s.set(w / 2, ry, P.bloom[1], true)
    s.set(w / 2 - 1, ry + 1, P.bloom[1], true)
    s.set(w / 2 + 1, ry + 2, P.bloom[0], true)
  })
}

function mushroom(rng) {
  return makeSprite(7, 6, (s) => {
    s.set(3, 5, P.stone[4])
    s.set(3, 4, P.stone[4])
    for (let x = 1; x <= 5; x += 1) s.set(x, 3, P.glowCap[1], true)
    for (let x = 2; x <= 4; x += 1) s.set(x, 2, P.glowCap[rng.next() < 0.5 ? 0 : 1], true)
    s.set(3, 1, P.glowCap[0], true)
  })
}

function glowFlower() {
  return makeSprite(5, 8, (s) => {
    s.line(2, 7, 2, 3, P.reed[1])
    s.set(1, 5, P.reed[2])
    s.set(2, 2, P.bloom[0], true)
    s.set(1, 1, P.bloom[1], true)
    s.set(3, 1, P.bloom[1], true)
    s.set(2, 0, P.bloom[0], true)
  })
}

function bramble(rng) {
  return makeSprite(20, 11, (s) => {
    for (let i = 0; i < 9; i += 1) {
      let x = rng.range(0, 20)
      let y = 10
      for (let k = 0; k < 14; k += 1) {
        x += rng.range(-1, 1.2)
        y -= rng.range(0.3, 1)
        s.set(x, y, pick(P.bramble, rng.next()))
        if (rng.next() < 0.15) s.set(x + 1, y - 1, P.bramble[2])
      }
    }
  })
}

function reeds(rng) {
  return makeSprite(10, 14, (s) => {
    for (let i = 0; i < 6; i += 1) {
      const x = 1 + i * 1.6
      const top = rng.int(1, 6)
      s.line(x, 13, x + rng.range(-1, 1), top, pick(P.reed, rng.next()))
      s.set(x, top, P.bark[3])
    }
  })
}

function hollowOak(rng) {
  return makeSprite(26, 34, (s) => {
    for (let y = 8; y < 34; y += 1) {
      for (let x = 8; x <= 17; x += 1) {
        if (y < 11 && rng.next() < 0.4) continue
        s.set(x, y, pick(P.bark, 0.15 + ((x - 8) / 10) * 0.75 + (rng.next() - 0.5) * 0.2))
      }
    }
    for (let y = 18; y <= 27; y += 1) for (let x = 11; x <= 15; x += 1) if (((x - 13) / 2.5) ** 2 + ((y - 22.5) / 4.5) ** 2 <= 1) s.set(x, y, '#04030a')
    s.line(16, 12, 22, 5, P.bark[2])
    s.line(9, 13, 4, 7, P.bark[1])
    shadeShape(s, rng, P.leaf, blobs([[22, 5, 3], [4, 6, 3], [13, 6, 2.5]]), { cx: 13, cy: 5, rx: 10, ry: 3 })
  })
}

function shrine() {
  return makeSprite(12, 15, (s) => {
    for (let y = 8; y < 15; y += 1) for (let x = 2; x <= 9; x += 1) s.set(x, y, pick(P.stone, 0.2 + ((x - 2) / 8) * 0.6))
    for (let x = 1; x <= 10; x += 1) {
      s.set(x, 6, P.wood[2])
      s.set(x, 7, P.wood[1])
    }
    s.line(3, 5, 6, 3, P.wood[2])
    s.line(8, 5, 6, 3, P.wood[3])
    for (let y = 9; y <= 12; y += 1) for (let x = 4; x <= 7; x += 1) s.set(x, y, '#06050c')
    s.set(5, 11, P.fire[1], true)
    s.set(6, 11, P.fire[0], true)
    s.set(5, 10, P.fire[2], true)
  })
}

function well() {
  return makeSprite(16, 13, (s) => {
    for (let y = 0; y < 9; y += 1) {
      s.set(2, y, P.wood[1])
      s.set(13, y, P.wood[2])
    }
    for (let x = 1; x <= 14; x += 1) s.set(x, 0, P.wood[3])
    for (let y = 6; y < 13; y += 1) {
      for (let x = 1; x <= 14; x += 1) {
        const inRing = ((x - 7.5) / 6.5) ** 2 + ((y - 9) / 3.6) ** 2 <= 1
        if (!inRing) continue
        const inner = ((x - 7.5) / 4.5) ** 2 + ((y - 7.6) / 1.6) ** 2 <= 1
        s.set(x, y, inner ? '#050a12' : pick(P.stone, 0.2 + ((x - 1) / 14) * 0.7))
      }
    }
  })
}

function log(rng) {
  return makeSprite(24, 7, (s) => {
    for (let y = 2; y < 7; y += 1) for (let x = 0; x < 22; x += 1) s.set(x, y, pick(P.bark, 0.3 + ((6 - y) / 5) * 0.5 + (rng.next() - 0.5) * 0.25))
    for (let y = 2; y < 7; y += 1) for (let x = 21; x < 24; x += 1) s.set(x, y, P.wood[y % 2 ? 3 : 2])
    for (let x = 1; x < 20; x += 1) if (rng.next() < 0.5) s.set(x, 1, pick(P.moss2, rng.next()))
  })
}

// ---------------------------------------------------------------- minor places (sites.js)

/** Dressed stone: blocks with dark mortar, shaded, a little moss low down. */
export function stonework(s, rng, inside, { cx, cy, rx, ry }) {
  shadeShape(s, rng, P.stone, inside, { cx, cy, rx, ry, rimChance: 0.4, noise: 0.2 })
  for (let y = 0; y < s.h; y += 1) {
    for (let x = 0; x < s.w; x += 1) {
      if (!inside(x, y)) continue
      const course = Math.floor(y / 3)
      if (y % 3 === 0 || (x + course * 2) % 5 === 0) s.set(x, y, P.stone[0])
      else if (y > s.h * 0.7 && rng.next() < 0.2) s.set(x, y, pick(P.moss2, rng.next()))
    }
  }
}

/** A stone arch standing alone in the woods: a gate to nowhere. */
export function arch(rng) {
  return makeSprite(24, 26, (s) => {
    const outer = (x, y) => ((x - 11.5) / 11) ** 2 + ((y - 11) / 10.5) ** 2 <= 1
    const opening = (x, y) => ((x - 11.5) / 6.4) ** 2 + ((y - 12) / 7.5) ** 2 < 1
    const inside = (x, y) => {
      if (y >= 11) return y < 26 && ((x >= 1 && x <= 5) || (x >= 18 && x <= 22))
      return outer(x, y) && !opening(x, y)
    }
    stonework(s, rng, (x, y) => inside(x, y) && !(y < 4 && x > 15 && x < 19), { cx: 11.5, cy: 8, rx: 11, ry: 12 })
    s.set(11, 1, P.stone[4]) // the keystone catches the light
    s.set(12, 1, P.stone[3])
    // autumn creeper climbing one side
    for (let y = 8; y < 25; y += 1) if (rng.next() < 0.5) s.set(rng.int(1, 4), y, pick(P.crimson, rng.range(0.4, 1)))
  })
}

/** A chimney stack, all that's left of a cottage, with crimson creeper on it. */
function chimney(rng) {
  return makeSprite(12, 30, (s) => {
    const inside = (x, y) => (y >= 4 && x >= 3 && x <= 8) || (y >= 19 && x >= 2 && x <= 9) || ((y === 3 || y === 4) && x >= 2 && x <= 9)
    stonework(s, rng, inside, { cx: 6, cy: 12, rx: 5, ry: 14 })
    for (let x = 4; x <= 7; x += 1) s.set(x, 2, '#05040a') // the cold flue
    for (let y = 22; y < 28; y += 1) for (let x = 4; x <= 7; x += 1) s.set(x, y, y < 23 ? P.stone[1] : '#07060c') // the hearth
    for (let y = 6; y < 29; y += 1) if (rng.next() < 0.45) s.set(rng.next() < 0.6 ? 8 : 9, y, pick(P.crimson, rng.range(0.3, 1)))
  })
}

/** A leaning gravestone, its name worn off: rounded (0) or a weathered cross (1). */
function grave(rng, cross) {
  return makeSprite(9, 12, (s) => {
    const lean = (y) => Math.round((11 - y) * 0.12)
    const inside = (x, y) => {
      const u = x - lean(y)
      if (cross) return (u >= 3 && u <= 5 && y >= 1) || (y >= 3 && y <= 4 && u >= 1 && u <= 7)
      return u >= 1 && u <= 7 && y >= 1 && !((u === 1 || u === 7) && y < 3) && !(y < 2 && (u === 2 || u === 6))
    }
    shadeShape(s, rng, P.stone, inside, { cx: 4.5, cy: 4, rx: 4, ry: 6, rimChance: 0.5 })
    for (let i = 0; i < 3; i += 1) if (!cross) s.set(3 + i + lean(5), 5, P.stone[1]) // where a name was
    for (let x = 0; x < 9; x += 1) if (rng.next() < 0.6) s.set(x, 11, pick(P.moss2, rng.next()))
  })
}

/** A signpost whose arms have weathered blank (one broken, hanging). */
function signpost() {
  return makeSprite(16, 24, (s) => {
    for (let y = 3; y < 24; y += 1) {
      s.set(7, y, P.wood[1])
      s.set(8, y, P.wood[2])
    }
    s.set(7, 2, P.wood[2])
    for (let x = 1; x <= 6; x += 1) {
      s.set(x, 5, P.wood[3])
      s.set(x, 6, P.wood[2])
    }
    s.set(0, 5, P.wood[2]) // pointing left
    for (let x = 9; x <= 14; x += 1) {
      s.set(x, 9, P.wood[3])
      s.set(x, 10, P.wood[2])
    }
    s.set(15, 10, P.wood[2]) // pointing right
    s.line(9, 13, 12, 17, P.wood[2]) // broken, hanging by a nail
    s.line(10, 13, 13, 17, P.wood[1])
  })
}

/** A weathered bench, a few leaves fallen on it. */
function bench(rng) {
  return makeSprite(18, 10, (s) => {
    for (const y of [0, 2]) for (let x = 1; x <= 16; x += 1) s.set(x, y, P.wood[y ? 2 : 3])
    for (let x = 1; x <= 16; x += 1) {
      s.set(x, 5, P.wood[3])
      s.set(x, 6, P.wood[1])
    }
    for (const x of [2, 15]) for (let y = 0; y < 10; y += 1) s.set(x, y, P.wood[1])
    for (const x of [4, 13]) for (let y = 6; y < 10; y += 1) s.set(x, y, P.wood[0])
    for (let i = 0; i < 4; i += 1) s.set(rng.int(3, 14), 4, pick(rng.next() < 0.5 ? P.rust : P.amber, rng.range(0.5, 1)))
  })
}

/** A bare oak with a bell hanging from a bough. */
function bellTree(rng) {
  const base = bareTree(rng)
  return makeSprite(base.w, base.h, (s) => {
    copyInto(s, base)
    s.line(15, 24, 25, 20, P.bark[2])
    s.line(15, 25, 25, 21, P.bark[1])
    s.line(23, 21, 23, 26, P.wood[3]) // rope
    const bronze = ['#3c4a35', '#5b6b44', '#8a8f55', '#b9ad6a']
    for (let y = 27; y <= 31; y += 1) {
      const half = y === 27 ? 1 : y < 30 ? 1.5 : 2.5
      for (let x = Math.round(23 - half); x <= Math.round(23 + half); x += 1) s.set(x, y, pick(bronze, 0.3 + (x - 21) * 0.2))
    }
    s.set(23, 32, '#2a2a22') // the clapper, still
  })
}

/** A bare tree tied all over with faded ribbons: a wishing tree. */
function ribbonTree(rng) {
  const base = bareTree(rng)
  const faded = ['#8a3b3b', '#b09050', '#6f7fa8', '#c9c2b0', '#7a4a6a', '#5f8a7a']
  return makeSprite(base.w, base.h, (s) => {
    copyInto(s, base)
    const twigs = []
    for (let y = 4; y < 24; y += 1) for (let x = 0; x < s.w; x += 1) if (s.has(x, y)) twigs.push([x, y])
    for (let i = 0; i < 16 && twigs.length; i += 1) {
      const [x, y] = twigs[rng.int(0, twigs.length - 1)]
      const color = faded[rng.int(0, faded.length - 1)]
      const len = rng.int(3, 6)
      for (let k = 1; k <= len; k += 1) s.set(x + Math.round(Math.sin(k * 0.9 + i) * 0.6), y + k, color)
    }
  })
}

/** A dead pine with an owl in it; its eyes catch any light there is. */
function owlTree(rng) {
  const base = deadTree(rng)
  return makeSprite(base.w, base.h, (s) => {
    copyInto(s, base)
    const ox = 15
    const oy = 12
    for (let y = oy; y <= oy + 4; y += 1) for (let x = ox - 1; x <= ox + 2; x += 1) s.set(x, y, y === oy + 4 ? P.bark[2] : P.robe[2])
    s.set(ox - 1, oy - 1, P.robe[2]) // ear tufts
    s.set(ox + 2, oy - 1, P.robe[2])
    s.set(ox, oy + 1, '#ffcf73', true)
    s.set(ox + 1, oy + 1, '#ffcf73', true)
    s.line(12, oy + 5, ox + 3, oy + 5, P.bark[2]) // its branch
  })
}

/** A scarecrow in a ragged coat and a wide hat, a crow on one arm. */
function scarecrow(rng) {
  return makeSprite(16, 28, (s) => {
    for (let y = 6; y < 28; y += 1) {
      s.set(7, y, P.wood[1])
      s.set(8, y, P.wood[2])
    }
    for (let x = 1; x <= 14; x += 1) s.set(x, 10, P.wood[2])
    // coat, with a ragged hem and sleeves along the crossbar
    for (let y = 9; y <= 19; y += 1) {
      const half = 2.5 + (y - 9) * 0.25
      for (let x = Math.round(7.5 - half); x <= Math.round(7.5 + half); x += 1) {
        if (y > 16 && rng.next() < 0.35) continue
        s.set(x, y, pick(P.bracken, 0.15 + ((x - 4) / 8) * 0.6 + (rng.next() - 0.5) * 0.2))
      }
    }
    for (let x = 2; x <= 13; x += 1) if (rng.next() < 0.85) s.set(x, 11, pick(P.bracken, 0.3 + (x / 14) * 0.5))
    s.set(1, 12, P.heath[3]) // straw at the cuffs
    s.set(14, 12, P.heath[3])
    // sack head and hat
    for (let y = 4; y <= 8; y += 1) for (let x = 5; x <= 10; x += 1) if (((x - 7.5) / 2.8) ** 2 + ((y - 6) / 2.4) ** 2 <= 1) s.set(x, y, x < 8 ? '#6e5a3c' : '#8a7450')
    s.set(6, 6, '#120e17')
    s.set(9, 6, '#120e17')
    for (let x = 3; x <= 12; x += 1) s.set(x, 3, P.bark[2])
    for (let y = 0; y <= 2; y += 1) for (let x = 5; x <= 10; x += 1) s.set(x, y, P.bark[1])
    // the crow
    for (const [x, y] of [[13, 8], [14, 8], [13, 9], [14, 9], [12, 8], [15, 7]]) s.set(x, y, '#08070c')
  })
}

/** A stump with a lantern set on it, still burning. */
function stumpLantern() {
  return makeSprite(9, 14, (s) => {
    for (let y = 8; y < 14; y += 1) for (let x = 1; x <= 7; x += 1) s.set(x, y, pick(P.bark, 0.25 + ((x - 1) / 7) * 0.6))
    for (let x = 1; x <= 7; x += 1) s.set(x, 8, x % 2 ? P.wood[3] : P.wood[2]) // rings on the cut
    for (let x = 3; x <= 5; x += 1) {
      s.set(x, 1, P.wood[2])
      s.set(x, 7, P.wood[1])
    }
    s.set(4, 0, P.wood[2])
    for (let y = 2; y <= 6; y += 1) {
      s.set(2, y, P.wood[1])
      s.set(6, y, P.wood[2])
      for (let x = 3; x <= 5; x += 1) s.set(x, y, y < 4 ? P.lantern : y < 6 ? P.fire[1] : P.fire[2], true)
    }
  })
}

// ---------------------------------------------------------------- boats (every visitor arrives in one)

/** A small wooden rowboat side-on, stern to the left, a lantern on a pole at the stern. */
function boatSide(rng) {
  return makeSprite(30, 13, (s) => {
    // the hull: clinker planks, rising to the bow on the right
    for (let x = 1; x <= 28; x += 1) {
      const t = (x - 1) / 27
      const top = Math.round(6 - (t > 0.8 ? (t - 0.8) * 14 : 0) - (t < 0.08 ? 0 : 0))
      const bottom = Math.round(12 - Math.pow(Math.abs(t - 0.45) / 0.55, 2.2) * 5)
      for (let y = top; y <= bottom; y += 1) {
        const strake = Math.floor((y - top) / 2)
        let c = strake === 0 ? P.wood[3] : strake % 2 ? P.wood[1] : P.wood[2]
        if (y === bottom) c = P.bark[0]
        if (rng.next() < 0.06) c = P.wood[0]
        s.set(x, y, c)
      }
    }
    s.line(28, 2, 28, 6, P.wood[3]) // the stem
    // an oar resting across, its blade over the side
    s.line(9, 5, 21, 1, P.wood[3])
    s.set(22, 1, P.wood[2])
    s.set(22, 0, P.wood[2])
    s.set(23, 0, P.wood[2])
    // the lantern on its pole at the stern
    s.line(3, 6, 3, 1, P.wood[2])
    s.set(4, 1, P.wood[2])
    s.set(5, 1, P.wood[1])
    for (let y = 2; y <= 4; y += 1) {
      s.set(5, y, y === 4 ? P.fire[1] : P.lantern, true)
      s.set(6, y, P.lantern, true)
    }
  })
}

/** The same boat seen end-on (from up the beach, or from the water). */
function boatEnd(rng) {
  return makeSprite(13, 13, (s) => {
    for (let y = 6; y <= 12; y += 1) {
      const half = 6 - Math.pow((y - 6) / 6, 1.6) * 4.5
      for (let x = Math.round(6 - half); x <= Math.round(6 + half); x += 1) {
        const edge = x <= Math.round(6 - half) + 0 || x >= Math.round(6 + half)
        let c = edge || y === 6 ? P.wood[3] : y < 8 ? '#0e0b12' : (y + x) % 3 ? P.wood[1] : P.wood[2]
        if (y === 12) c = P.bark[0]
        if (!edge && y > 7 && rng.next() < 0.08) c = P.wood[0]
        s.set(x, y, c)
      }
    }
    for (let y = 6; y <= 12; y += 1) s.set(6, y, y === 6 ? P.wood[3] : P.wood[2]) // the stem
    s.line(9, 6, 9, 1, P.wood[2]) // the lantern pole, behind
    for (let y = 2; y <= 4; y += 1) {
      s.set(10, y, y === 4 ? P.fire[1] : P.lantern, true)
      s.set(11, y, P.lantern, true)
    }
    s.set(10, 1, P.wood[2])
  })
}

function copyInto(s, sprite) {
  for (let y = 0; y < sprite.h; y += 1) {
    for (let x = 0; x < sprite.w; x += 1) {
      const i = (y * sprite.w + x) * 4
      if (!sprite.data[i + 3]) continue
      const hex = `#${[0, 1, 2].map((k) => sprite.data[i + k].toString(16).padStart(2, '0')).join('')}`
      s.set(x, y, hex, sprite.data[i + 3] === GLOW_ALPHA)
    }
  }
}

/** A small fire in two flicker frames; pal picks warm, white (Stone Circle) or cold blue (Deep Shade). */
function campfire(frame, pal = P.fire, name = 'campfire') {
  const rng = makeRng(`${name}/${frame}`)
  return makeSprite(12, 13, (s) => {
    s.line(1, 12, 10, 10, P.bark[2])
    s.line(1, 10, 10, 12, P.bark[1])
    s.line(2, 11, 9, 11, P.wood[2])
    const heights = [2, 4, 6, 8, 7, 5, 3].map((h) => h + rng.int(-1, 1))
    heights.forEach((h, i) => {
      const x = 2 + i
      for (let k = 0; k < h; k += 1) {
        const t = k / h
        const color = t < 0.3 ? pal[1] : t < 0.6 ? pal[2] : t < 0.85 ? pal[3] : pal[4]
        s.set(x, 10 - k, i >= 2 && i <= 4 && t < 0.35 ? pal[0] : color, true)
      }
    })
    if (frame) s.set(5 + rng.int(-1, 1), 0, pal[3], true)
  })
}

function lanternPost() {
  return makeSprite(8, 24, (s) => {
    for (let y = 3; y < 24; y += 1) {
      s.set(3, y, P.wood[1])
      s.set(4, y, P.wood[2])
    }
    s.line(4, 3, 7, 3, P.wood[2])
    s.set(7, 4, P.wood[1])
    for (let y = 5; y <= 8; y += 1) {
      s.set(6, y, P.lantern, true)
      s.set(7, y, y % 2 ? P.fire[1] : P.lantern, true)
    }
    s.set(6, 9, P.wood[1])
    s.set(7, 9, P.wood[1])
  })
}

function veil(rng) {
  return makeSprite(10, 32, (s) => {
    for (let i = 0; i < 4; i += 1) {
      const x0 = 1 + i * 2.4
      const phase = rng.range(0, 6)
      for (let y = 0; y < 32; y += 1) if (rng.next() < 0.85) s.set(x0 + Math.sin(y * 0.35 + phase) * 1.2, y, P.veil, y < 6)
    }
  })
}

/** A spirit: bright core, soft body, and a few loose motes of light around it (all self-lit). */
function spirit() {
  return makeSprite(13, 13, (s) => {
    for (let y = 0; y < 13; y += 1) {
      for (let x = 0; x < 13; x += 1) {
        const d = Math.hypot(x - 6, y - 6)
        if (d < 1.6) s.set(x, y, '#ffffff', true)
        else if (d < 2.7) s.set(x, y, '#e6eef8', true)
        else if (d < 3.6) s.set(x, y, '#aebbd6', true)
        else if (d < 4.4 && (x + y) % 2 === 0) s.set(x, y, '#7d8bb0', true)
      }
    }
    for (const [x, y] of [[1, 5], [11, 7], [6, 0], [3, 11], [10, 2]]) s.set(x, y, '#9aa7cc', true)
  })
}

// ---------------------------------------------------------------- the pool's clearings (clearing_10 on)

/** A tamarack: a narrow cone of gold needles, thinning as they let go. */
function tamarack(rng) {
  return makeSprite(18, 44, (s) => {
    const cx = 8.5
    for (let y = 8; y < 44; y += 1) {
      s.set(8, y, P.bark[1])
      s.set(9, y, P.bark[2])
    }
    const inside = (x, y) => {
      if (y < 2 || y > 38) return false
      const k = (y - 2) / 36
      return Math.abs(x - cx) <= 1 + k * 6.5 + Math.sin(y * 1.7) * 1.2
    }
    shadeShape(s, rng, P.tamarack, (x, y) => inside(x, y) && rng.next() > 0.3, { cx, cy: 20, rx: 8, ry: 18, rimChance: 0.25 })
    for (let i = 0; i < 10; i += 1) s.set(rng.range(1, 17), rng.range(30, 43), pick(P.tamarack, rng.range(0.5, 1)))
  })
}

/** A white cedar: dense and dark, grown crooked, leaning. */
function cedarTree(rng) {
  return makeSprite(24, 40, (s) => {
    const lean = rng.range(-0.25, 0.25)
    for (let y = 22; y < 40; y += 1) {
      const x = 11 + (40 - y) * lean
      s.set(x, y, P.bark[2])
      s.set(x + 1, y, P.bark[1])
    }
    const list = []
    for (let i = 0; i < 9; i += 1) {
      const y = 6 + (i / 8) * 22
      list.push([11 + (40 - y) * lean + rng.range(-3, 3), y, rng.range(3.5, 6)])
    }
    shadeShape(s, rng, P.cedar, blobs(list), { cx: 12, cy: 16, rx: 10, ry: 14, rimChance: 0.3 })
  })
}

/** An old hemlock: dark, its boughs drooping, its leader nodding over. */
function hemlock(rng) {
  return makeSprite(24, 48, (s) => {
    const cx = 11.5
    for (let y = 38; y < 48; y += 1) {
      s.set(11, y, P.bark[1])
      s.set(12, y, P.bark[0])
    }
    const inside = (x, y) => {
      if (y < 1 || y > 41) return false
      const k = (y - 1) / 40
      const droop = (y % 7) / 7 // each tier wider at its bottom
      return Math.abs(x - cx) <= 0.5 + k * 9 * (0.75 + droop * 0.35)
    }
    shadeShape(s, rng, P.hemlock, (x, y) => inside(x, y) && rng.next() > 0.08, { cx, cy: 20, rx: 10, ry: 20, rimChance: 0.45 })
    s.set(cx + 1, 0, P.hemlock[2])
  })
}

/** A beech: a smooth grey trunk with old carvings, keeping its pale dead leaves. */
function beech(rng) {
  return makeSprite(28, 44, (s) => {
    for (let y = 18; y < 44; y += 1) for (let x = 12; x <= 15; x += 1) s.set(x, y, pick(P.beechBark, 0.2 + ((x - 12) / 4) * 0.7))
    for (let i = 0; i < 3; i += 1) {
      const y = rng.int(26, 36)
      s.line(12, y, 14, y + rng.int(-1, 1), P.beechBark[0]) // carvings, grown wide and unreadable
    }
    s.line(14, 22, 21, 14, P.beechBark[1])
    s.line(13, 24, 6, 16, P.beechBark[1])
    s.line(14, 19, 15, 8, P.beechBark[1])
    const list = [[14, 12, 8]]
    for (let i = 0; i < 6; i += 1) list.push([rng.range(5, 23), rng.range(4, 18), rng.range(3.5, 6.5)])
    autumnCrown(s, rng, P.beechLeaf, list, { cx: 14, cy: 12, rx: 12, ry: 10, thin: 0.32, falling: 5, below: 30 })
  })
}

/** A dead tree of some other wood: bleached silver (its roots in the air, where the dunes moved on) or charred. */
function snag(rng, pal, { roots = false } = {}) {
  return makeSprite(24, 42, (s) => {
    const base = roots ? 34 : 42
    for (let y = 10; y < base; y += 1) {
      s.set(11, y, pal[1])
      s.set(12, y, pal[2])
    }
    const branch = (x, y, angle, len, depth) => {
      const x1 = x + Math.cos(angle) * len
      const y1 = y - Math.sin(angle) * len
      s.line(x, y, x1, y1, depth === 0 ? pal[2] : pal[1])
      if (Math.cos(angle) > 0) s.set(x1, y1, pal[3])
      if (depth < 1) branch(x1, y1, angle + rng.range(0.3, 0.7), len * 0.55, depth + 1)
    }
    branch(11.5, 11, Math.PI / 2 + rng.range(-0.3, 0.3), 5, 0)
    for (let i = 0; i < 3; i += 1) branch(11.5, rng.range(14, 26), Math.PI / 2 + (i % 2 ? 1 : -1) * rng.range(0.6, 1.2), rng.range(4, 7), 0)
    if (roots) for (let i = 0; i < 6; i += 1) s.line(11.5, base - 1, 11.5 + rng.range(-9, 9), base + rng.range(2, 7), pal[i % 2 ? 1 : 2])
  })
}

/** A young or wind-stunted jack pine: scraggly and open. */
function jackpine(rng) {
  return makeSprite(14, 24, (s) => {
    for (let y = 8; y < 24; y += 1) s.set(7, y, P.bark[1])
    const list = []
    for (let i = 0; i < 6; i += 1) list.push([7 + rng.range(-3, 3), 3 + i * 3, rng.range(1.8, 3.2)])
    const inside = blobs(list)
    shadeShape(s, rng, P.pine, (x, y) => inside(x, y) && rng.next() > 0.25, { cx: 7, cy: 10, rx: 6, ry: 10, rimChance: 0.3 })
  })
}

/** A grey heron, standing in the shallows. It doesn't move. */
function heron() {
  return makeSprite(10, 20, (s) => {
    s.line(4, 19, 4, 13, P.heron[0])
    s.line(6, 19, 5, 13, P.heron[0])
    for (let y = 8; y <= 13; y += 1) {
      for (let x = 2; x <= 7; x += 1) if (((x - 4.5) / 3) ** 2 + ((y - 10.5) / 3) ** 2 <= 1) s.set(x, y, pick(P.heron, 0.3 + (x - 2) / 8))
    }
    s.line(5, 8, 6, 5, P.heron[2])
    s.line(6, 5, 5, 3, P.heron[2])
    s.set(5, 2, P.heron[3])
    s.set(6, 2, P.heron[3])
    s.line(7, 2, 9, 3, '#b8a060')
    s.set(4, 1, P.heron[0])
  })
}

/** A deer at the edge of the trees, side on, head up. */
function deer() {
  return makeSprite(16, 15, (s) => {
    for (let y = 5; y <= 9; y += 1) for (let x = 3; x <= 11; x += 1) if (((x - 7) / 4.6) ** 2 + ((y - 7) / 2.6) ** 2 <= 1) s.set(x, y, y < 7 ? '#8a6040' : '#6a4630')
    for (const x of [4, 5, 10, 11]) s.line(x, 9, x, 14, '#4a3222')
    s.line(11, 6, 13, 2, '#7a5236')
    s.set(13, 1, '#8a6040')
    s.set(14, 2, '#8a6040')
    s.set(15, 2, '#3a2a1e')
    s.line(12, 0, 11, -1, '#c8b8a0')
    s.set(12, 1, '#6a4630')
    s.set(3, 6, '#e8e0d0') // the white of its tail
  })
}

/** A fox, trotting, its tail out. */
function fox() {
  return makeSprite(13, 7, (s) => {
    for (let x = 3; x <= 9; x += 1) for (let y = 2; y <= 4; y += 1) s.set(x, y, y === 4 ? '#e8d8c0' : '#c8602a')
    s.line(9, 1, 11, 2, '#c8602a')
    s.set(12, 3, '#2a1a10')
    s.set(10, 0, '#8a3a1a')
    for (const x of [4, 8]) s.line(x, 5, x, 6, '#2a1a10')
    s.line(0, 3, 2, 3, '#c8602a')
    s.set(0, 2, '#e8e0d0')
  })
}

/** A hare, sitting up, ears high. */
function hare() {
  return makeSprite(8, 9, (s) => {
    for (let y = 4; y <= 8; y += 1) for (let x = 1; x <= 5; x += 1) if (((x - 3) / 2.4) ** 2 + ((y - 6.5) / 2.4) ** 2 <= 1) s.set(x, y, '#8a7a62')
    s.line(4, 3, 4, 0, '#7a6a52')
    s.line(5, 3, 6, 0, '#7a6a52')
    s.set(5, 4, '#2a2018')
    s.set(1, 7, '#e8e0d0')
  })
}

/** An owl on a branch, watching. */
function owlPerched() {
  return makeSprite(9, 11, (s) => {
    s.line(0, 10, 8, 10, '#3a2c20')
    for (let y = 2; y <= 9; y += 1) for (let x = 2; x <= 6; x += 1) if (((x - 4) / 2.6) ** 2 + ((y - 5.5) / 4.2) ** 2 <= 1) s.set(x, y, y < 5 ? '#8a7258' : '#6a5440')
    s.set(3, 3, '#f0d060', true)
    s.set(5, 3, '#f0d060', true)
    s.set(2, 1, '#6a5440')
    s.set(6, 1, '#6a5440')
  })
}

/** A crow on the wing (two frames), and one settled on the ground. */
function crow(frame) {
  return makeSprite(11, 5, (s) => {
    s.line(3, 2, 7, 2, '#101014')
    s.line(4, 3, 7, 3, '#101014')
    s.set(8, 2, '#101014')
    s.set(9, 2, '#3a3a30')
    const up = frame === 0
    s.line(0, up ? 0 : 4, 4, 2, '#18181e')
    s.line(10, up ? 0 : 4, 6, 2, '#18181e')
  })
}
/**
 * A pale thing from the woods: tall, thin, no face, its arms too long. Self-lit, faintly, so it shows
 * in the dusk. frame: its stride. h, reach: how tall it is, and how far down its hands hang.
 */
function paleThing(frame, { h = 34, reach = 21 } = {}) {
  return makeSprite(11, h, (s) => {
    const core = '#eef1f6'
    const mid = '#c9d0dc'
    const edge = '#8f99ad'
    const hip = Math.round(h * 0.52)
    // the head: small and smooth, with nothing on it
    for (let y = 1; y <= 4; y += 1) for (let x = 4; x <= 6; x += 1) s.set(x, y, y === 1 || x !== 5 ? mid : core, true)
    s.set(5, 0, edge)
    s.set(5, 5, mid, true)
    // the body: narrow, a little wider at the shoulders
    for (let y = 6; y <= hip; y += 1) {
      const half = y < 9 ? 2 : 1
      for (let x = 5 - half; x <= 5 + half; x += 1) s.set(x, y, x === 5 ? core : mid, true)
    }
    // the arms, hanging too far
    const swing = frame ? 1 : 0
    s.line(3, 7, 1 + swing, reach, edge)
    s.line(7, 7, 9 - swing, reach, edge)
    s.set(1 + swing, reach + 1, edge)
    s.set(9 - swing, reach + 1, edge)
    // the legs, in stride
    s.line(4, hip, 4 - (frame ? 1 : 0), h - 1, mid, true)
    s.line(6, hip, 6 + (frame ? 0 : 1), h - 1, mid, true)
    // a faint haze about it
    for (let y = 3; y < h - 3; y += 3) {
      const side = (y + frame) % 2 ? 0 : 10
      if (!s.has(side, y)) s.set(side, y, edge)
    }
  })
}

/** One of the low, quick ones: on all fours, its back long, its head low and forward. */
function paleLow(frame) {
  return makeSprite(18, 8, (s) => {
    const core = '#eef1f6'
    const mid = '#c9d0dc'
    const edge = '#8f99ad'
    for (let y = 2; y <= 4; y += 1) for (let x = 14; x <= 16; x += 1) s.set(x, y, x === 15 && y === 3 ? core : mid, true)
    for (let x = 3; x <= 13; x += 1) {
      s.set(x, x < 6 ? 4 : 3, core, true)
      s.set(x, 4, mid, true)
    }
    const st = frame ? 1 : 0
    s.line(12, 4, 14 + st, 7, edge)
    s.line(11, 4, 10 - st, 7, edge)
    s.line(5, 4, 6 + st, 7, edge)
    s.line(4, 5, 2 - st, 7, edge)
  })
}

function crowSitting() {
  return makeSprite(7, 6, (s) => {
    for (let y = 1; y <= 4; y += 1) for (let x = 1; x <= 4; x += 1) s.set(x, y, '#101014')
    s.set(5, 1, '#101014')
    s.set(6, 1, '#3a3a30')
    s.set(0, 3, '#18181e')
    s.line(2, 5, 3, 5, '#2a2a2a')
  })
}

/** A small autumn leaf, floating. */
function leafSprite() {
  return makeSprite(5, 4, (s) => {
    s.line(0, 2, 4, 1, '#c86a2a')
    s.line(1, 1, 3, 3, '#a8502a')
    s.set(2, 2, '#e09040')
  })
}

/** A beaver lodge: a mound of mud and sticks. */
function lodge(rng) {
  return makeSprite(26, 12, (s) => {
    for (let y = 0; y < 12; y += 1) {
      for (let x = 0; x < 26; x += 1) if (((x - 13) / 13) ** 2 + ((y - 12) / 11) ** 2 <= 1) s.set(x, y, pick(P.wood, 0.1 + rng.next() * 0.5))
    }
    for (let i = 0; i < 14; i += 1) {
      const x = rng.range(2, 24)
      const y = rng.range(3, 11)
      s.line(x, y, x + rng.range(-4, 4), y + rng.range(-2, 2), pick(P.bark, rng.range(0.4, 1)))
    }
  })
}

/** A stump the beavers chewed to a point. */
function gnawedStump(rng) {
  return makeSprite(8, 10, (s) => {
    for (let y = 4; y < 10; y += 1) for (let x = 1; x <= 6; x += 1) s.set(x, y, pick(P.bark, 0.25 + ((x - 1) / 6) * 0.6 + (rng.next() - 0.5) * 0.1))
    s.line(2, 4, 3, 1, P.wood[3])
    s.line(5, 4, 4, 1, P.wood[2])
    s.set(3, 0, P.wood[3])
    s.set(4, 2, P.wood[3])
    s.set(3, 3, P.wood[2])
  })
}

/** A glacial erratic: a lone boulder as big as a cottage, split down one side, crusted with lichen. */
function erratic(rng) {
  return makeSprite(44, 28, (s) => {
    const inside = (x, y) => ((x - 22) / 21.5) ** 2 + ((y - 17) / 15) ** 2 <= 1 && y < 28 && !(y < 6 && Math.abs(x - 26) < 2)
    shadeShape(s, rng, P.stone.slice(0, 4), inside, { cx: 22, cy: 13, rx: 22, ry: 14, rimChance: 0.2, noise: 0.35 }) // darker: a fire burns right beside it
    s.line(26, 4, 24, 27, P.stone[0])
    s.line(27, 5, 25, 27, P.stone[1])
    for (let i = 0; i < 45; i += 1) {
      const x = rng.range(3, 41)
      const y = rng.range(3, 25)
      if (inside(Math.round(x), Math.round(y))) s.set(x, y, rng.next() < 0.6 ? '#9aa88c' : '#c8ccb0')
    }
  })
}

/** Marram grass on the dunes, bent by the wind. */
function marram(rng) {
  return makeSprite(12, 12, (s) => {
    const bend = rng.range(1.5, 3)
    for (let i = 0; i < 9; i += 1) {
      const x = 1 + i * 1.1
      s.line(x, 11, x + bend, rng.int(0, 5), pick(P.marram, rng.next()))
    }
  })
}

/** A brook dropping over a lip of rock: rock either side, a pale column of water, spray at its foot. */
function falls(rng) {
  return makeSprite(26, 44, (s) => {
    for (let y = 0; y < 44; y += 1) {
      for (let x = 0; x < 26; x += 1) {
        const side = x < 6 + Math.sin(y * 0.4) * 1.5 || x > 19 + Math.sin(y * 0.5) * 1.5
        if (side || y < 5) s.set(x, y, pick(P.stone, 0.15 + (x / 26) * 0.4 + (rng.next() - 0.5) * 0.25))
      }
    }
    for (let i = 0; i < 30; i += 1) s.set(rng.range(0, 25), rng.range(0, 43), pick(P.moss2, rng.next()))
    for (let x = 7; x <= 18; x += 1) {
      for (let y = 4; y < 40; y += 1) {
        const streak = (x * 7 + Math.floor(y / 3) * 3) % 5
        s.set(x, y, pick(P.falls, streak < 2 ? 0.05 : streak < 4 ? 0.35 : 0.7), streak < 2)
      }
    }
    for (let x = 4; x < 22; x += 1) for (let y = 39; y < 44; y += 1) if (rng.next() < 0.6) s.set(x, y, pick(P.falls, rng.range(0, 0.5)), rng.next() < 0.3)
  })
}

/** Milkweed stalks, their pods split, the silk spilling out. */
function milkweed(rng) {
  return makeSprite(12, 16, (s) => {
    for (let i = 0; i < 3; i += 1) {
      const x = 2 + i * 4 + rng.range(-1, 1)
      const top = rng.int(2, 5)
      s.line(x, 15, x + rng.range(-1, 1), top, pick(P.milkweed, rng.next()))
      const py = top + rng.int(2, 5)
      s.set(x + 1, py, P.milkweed[2])
      s.set(x + 1, py + 1, P.milkweed[1])
      s.set(x + 2, py - 1, P.silk, true)
      s.set(x + 3, py - 2, P.silk, true)
    }
  })
}

function goldenrod(rng) {
  return makeSprite(10, 14, (s) => {
    for (let i = 0; i < 4; i += 1) {
      const x = 1 + i * 2.4
      const top = rng.int(1, 4)
      s.line(x, 13, x + 0.5, top + 3, P.reed[1])
      for (let k = 0; k < 4; k += 1) s.set(x + 1 + rng.int(-1, 1), top + k, pick(P.goldenrod, rng.range(0.3, 1)))
    }
  })
}

function aster(rng) {
  return makeSprite(10, 7, (s) => {
    for (let i = 0; i < 7; i += 1) {
      const x = rng.range(1, 9)
      const y = rng.range(1, 4)
      s.line(x, 6, x, y + 1, P.reed[0])
      s.set(x, y, pick(P.aster, rng.next()))
      s.set(x + 1, y, P.goldenrod[3])
    }
  })
}

/** Fireweed, the first thing back after a fire, gone to seed at the top. */
function fireweed(rng) {
  return makeSprite(9, 16, (s) => {
    for (let i = 0; i < 3; i += 1) {
      const x = 1 + i * 3
      const top = rng.int(1, 5)
      s.line(x, 15, x, top + 4, P.reed[1])
      for (let k = 0; k < 5; k += 1) s.set(x + (k % 2), top + k, k < 2 ? P.silk : pick(P.fireweed, rng.range(0.3, 1)))
    }
  })
}

/** Low juniper on bare rock, wind-flattened, with dusky berries. */
function juniper(rng) {
  return makeSprite(20, 9, (s) => {
    const inside = blobs([[7, 6, 4], [12, 6, 4.5], [16, 7, 3], [4, 7, 3]])
    shadeShape(s, rng, P.juniper, (x, y) => inside(x, y) && y > 1, { cx: 12, cy: 5, rx: 10, ry: 4, rimChance: 0.35 })
    for (let i = 0; i < 6; i += 1) s.set(rng.range(3, 17), rng.range(3, 8), '#5a7aa0')
  })
}

/** A flat block of limestone, in layers, moss along its top. */
function ledge(rng) {
  return makeSprite(20, 9, (s) => {
    const lime = ['#3e4247', '#4b5056', '#5c626a', '#727a84']
    for (let y = 1; y < 9; y += 1) {
      for (let x = 0; x < 20; x += 1) {
        if (y < 3 && (x < 2 || x > 17)) continue
        s.set(x, y, pick(lime, 0.75 - Math.floor(y / 3) * 0.25 + (rng.next() - 0.5) * 0.2))
      }
    }
    for (let x = 0; x < 20; x += 1) if (rng.next() < 0.4) s.set(x, 1, pick(P.moss2, rng.next()))
  })
}

/** The mouth of a cave in the limestone, breathing cold air, ferns round its brow. */
function caveMouth(rng) {
  return makeSprite(32, 20, (s) => {
    const lime = ['#32353a', '#3e4247', '#4b5056', '#5c626a']
    for (let y = 0; y < 20; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        if (((x - 16) / 9) ** 2 + ((y - 20) / 13) ** 2 <= 1) s.set(x, y, '#030407')
        else if (((x - 16) / 16) ** 2 + ((y - 20) / 20) ** 2 <= 1) s.set(x, y, pick(lime, 0.3 + (x / 32) * 0.5 + (rng.next() - 0.5) * 0.3))
      }
    }
    for (let i = 0; i < 20; i += 1) s.set(rng.range(2, 30), rng.range(1, 10), pick(P.fernGreen, rng.next()))
  })
}

/** Fallen logs threaded with foxfire, glowing a faint cold green (two frames, the glow shifting). */
function foxfire(frame) {
  const rng = makeRng(`foxfire/${frame}`)
  return makeSprite(22, 10, (s) => {
    for (const [y0, x0, x1] of [[7, 0, 20], [4, 3, 21], [1, 6, 16]]) {
      for (let y = y0; y < y0 + 3; y += 1) for (let x = x0; x <= x1; x += 1) s.set(x, y, pick(P.bark, 0.2 + (y - y0) * 0.2 + (rng.next() - 0.5) * 0.2))
    }
    for (let i = 0; i < 34; i += 1) {
      const x = Math.round(rng.range(1, 20))
      const y = Math.round(rng.range(1, 9))
      if (s.has(x, y)) s.set(x, y, pick(P.foxfire, rng.next()), true)
    }
  })
}

/** One fallen log with foxfire in its cracks. */
function foxLog(rng) {
  const plain = log(rng)
  return makeSprite(plain.w, plain.h, (s) => {
    copyInto(s, plain)
    for (let i = 0; i < 10; i += 1) s.set(rng.range(1, 20), rng.range(2, 6), pick(P.foxfire, rng.next()), true)
  })
}

/** A great charred stump, still glowing red in its cracks (two frames). */
function stumpFire(frame) {
  const rng = makeRng(`stumpfire/${frame}`)
  return makeSprite(16, 14, (s) => {
    for (let y = 3; y < 14; y += 1) {
      for (let x = 1; x <= 14; x += 1) {
        if (y < 5 && (x < 3 || x > 12)) continue
        s.set(x, y, pick(P.charred, 0.2 + ((x - 1) / 14) * 0.6 + (rng.next() - 0.5) * 0.3))
      }
    }
    for (let x = 3; x <= 12; x += 2) s.line(x, 3, x + rng.int(-1, 1), rng.int(0, 2), P.charred[2])
    const cracks = makeRng('stumpfire/cracks') // the same cracks in both frames; only the glow changes
    for (let i = 0; i < 3; i += 1) {
      let x = cracks.range(3, 12)
      for (let y = 5; y < 13; y += 1) {
        x += cracks.range(-0.8, 0.8)
        if (cracks.next() < 0.75) s.set(x, y, pick(P.ember, frame ? rng.range(0.35, 1) : rng.range(0.5, 1)), true) // mostly deep red, a smoulder
      }
    }
  })
}

// ---------------------------------------------------------------- atlas

/** Build every sprite and pack them: {canvas, cells: {name: {u0, v0, u1, v1, w, h}}}. */
export function buildAtlas(seed = 'twilight') {
  const rng = makeRng(`${seed}/sprites`)
  const r = (name) => rng.fork(name)
  const sprites = {
    // evergreens stay green
    pine_0: pine(r('p0')),
    pine_1: pine(r('p1')),
    pine_2: pine(r('p2')),
    // broadleaves have turned
    oak_0: oak(r('o0'), P.rust),
    oak_1: oak(r('o1'), P.amber),
    oak_2: oak(r('o2'), P.crimson),
    maple_0: maple(r('ma0'), P.crimson),
    maple_1: maple(r('ma1'), P.rust),
    birch_0: birch(r('b0'), P.gold),
    birch_1: birch(r('b1'), P.amber),
    // ...or stand bare
    bare_0: bareTree(r('ba0')),
    bare_1: bareTree(r('ba1')),
    bare_2: bareTree(r('ba2')),
    dead_0: deadTree(r('d0')),
    dead_1: deadTree(r('d1')),
    pole: pole(r('pole')),
    elder: giantTree(r('elder'), P.gold, { w: 48, h: 76, lanterns: 7 }),
    yew: giantTree(r('yew'), P.yew, { w: 40, h: 66 }),
    // undergrowth
    bracken_0: fern(r('k0'), P.bracken),
    bracken_1: fern(r('k1'), P.bracken, { w: 16, h: 9, fronds: 9 }),
    fern_0: fern(r('f0')),
    fern_1: fern(r('f1')),
    fern_big: fern(r('fb'), P.fernGreen, { w: 22, h: 13, fronds: 13 }),
    bush_0: bush(r('bu0'), P.rust),
    bush_1: bush(r('bu1'), P.amber),
    boulder_0: boulder(r('bo0')),
    boulder_1: boulder(r('bo1')),
    deer: deer(),
    fox: fox(),
    hare: hare(),
    owl_perched: owlPerched(),
    crow_0: crow(0),
    crow_1: crow(1),
    crow_sit: crowSitting(),
    pale_0: paleThing(0),
    pale_1: paleThing(1),
    pale_tall_0: paleThing(0, { h: 52, reach: 40 }),
    pale_tall_1: paleThing(1, { h: 52, reach: 40 }),
    pale_low_0: paleLow(0),
    pale_low_1: paleLow(1),
    leaf_small: leafSprite(),
    stone_0: standingStone(r('s0')),
    stone_1: standingStone(r('s1')),
    stone_2: standingStone(r('s2')),
    megalith_0: standingStone(r('mg0'), { w: 11, h: 28 }),
    megalith_1: standingStone(r('mg1'), { w: 10, h: 25 }),
    cairn: cairn(r('cairn')),
    roots: roots(r('roots')),
    bramble_tall: brambleTall(r('bt')),
    hooded: hooded(r('hood')),
    lantern_hang: lanternHang(),
    lantern_ground: lanternGround(),
    mist: mist(r('mist')),
    whitefire_0: campfire(0, P.whitefire, 'white'),
    whitefire_1: campfire(1, P.whitefire, 'white'),
    bluefire_0: campfire(0, P.bluefire, 'blue'),
    bluefire_1: campfire(1, P.bluefire, 'blue'),
    mushroom: mushroom(r('m')),
    flower: glowFlower(),
    bramble_0: bramble(r('br0')),
    bramble_1: bramble(r('br1')),
    reeds_0: reeds(r('re0')),
    reeds_1: reeds(r('re1')),
    hollow: hollowOak(r('h')),
    shrine: shrine(),
    well: well(),
    log: log(r('l')),
    campfire_0: campfire(0),
    campfire_1: campfire(1),
    lantern: lanternPost(),
    veil: veil(r('v')),
    spirit: spirit(),
    // minor places
    arch: arch(r('arch')),
    chimney: chimney(r('chimney')),
    grave_0: grave(r('g0'), false),
    grave_1: grave(r('g1'), true),
    signpost: signpost(),
    bench: bench(r('bench')),
    belltree: bellTree(r('bell')),
    ribbontree: ribbonTree(r('ribbons')),
    owltree: owlTree(r('owl')),
    scarecrow: scarecrow(r('scarecrow')),
    stumplantern: stumpLantern(),
    boat_side: boatSide(r('boat')),
    boat_end: boatEnd(r('boat-end')),
    // the pool's clearings (clearing_10 on)
    tamarack_0: tamarack(r('ta0')),
    tamarack_1: tamarack(r('ta1')),
    cedar_0: cedarTree(r('ce0')),
    cedar_1: cedarTree(r('ce1')),
    hemlock_0: hemlock(r('he0')),
    hemlock_1: hemlock(r('he1')),
    beech_0: beech(r('be0')),
    beech_1: beech(r('be1')),
    snag_0: snag(r('sn0'), P.silver, { roots: true }),
    snag_1: snag(r('sn1'), P.silver),
    burnt_0: snag(r('bn0'), P.charred),
    burnt_1: snag(r('bn1'), P.charred),
    jackpine: jackpine(r('jp')),
    heron: heron(),
    lodge: lodge(r('lodge')),
    stump: gnawedStump(r('stump')),
    erratic: erratic(r('erratic')),
    marram: marram(r('marram')),
    falls: falls(r('falls')),
    milkweed: milkweed(r('milk')),
    goldenrod: goldenrod(r('gold')),
    aster: aster(r('aster')),
    fireweed: fireweed(r('fw')),
    juniper: juniper(r('jun')),
    ledge: ledge(r('ledge')),
    cave: caveMouth(r('cave')),
    foxlog: foxLog(r('foxlog')),
    foxfire_0: foxfire(0),
    foxfire_1: foxfire(1),
    stumpfire_0: stumpFire(0),
    stumpfire_1: stumpFire(1),
    hearthstone_0: hearthStone(r('hs0')),
    hearthstone_1: hearthStone(r('hs1')),
  }

  return packAtlas(sprites)
}

/** Pack sprites ({name: {w, h, data}}) into one canvas: {canvas, cells: {name: {u0, v0, u1, v1, w, h}}}. */
export function packAtlas(sprites, W = 512) {
  const placed = {}
  let x = 1
  let y = 1
  let rowH = 0
  for (const [name, sp] of Object.entries(sprites)) {
    if (x + sp.w + 1 > W) {
      x = 1
      y += rowH + 2
      rowH = 0
    }
    placed[name] = { x, y, sp }
    x += sp.w + 2
    rowH = Math.max(rowH, sp.h)
  }
  const H = 2 ** Math.ceil(Math.log2(y + rowH + 2))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const cells = {}
  for (const [name, { x: px, y: py, sp }] of Object.entries(placed)) {
    ctx.putImageData(new ImageData(sp.data, sp.w, sp.h), px, py)
    cells[name] = { u0: px / W, v0: py / H, u1: (px + sp.w) / W, v1: (py + sp.h) / H, w: sp.w, h: sp.h }
  }
  return { canvas, cells }
}

// ---------------------------------------------------------------- sky

/**
 * The far horizon, all the way round, as a white mask (alpha = silhouette), drawn on a ring and
 * tinted to the air's colour. Mostly open water: a long, low line of mainland across part of it,
 * and a few far-off islands with ragged tree tops. Silhouettes stand on the horizon line.
 */
export function paintTreeline(seed = 'twilight') {
  const rng = makeRng(`${seed}/treeline`)
  const W = 1024
  const H = 48
  const HORIZON = 39 // the row where sky meets water, at the ring's distance
  const heights = new Float32Array(W)
  // the mainland: a long low shore with a treeline along it
  const start = rng.int(0, W - 1)
  const length = rng.int(Math.round(W * 0.25), Math.round(W * 0.4))
  let hill = 2
  for (let i = 0; i < length; i += 1) {
    const ends = Math.min(1, i / 40, (length - i) / 40) // it rises out of the water and sinks back
    hill = Math.max(1, Math.min(6, hill + rng.range(-0.35, 0.35)))
    const trees = rng.range(0.5, 2.2) + ((i * 7) % 11 < 2 ? rng.range(1, 2.5) : 0)
    heights[(start + i) % W] = (hill + trees) * ends
  }
  // islands, scattered round the rest of the horizon
  for (let k = 0; k < 5; k += 1) {
    const c = (start + length + rng.int(30, W - length - 30)) % W
    const half = rng.int(6, 28)
    const tall = rng.range(2, 5.5)
    for (let i = -half; i <= half; i += 1) {
      const shape = Math.cos((i / half) * (Math.PI / 2))
      const h = tall * shape ** 0.6 + (shape > 0.4 ? rng.range(0, 1.6) : 0)
      const x = (c + i + W) % W
      heights[x] = Math.max(heights[x], h)
    }
  }
  const s = makeSprite(W, H, ({ set }) => {
    for (let x = 0; x < W; x += 1) {
      for (let y = Math.round(HORIZON - heights[x]); y <= HORIZON; y += 1) if (heights[x] > 0.4) set(x, y, y > HORIZON - 2 ? '#9aa0b8' : '#ffffff')
    }
  })
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.getContext('2d').putImageData(new ImageData(s.data, W, H), 0, 0)
  return canvas
}
