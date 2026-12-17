/**
 * The Far Bluff's pixel art, in its season: white pines and red cedars, oaks and redbuds, buff
 * sandstone, the cliff face and the falls in the canyon, the valley floor far below, the far bluffs
 * along the horizon, and the things there are to find. Drawn like the woods (the same painter, lit
 * by the same light), but in daylight colours: the light over there is often day.
 */
import { BLUFF, FINDS } from './beyond.js'
import { makeRng } from './map/rng.js'
import { arch, blobs, GLOW_ALPHA, makeSprite, packAtlas, pick, shadeShape } from './sprites.js'

// authored for the woods' light: day multiplies them by about 1.45, a moonlit night by about 0.7
const SAND = ['#4a3e2e', '#5e4e38', '#746246', '#8a7656', '#a08c68']
const BARK = ['#2a2018', '#3a2e22', '#4a3c2c', '#5a4a36']
const PINE = ['#122824', '#1a362e', '#24463a', '#305646']
const CEDAR = { green: ['#16261a', '#1e3222', '#283e2a', '#344c32'], bronze: ['#2a2a1a', '#3a3622', '#4a442a', '#5a5232'] }
const SNOW = ['#8890a2', '#9aa2b4', '#aab2c4', '#bcc4d4']
const SUN_RIM = '#d8c890'

export const SEASONS = {
  spring: { leaf: ['#2a4a26', '#36602e', '#4a7a3a', '#64944a'], grass: ['#2c4626', '#36522c', '#425e32', '#506c3a'], redbud: 'blossom', thin: 0.32 },
  summer: { leaf: ['#1c361c', '#264824', '#30582c', '#3e6a36'], grass: ['#283e20', '#304a26', '#3a562c', '#466234'], redbud: 'green', thin: 0.04 },
  autumn: { leaf: ['#5a2a1a', '#7a3a1e', '#9a5a24', '#b07a30'], grass: ['#3e3424', '#4a3e28', '#58492e', '#665634'], redbud: 'yellow', thin: 0.22 },
  winter: { leaf: null, grass: SNOW, redbud: 'bare', thin: 1 },
}
const BLOSSOM = ['#7a2a5a', '#9a3a74', '#b8508e', '#d070a8']
const YELLOW = ['#6a5a1a', '#8a7422', '#a88c2a', '#c4a834']

/** Snow along every top edge (and a little below): winter. */
function snowOn(sp, rng, { chance = 0.85, under = 0.35 } = {}) {
  const { w, h, data } = sp
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 0
  const put = (x, y, c) => {
    const i = (y * w + x) * 4
    const v = parseInt(c.slice(1), 16)
    data[i] = (v >> 16) & 255
    data[i + 1] = (v >> 8) & 255
    data[i + 2] = v & 255
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!solid(x, y) || data[(y * w + x) * 4 + 3] !== 255) continue
      if (!solid(x, y - 1) && rng.next() < chance) put(x, y, pick(SNOW, rng.range(0.5, 1)))
      else if (!solid(x, y - 2) && solid(x, y - 1) && rng.next() < under) put(x, y, pick(SNOW, rng.range(0.3, 0.8)))
    }
  }
  return sp
}

// ---- trees ----

/** The white pine: layered, flat sprays of soft needles, held out level. */
function whitePine(rng, season) {
  const sp = makeSprite(30, 54, (s) => {
    for (let y = 8; y < 54; y += 1) {
      s.set(14, y, BARK[1])
      s.set(15, y, BARK[2])
    }
    const list = []
    for (let t = 0; t < 6; t += 1) {
      const y = 6 + t * 7 + rng.range(-1, 1)
      const reach = 3 + t * 1.6 + rng.range(-1, 1.5)
      const side = rng.next() < 0.5 ? -1 : 1
      list.push([15 + side * reach * 0.4, y, 2.6], [15 - side * reach, y + 1, 2.2], [15 + side * reach, y + 0.5, 2.4])
    }
    shadeShape(s, rng, PINE, (x, y) => blobs(list)(x, y) && y < 46 && rng.next() > 0.06, { cx: 15, cy: 24, rx: 12, ry: 22, rim: SUN_RIM, rimChance: 0.25 })
  })
  return season === 'winter' ? snowOn(sp, rng) : sp
}

