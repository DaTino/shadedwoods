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

function makeSprite(w, h, draw) {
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

const pick = (pal, t) => pal[Math.max(0, Math.min(pal.length - 1, Math.floor(t * pal.length)))]

/**
 * Fill a shape given by inside(x, y), shaded by a light from the upper right, with dithered
 * noise and a moonlit rim on its lit edge.
 */
function shadeShape(s, rng, pal, inside, { cx, cy, rx, ry, rim = P.rim, rimChance = 0.55, noise = 0.28 }) {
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

const blobs = (list) => (x, y) => list.some(([bx, by, r]) => (x - bx) ** 2 + (y - by) ** 2 <= r * r)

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
  }

  const W = 512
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
 * Distant hills and a jagged treeline, all the way round, as a white mask (alpha = silhouette).
 * Drawn on a ring at the horizon and tinted to the air's colour, so the world has a far edge.
 */
export function paintTreeline(seed = 'twilight') {
  const rng = makeRng(`${seed}/treeline`)
  const W = 1024
  const H = 48
  const s = makeSprite(W, H, ({ set }) => {
    let hill = 30
    for (let x = 0; x < W; x += 1) {
      hill = Math.max(20, Math.min(40, hill + rng.range(-0.8, 0.8)))
      for (let y = Math.floor(hill); y < H; y += 1) set(x, y, '#9aa0b8')
    }
    let crown = 10
    for (let x = 0; x < W; x += 1) {
      crown = Math.max(4, Math.min(16, crown + rng.range(-1.2, 1.2)))
      const spike = (x * 7) % 13 < 2 ? rng.range(2, 6) : 0 // the odd taller pine
      for (let y = Math.floor(H - crown - spike - 8); y < H; y += 1) set(x, y, '#ffffff')
    }
  })
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.getContext('2d').putImageData(new ImageData(s.data, W, H), 0, 0)
  return canvas
}