/** The red cedar: narrow, dense, clinging on at the edge; bronzed by the cold. */
function redCedar(rng, season) {
  const sp = makeSprite(16, 36, (s) => {
    const lean = rng.range(-0.15, 0.15)
    for (let y = 26; y < 36; y += 1) {
      s.set(7 + (36 - y) * lean, y, BARK[2])
      s.set(8 + (36 - y) * lean, y, BARK[3])
    }
    const list = []
    for (let i = 0; i < 9; i += 1) {
      const y = 3 + (i / 8) * 24
      list.push([8 + (36 - y) * lean + rng.range(-1.5, 1.5), y, 1.6 + (i / 8) * 3.2])
    }
    shadeShape(s, rng, season === 'winter' ? CEDAR.bronze : CEDAR.green, blobs(list), { cx: 8, cy: 15, rx: 7, ry: 14, rim: SUN_RIM, rimChance: 0.2 })
  })
  return season === 'winter' ? snowOn(sp, rng, { chance: 0.6 }) : sp
}

function limbs(s, rng, cx, from, len, depth = 4) {
  const branch = (x, y, angle, l, d) => {
    const x1 = x + Math.cos(angle) * l
    const y1 = y - Math.sin(angle) * l
    s.line(x, y, x1, y1, d < 2 ? BARK[2] : BARK[1])
    if (d < depth) {
      const kids = d < 2 ? 2 : rng.int(1, 2)
      for (let k = 0; k < kids; k += 1) branch(x1, y1, angle + rng.range(-0.7, 0.7), l * rng.range(0.55, 0.72), d + 1)
    }
  }
  branch(cx, from, Math.PI / 2 + rng.range(-0.15, 0.15), len, 0)
  for (let i = 0; i < 3; i += 1) {
    const side = i % 2 ? 1 : -1
    branch(cx, from + rng.range(2, 9), Math.PI / 2 - side * rng.range(0.5, 1), len * 0.85, 1)
  }
}

/** A bur oak: broad, its leaves of the season; bare (and snowed on) in winter. */
function burOak(rng, season) {
  const S = SEASONS[season]
  const sp = makeSprite(34, 42, (s) => {
    for (let y = 20; y < 42; y += 1) {
      s.set(16, y, BARK[1])
      s.set(17, y, BARK[2])
      if (y > 36) s.set(15, y, BARK[0])
    }
    if (!S.leaf) {
      limbs(s, rng, 16.5, 21, 8)
      return
    }
    s.line(17, 26, 24, 17, BARK[2])
    s.line(16, 27, 9, 18, BARK[1])
    const list = [[17, 13, 9.5]]
    for (let i = 0; i < 7; i += 1) list.push([rng.range(7, 27), rng.range(5, 21), rng.range(4, 7)])
    shadeShape(s, rng, S.leaf, (x, y) => blobs(list)(x, y) && rng.next() > S.thin, { cx: 17, cy: 13, rx: 14, ry: 12, rim: SUN_RIM, rimChance: 0.3 })
    if (season === 'spring') for (let i = 0; i < 10; i += 1) s.set(rng.range(6, 28), rng.range(6, 22), '#8a9a3a') // catkins
  })
  return season === 'winter' ? snowOn(sp, rng, { chance: 0.7 }) : sp
}

/** A redbud: low and spreading; pink blossom on bare twigs in spring, green hearts, then yellow. */
function redbud(rng, season) {
  const look = SEASONS[season].redbud
  const sp = makeSprite(26, 26, (s) => {
    for (let y = 14; y < 26; y += 1) {
      s.set(12, y, BARK[1])
      s.set(13, y, BARK[2])
    }
    limbs(s, rng, 12.5, 15, 5, 3)
    if (look === 'bare') return
    const list = []
    for (let i = 0; i < 8; i += 1) list.push([rng.range(3, 23), rng.range(3, 15), rng.range(2.2, 4)])
    const pal = look === 'blossom' ? BLOSSOM : look === 'yellow' ? YELLOW : SEASONS.summer.leaf
    shadeShape(s, rng, pal, (x, y) => blobs(list)(x, y) && rng.next() > (look === 'blossom' ? 0.45 : 0.15), { cx: 13, cy: 9, rx: 11, ry: 8, rim: look === 'blossom' ? '#f0a8d0' : SUN_RIM, rimChance: 0.3 })
  })
  return season === 'winter' ? snowOn(sp, rng, { chance: 0.6 }) : sp
}

/** Buff sandstone, rounded by the weather, moss on it in the green months. */
function sandstone(rng, season, w = 18, h = 11) {
  const sp = makeSprite(w, h, (s) => {
    const inside = (x, y) => ((x - w / 2 + 0.5) / (w / 2)) ** 2 + ((y - h * 0.62) / (h * 0.62)) ** 2 <= 1 && y < h
    shadeShape(s, rng, SAND, inside, { cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2, rim: SUN_RIM, rimChance: 0.4, noise: 0.22 })
    for (let y = 3; y < h; y += 3) for (let x = 0; x < w; x += 1) if (inside(x, y) && rng.next() < 0.7) s.set(x, y, SAND[1]) // its bedding
    if (season === 'spring' || season === 'summer') for (let x = 2; x < w - 2; x += 1) if (rng.next() < 0.4) s.set(x, x % 3 === 0 ? 2 : 1, pick(SEASONS[season].grass, rng.next()))
  })
  return season === 'winter' ? snowOn(sp, rng, { chance: 0.95, under: 0.6 }) : sp
}

/** Grass and what grows in it: spring flowers, summer grass, autumn's rusty bracken, winter's dry stalks. */
function tuft(rng, season) {
  return makeSprite(10, 7, (s) => {
    const S = SEASONS[season]
    for (let k = 0; k < 7; k += 1) {
      const x = rng.range(1, 9)
      const tall = rng.range(3, 6.5)
      const c = season === 'winter' ? pick(['#5a4e3a', '#6a5c44'], rng.next()) : season === 'autumn' ? pick(['#6a3a1e', '#8a4e24', '#9a6a2a'], rng.next()) : pick(S.grass, rng.range(0.3, 1))
      s.line(x, 6, x + rng.range(-1.5, 1.5), 6 - tall, c)
    }
    if (season === 'spring') for (let k = 0; k < 3; k += 1) s.set(rng.range(1, 9), rng.range(1, 3), pick(['#d8d0f0', '#b8a0e8', '#f0e8c0'], rng.next()))
    if (season === 'summer') for (let k = 0; k < 2; k += 1) s.set(rng.range(1, 9), rng.range(0, 2), pick(['#e8c030', '#e8e0d0'], rng.next()))
    if (season === 'winter') for (let k = 0; k < 4; k += 1) s.set(rng.range(1, 9), rng.range(2, 6), SNOW[3])
  })
}

/** The falls at the canyon's head: a spring torrent, a summer thread, near dry in autumn, ice in winter. */
function falls(rng, season) {
  return makeSprite(12, 120, (s) => {
    const flow = { spring: 5, summer: 2, autumn: 1, winter: 4 }[season]
    for (let y = 0; y < 120; y += 1) {
      const sway = Math.sin(y * 0.11) * 0.8
      for (let k = 0; k < flow; k += 1) {
        const x = 6 - flow / 2 + k + sway + (season === 'winter' ? Math.sin(y * 0.4 + k) * 0.8 : 0)
        if (season === 'winter') s.set(x, y, pick(['#7890b0', '#98b0d0', '#c0d4ec', '#e0ecf8'], rng.next()))
        else if (rng.next() < 0.85) s.set(x, y, pick(['#486888', '#6a8cac', '#a8c4dc', '#e0ecf4'], rng.next()), rng.next() < 0.15)
      }
    }
    // the plunge pool's spray (or the ice cone) at the foot
    for (let y = 108; y < 120; y += 1) for (let x = 0; x < 12; x += 1) if (Math.abs(x - 6) < (y - 106) * 0.5 && rng.next() < 0.5) s.set(x, y, season === 'winter' ? '#c8dcf0' : '#8aa8c4')
  })
}

// ---- finds ----

function findSprite(kind, rng) {
  const f = FINDS[kind]
  return makeSprite(9, 9, (s) => {
    const c = f.color
    const glow = kind === 'firefly' || kind === 'luna' || kind === 'frost'
    switch (kind) {
      case 'bloodroot':
      case 'columbine':
        s.line(4, 8, 4, 4, '#3a5a2a')
        for (const [x, y] of [[3, 3], [5, 3], [4, 2], [4, 4], [3, 4], [5, 4]]) s.set(x, y, c)
        s.set(4, 3, kind === 'bloodroot' ? '#e8c030' : '#f0d040')
        break
      case 'redbud':
        s.line(1, 7, 7, 3, BARK[2])
        for (let k = 0; k < 7; k += 1) s.set(rng.range(1, 8), rng.range(2, 7), pick(BLOSSOM, rng.range(0.4, 1)))
        break
      case 'morel':
        s.line(4, 8, 4, 6, '#d8c8a0')
        for (let y = 1; y < 6; y += 1) for (let x = 3; x < 6; x += 1) s.set(x, y, (x + y) % 2 ? c : '#7a6040')
        break
      case 'luna':
        for (const [x, y] of [[2, 3], [3, 3], [5, 3], [6, 3], [2, 4], [3, 4], [5, 4], [6, 4], [3, 6], [5, 6], [3, 7], [5, 7]]) s.set(x, y, c, true)
        s.line(4, 2, 4, 6, '#e8f0d0', true)
        break
      case 'jayfeather':
      case 'owlfeather':
      case 'eaglefeather':
        s.line(1, 8, 7, 1, '#d8d0c0')
        for (let k = 1; k < 7; k += 1) {
          s.set(1 + k, 7 - k, k % 2 ? c : kind === 'jayfeather' ? '#1a1a2a' : '#e8e0d0')
          s.set(2 + k, 8 - k, c)
        }
        break
      case 'strawberries':
      case 'cedarberries':
      case 'bittersweet':
        for (const [x, y] of [[3, 5], [5, 5], [4, 6], [6, 6], [2, 6]]) s.set(x, y, c)
        s.set(4, 4, '#3a6a2a')
        break
      case 'firefly':
        s.set(4, 4, '#2a2a20')
        s.set(4, 5, c, true)
        s.set(4, 6, c, true)
        s.set(3, 5, '#fffad0', true)
        break
      case 'sumac':
        for (let k = 0; k < 6; k += 1) {
          s.set(2 + k, 7 - k, c)
          s.set(1 + k, 6 - k, '#a81e22')
          s.set(3 + k, 6 - k, '#e03a2a')
        }
        break
      case 'acorn':
        for (let x = 3; x < 7; x += 1) s.set(x, 3, '#6a5a3a')
        for (let y = 4; y < 7; y += 1) for (let x = 3; x < 6; x += 1) s.set(x + (y === 6 ? 0.5 : 0), y, c)
        break
      case 'icicle':
        for (let y = 0; y < 9; y += 1) for (let x = 4 - Math.max(0, 2 - y * 0.25); x <= 4 + Math.max(0, 2 - y * 0.25); x += 1) s.set(x, y, y % 3 ? c : '#f4faff')
        break
      case 'frost':
        s.line(1, 7, 7, 2, '#5a4a36')
        for (let k = 0; k < 9; k += 1) s.set(rng.range(1, 8), rng.range(1, 7), c, true)
        break
      default:
        s.set(4, 4, c, glow)
    }
  })
}

/** A glint, to catch the eye toward the find. */
function glint() {
  return makeSprite(5, 5, (s) => {
    s.set(2, 0, '#ffffff', true)
    s.set(2, 4, '#ffffff', true)
    s.set(0, 2, '#ffffff', true)
    s.set(4, 2, '#ffffff', true)
    s.set(2, 2, '#fffbe0', true)
  })
}

/** All the bluff's sprites, in its season: {canvas, cells}. */
export function buildBluffAtlas(seed, season) {
  const rng = makeRng(`${seed}/bluff-sprites/${season}`)
  const r = (name) => rng.fork(name)
  const sprites = {
    pine_0: whitePine(r('p0'), season),
    pine_1: whitePine(r('p1'), season),
    cedar_0: redCedar(r('c0'), season),
    cedar_1: redCedar(r('c1'), season),
    oak_0: burOak(r('o0'), season),
    oak_1: burOak(r('o1'), season),
    redbud_0: redbud(r('r0'), season),
    redbud_1: redbud(r('r1'), season),
    rock_0: sandstone(r('s0'), season),
    rock_1: sandstone(r('s1'), season, 14, 9),
    rock_2: sandstone(r('s2'), season, 22, 12),
    tuft_0: tuft(r('t0'), season),
    tuft_1: tuft(r('t1'), season),
    falls: falls(r('falls'), season),
    glint: glint(),
  }
  for (const kind of Object.keys(FINDS)) sprites[`find_${kind}`] = findSprite(kind, r(kind))
  return packAtlas(sprites)
}

// ---- the stone, the ground, the face, the valley, the horizon ----

/** The gate's stone, as a texture (on the bluff, with snow on it in winter). */
export function archCanvas(seed, season = null) {
  const sp = arch(makeRng(`${seed}/sprites`).fork('arch'))
  if (season === 'winter') snowOn(sp, makeRng(`${seed}/arch-snow`), { chance: 0.9, under: 0.4 })
  return toCanvas(sp)
}

function toCanvas(sp) {
  const c = document.createElement('canvas')
  c.width = sp.w
  c.height = sp.h
  c.getContext('2d').putImageData(new ImageData(sp.data, sp.w, sp.h), 0, 0)
  return c
}

function paintPixels(w, h, fn) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  const img = g.createImageData(w, h)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const hex = fn(x, y)
      if (!hex) continue
      const v = parseInt(hex.slice(1), 16)
      const i = (y * w + x) * 4
      img.data[i] = (v >> 16) & 255
      img.data[i + 1] = (v >> 8) & 255
      img.data[i + 2] = v & 255
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

/** The bluff's ground, seen from above: {canvas, x0, z0, w, d} (world units; 4 pixels to the unit). */
export function paintBluffGround(bluff, season) {
  const rng = makeRng(`${bluff.seed}/bluff-ground/${season}`)
  const x0 = -BLUFF.half - 6
  const z0 = BLUFF.thicket - BLUFF.reach - 6
  const w = BLUFF.half * 2 + 12
  const d = BLUFF.reach + 14
  const S = SEASONS[season]
  const PX = 4
  const under = (x, z, kind, r) => bluff.trees.some((t) => t.kind === kind && Math.hypot(t.x - x, t.z - z) < r)
  const canvas = paintPixels(w * PX, d * PX, (px, py) => {
    const x = x0 + px / PX
    const z = z0 + py / PX
    const n = rng.next()
    const rim = bluff.rimDist(x, z)
    // the worn way from the gate out to the tip, and the bare stone along the rim
    const path = z < 0 && Math.abs(x + Math.sin(z * 0.15) * 1.2) < 0.9 + (z < -BLUFF.reach + 14 ? 3 : 0)
    if ((rim < 1.4 && n < 0.8 - rim * 0.4) || (path && n < 0.75)) return season === 'winter' && rim > 0.6 && n < 0.5 ? pick(SNOW, n) : pick(SAND, 0.3 + n * 0.6)
    if (season === 'winter') return under(x, z, 'pine', 2.4) ? pick(['#2a2a22', '#3a3428'], n) : pick(SNOW, 0.2 + n * 0.8)
    if (under(x, z, 'pine', 2.6)) return pick(['#3a2e22', '#4a3a28', '#5a4630'], n) // needles
    if (season === 'autumn' && under(x, z, 'oak', 3.2) && n < 0.7) return pick(['#5a2a1a', '#7a3a1e', '#9a5a24'], rng.next())
    if (season === 'spring' && under(x, z, 'redbud', 2.4) && n < 0.4) return pick(BLOSSOM, rng.next()) // fallen petals
    return pick(S.grass, n * 0.9 + (Math.sin(x * 0.8) * Math.sin(z * 0.7) > 0.4 ? 0.1 : 0))
  })
  return { canvas, x0, z0, w, d }
}

/** The sandstone face, a tile to repeat: bedding, cross-bedding, cracks, stains; ferns in the green months, icicles in winter. */
export function paintCliffFace(seed, season) {
  const rng = makeRng(`${seed}/face/${season}`)
  const W = 64
  const Hh = 128
  const bands = Array.from({ length: 12 }, () => rng.range(0, Hh))
  const cracks = Array.from({ length: 4 }, () => rng.range(0, W))
  return paintPixels(W, Hh, (x, y) => {
    const n = rng.next()
    if (bands.some((b) => Math.abs(y - b) < 0.6)) return SAND[0]
    if (cracks.some((c) => Math.abs(x - c - Math.sin(y * 0.2) * 2) < 0.7)) return '#2e261c'
    if (season === 'winter' && bands.some((b) => y > b && y - b < 6 - Math.abs(Math.sin(x * 1.7)) * 6)) return pick(['#a8bcd8', '#c8d8ec', '#e4eef8'], n) // icicles
    if ((season === 'spring' || season === 'summer') && bands.some((b) => y < b && b - y < 2) && n < 0.35) return pick(SEASONS[season].grass, rng.next()) // ferns on the ledges
    const stain = Math.sin(x * 0.6) * Math.sin(y * 0.05) > 0.7
    const cross = (x + y * 0.6) % 9 < 0.8 && (Math.floor(y / 16) % 2 === 0)
    return stain ? SAND[1] : cross ? SAND[1] : pick(SAND, 0.25 + n * 0.55 + (y / Hh) * 0.1)
  })
}

/** The valley floor, far below: {canvas, x0, z0, size}. A river across it, wooded islands, floodplain woods. */
export function paintValley(seed, season) {
  const rng = makeRng(`${seed}/valley/${season}`)
  const size = 1400
  const x0 = -700
  const z0 = -1100
  const PX = 512 / size
  const S = SEASONS[season]
  const wood = season === 'winter' ? ['#3a3430', '#4a4038', '#5e5448', '#8890a2'] : S.leaf
  const water = { spring: ['#3a3a2e', '#4a4a38'], summer: ['#1e3a44', '#2a4a54'], autumn: ['#2a3a44', '#3a4a54'], winter: ['#7a8698', '#98a4b4'] }[season]
  const channel = season === 'winter' ? ['#1e2a38', '#2a3848'] : water
  const islands = Array.from({ length: 6 }, () => [rng.range(-500, 500), rng.range(-260, -200), rng.range(14, 38), rng.range(5, 10)])
  const canvas = paintPixels(512, 512, (px, py) => {
    const x = x0 + px / PX
    const z = z0 + py / PX
    const n = rng.next()
    const mid = -230 + Math.sin(x * 0.004) * 40 + Math.sin(x * 0.011 + 1) * 14 // the river's line
    const half = 46 + Math.sin(x * 0.007) * 10
    const island = islands.some(([ix, iz, rx, rz]) => ((x - ix) / rx) ** 2 + ((z - mid + (iz + 230)) / rz) ** 2 < 1)
    if (Math.abs(z - mid) < half && !island) {
      if (Math.abs(z - mid) > half - 3 && n < 0.6) return pick(SAND, 0.6 + n * 0.4) // sandbars, the banks
      return season === 'winter' && Math.abs(z - mid - Math.sin(x * 0.02) * 8) < 6 ? pick(channel, n) : pick(water, n)
    }
    const canopy = Math.sin(x * 0.09 + z * 0.05) * Math.sin(z * 0.08 - x * 0.03)
    return pick(wood, 0.15 + n * 0.5 + canopy * 0.3)
  })
  return { canvas, x0, z0, size }
}

/**
 * The far horizon from the bluff, as a white mask (like the woods' treeline): the bluffs across the
 * river, flat-topped and wooded, all along the north; lower where the valley runs off east and west;
 * and behind you, south, the woods.
 */
export function paintBluffRing(seed) {
  const rng = makeRng(`${seed}/bluff-ring`)
  const W = 1024
  const H = 48
  const HORIZON = 39
  const heights = new Float32Array(W)
  for (let i = 0; i < W; i += 1) {
    // round the ring (a cylinder's u): column 0 is due south (+z), W/4 east, W/2 north, 3W/4 west
    const a = (i / W) * Math.PI * 2
    const north = Math.max(0, -Math.cos(a)) // the far bluffs, strongest due north
    const valley = Math.abs(Math.sin(a)) > 0.93 ? 0.35 : 1 // where the river runs away, east and west
    heights[i] = (north * 6.5 + 1.2) * valley + rng.range(0, 1.4) + ((i * 7) % 13 < 2 ? rng.range(0.5, 1.6) : 0)
  }
  const sp = makeSprite(W, H, ({ set }) => {
    for (let x = 0; x < W; x += 1) for (let y = Math.round(HORIZON - heights[x]); y <= HORIZON; y += 1) set(x, y, y > HORIZON - 2 ? '#9aa0b8' : '#ffffff')
  })
  return toCanvas(sp)
}

export { GLOW_ALPHA }
