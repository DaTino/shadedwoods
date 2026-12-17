/**
 * Owl's Glide (The Owl's Pine, at night). You're a great horned owl, hunting from perch to perch till
 * first light. Each stretch of woods ends at a dead snag: glide there and land on it to rest. Gliding
 * loses height; a flap wins it back, but costs a feather's strength, and the mice near you hear it and
 * sit up. When the owl looks down at a mouse, swoop: it drops onto it, talons out, and each mouse gives
 * you strength back. Pines, dead snags and low boughs to thread; a moonlit clearing, where your shadow
 * scares the mice if you fly low; a fox hunting the same bracken; mist, where you only hear them. Six
 * stretches, and the last perch is at first light. The woods follow the real season: in winter the
 * mice run under the snow, and the owl plunges in after them.
 *
 * Together: tonight's stretches are the same for everyone.
 * The haunting: crossing the moonlit clearing, the shadow on the bracken below isn't quite yours.
 */
import { banded, canvas, clamp, disc, glow, line, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const GROUND = 102
export const HOME_X = 46 // where the owl flies, on the screen
export const START_FEATHERS = 5
export const MAX_FEATHERS = 9
export const FLAP = 34
export const RISE = 95 // the climb, after a catch
const SINK = 11
export const HEARD = { behind: 24, ahead: 44 } // the mice that hear a flap
export const PERCH_REACH = 18 // how far below a snag's top you can still come in and land on it
export const LOW = 52 // below this (on the screen), your shadow in the moonlight is sharp enough to scare them
const MOON = [126, 20]

export const STRETCHES = [
  { name: 'out from the Owl’s Pine', length: 560 },
  { name: 'among the old snags', length: 660, snags: true, boughs: true },
  { name: 'over the moonlit clearing', length: 740, snags: true, boughs: true, clearing: true },
  { name: 'through the fox’s bracken', length: 820, snags: true, boughs: true, clearing: true, fox: true },
  { name: 'down in the mist', length: 880, snags: true, boughs: true, fox: true, mist: true },
  { name: 'toward first light', length: 940, snags: true, boughs: true, clearing: true, fox: true, mist: true },
]

/** The season, by the woods' day ('2026-12-17'): the woods follow the real one. */
export function seasonFor(day) {
  const m = /^\d{4}-(\d{2})-\d{2}/.exec(String(day))
  const month = m ? Number(m[1]) : new Date().getMonth() + 1
  return month === 12 || month <= 2 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn'
}

/**
 * Tonight's stretch n (the same for everyone): its trees and boughs, the open ground, the mice, and the
 * snag at its end. x runs from the perch you leave (near 0) to the one you're making for (length).
 */
export function courseFor(day, n) {
  const st = STRETCHES[n]
  const r = seeded(day, 'owl', n)
  const L = st.length
  const c = { n, length: L, pines: [], snags: [], boughs: [], clearings: [], mists: [], mice: [], fox: null, perch: { x: L, top: 30 + Math.floor(r() * 10) } }
  if (st.clearing) {
    const x0 = Math.round(180 + r() * (L - 480))
    c.clearings.push({ x0, x1: x0 + 150 + Math.round(r() * 50) })
  }
  if (st.mist) {
    const x0 = Math.round(140 + r() * (L - 460))
    c.mists.push({ x0, x1: x0 + 200 + Math.round(r() * 80) })
  }
  if (st.fox) {
    const x0 = Math.round(150 + r() * (L - 420))
    c.fox = { x0, x1: x0 + 160, ph: r() * 6 }
  }
  const open = (x) => c.clearings.some((k) => x > k.x0 - 12 && x < k.x1 + 12)
  let last = null
  // (the air just after you leave a perch is clear, and so is the way in to the next)
  for (let x = 150; x < L - 130; x += Math.round(78 + r() * (90 - n * 6))) {
    const roll = r()
    const kind = st.boughs && roll < 0.3 && x < L - 190 ? 'bough' : st.snags && roll < 0.55 ? 'snag' : 'pine'
    // (from under a bough to over a tree, or back, wants a little room)
    if (last && kind !== last && (kind === 'bough' || last === 'bough')) x += 24
    if (open(x) || (kind === 'bough' && open(x + 40)) || x >= L - 130) continue
    if (kind === 'bough') {
      const w = 24 + Math.round(r() * 16)
      c.boughs.push({ x, w, low: 30 + Math.round(r() * (12 + n * 2)) })
      x += w
    } else if (kind === 'snag') c.snags.push({ x, top: Math.round(44 + r() * 26 - n * 2) })
    else c.pines.push({ x, top: Math.round(70 - r() * (12 + n * 4)) })
    last = kind
  }
  for (let x = 64; x < L - 50; x += Math.round(34 + r() * 36)) c.mice.push({ x, ph: r() * 6, t: 0, alert: 0, hide: 0, bolt: 0, caught: false, frozen: false })
  return c
}

/** How low a bough's needles hang, at x (its ends ragged, higher). */
export function boughBottom(b, x) {
  const edge = Math.min(x - b.x, b.x + b.w - x)
  return b.low - Math.round(6 * (1 - clamp(edge / 8, 0, 1)))
}

/** How far ahead a swoop can reach, from this high. */
export const reachOf = (y) => 26 + (GROUND - y) * 0.85

// ---- the look of it ----

const PALETTES = {
  winter: { sky: ['#05070f', '#151c2c'], hill: '#1c2434', hillTop: '#3a4658', tree: '#0e1520', treeSnow: '#46546a', ground: '#8e9ab0', groundDeep: '#6a7690', frond: '#4a4438', frondLit: '#6a6252', front: '#2a2e38', frontTop: '#9aa6bc', pine: '#0f1a18', pineLit: '#1c2a28', snow: '#c4cedc', lit: 'rgba(226,234,250,0.22)' },
  spring: { sky: ['#04060c', '#141a24'], hill: '#0b100e', hillTop: '#141c18', tree: '#090e0b', ground: '#161c10', groundDeep: '#0e120a', frond: '#3c5a28', frondLit: '#62863e', front: '#0c140a', pine: '#0f1a14', pineLit: '#1a2a20', lit: 'rgba(196,212,240,0.24)' },
  summer: { sky: ['#04060c', '#121a22'], hill: '#0a100c', hillTop: '#121a14', tree: '#080e0a', ground: '#141a0e', groundDeep: '#0c1008', frond: '#22442a', frondLit: '#3a6a3a', front: '#08120a', pine: '#0e1a14', pineLit: '#18281e', lit: 'rgba(196,212,240,0.24)' },
  autumn: { sky: ['#05060c', '#16182a'], hill: '#0e0e10', hillTop: '#1a1816', tree: '#0c0c0c', ground: '#1a140c', groundDeep: '#100c08', frond: '#6a3e1e', frondLit: '#946032', front: '#1a1008', pine: '#0f1814', pineLit: '#1a2620', lit: 'rgba(196,212,240,0.24)' },
}

const O = { dark: '#3a2a1c', brown: '#6e5238', light: '#9c7a54', buff: '#c9ad82', white: '#e6dcc8', eye: '#f2c230', disc: '#a8703c', beak: '#2a2420', talon: '#8a8070', far: '#2a1e14' }
const FUR = '#8a7a68'
const WING = { glide: [-11, -4], up: [-6, -11], down: [-8, 5], dive: [-10, -1], tumble: [-3, -9] }

/** A layer that wraps round: draw it at this scroll. */
function tile(g, img, offset, y) {
  const w = img.width
  const x = -((Math.round(offset) % w) + w) % w
  g.drawImage(img, x, y)
  if (x + w < W) g.drawImage(img, x + w, y)
}

/** Everything that doesn't move, painted once for the season. */
function artFor(season) {
  const pal = PALETTES[season]
  const r = seeded('owl-art', season)
  const stars = Array.from({ length: 70 }, () => [Math.floor(r() * W), Math.floor(r() * 70), r()])
  const sky = paint(W, H, (x, y) => {
    const st = stars.find(([sx, sy]) => sx === x && sy === y)
    if (st) return st[2] > 0.75 ? [214, 218, 236] : [104, 110, 140]
    return banded([[0, pal.sky[0]], [1, pal.sky[1]]], y / GROUND, x, y, { spread: 0.08 })
  })
  const dawn = paint(W, H, (x, y) => banded([[0, '#1c2244'], [0.55, '#4a3c5c'], [0.82, '#b0685a'], [1, '#e4a466']], y / GROUND, x, y, { spread: 0.06 }))
  const moon = canvas(33, 33, (g) => {
    glow(g, 16, 16, 16, [196, 206, 230], 0.8)
    disc(g, 16, 16, 5, '#e6e2d0')
    px(g, 14, 14, '#cdc8b4', 2, 2)
    px(g, 17, 17, '#d4cfbc', 2, 1)
  })
  const hills = canvas(320, H, (g) => {
    for (let x = 0; x < 320; x += 1) {
      const top = Math.round(72 + Math.sin((x / 320) * Math.PI * 4) * 4 + Math.sin((x / 320) * Math.PI * 10) * 2)
      px(g, x, top, pal.hillTop)
      px(g, x, top + 1, pal.hill, 1, GROUND - top)
    }
  })
  const treeline = canvas(320, H, (g) => {
    for (let x = 0; x < 320; x += 6 + Math.floor(r() * 9)) {
      const pine = r() < (season === 'summer' ? 0.5 : 0.7)
      const top = 62 + Math.floor(r() * 16)
      for (const cx of [x, x - 320, x + 320]) {
        if (pine) {
          for (let y = top; y < GROUND; y += 1) {
            const half = Math.min(6, Math.floor((y - top) / 2.5))
            px(g, cx - half, y, pal.tree, half * 2 + 1, 1)
            if (pal.treeSnow && (y - top) % 6 === 1) px(g, cx - half, y, pal.treeSnow, half + 1, 1)
          }
        } else if (season === 'summer') {
          disc(g, cx, top + 6, 6, pal.tree)
          px(g, cx, top + 10, pal.tree, 1, GROUND - top - 10)
        } else {
          // bare: a trunk and its branches
          px(g, cx, top, pal.tree, 1, GROUND - top)
          line(g, cx, top + 6, cx - 4, top + 1, pal.tree)
          line(g, cx, top + 4, cx + 4, top - 1, pal.tree)
          line(g, cx, top + 10, cx + 5, top + 6, pal.tree)
          line(g, cx, top + 9, cx - 5, top + 5, pal.tree)
        }
      }
    }
  })
  const gh = H - GROUND + 6
  const ground = canvas(320, gh, (g) => {
    px(g, 0, 6, pal.ground, 320, gh - 6)
    px(g, 0, gh - 4, pal.groundDeep, 320, 4)
    for (let x = 0; x < 320; x += 2 + Math.floor(r() * 3)) {
      const tall = 2 + Math.floor(r() * 4)
      const lean = r() < 0.5 ? -1 : 1
      for (const cx of [x, x - 320, x + 320]) {
        if (season === 'winter') {
          px(g, cx, 7 - tall, pal.frond, 1, tall) // dead stalks, through the snow
          continue
        }
        // a frond: a stem, arching over
        line(g, cx, 6, cx + lean, 6 - tall, pal.frond)
        line(g, cx + lean, 6 - tall, cx + lean * 3, 8 - tall, pal.frond)
        px(g, cx + lean, 6 - tall, pal.frondLit)
        if (season === 'spring' && tall > 3) px(g, cx + lean * 2, 5 - tall, pal.frondLit) // a fiddlehead's curl
      }
    }
  })
  const front = canvas(320, 12, (g) => {
    if (season === 'winter') {
      for (let x = 0; x < 320; x += 1) {
        const top = Math.round(7 + Math.sin((x / 320) * Math.PI * 6) * 2)
        px(g, x, top, pal.frontTop)
        px(g, x, top + 1, pal.groundDeep, 1, 12 - top)
      }
      return
    }
    for (let x = 0; x < 320; x += 2 + Math.floor(r() * 2)) {
      const tall = 4 + Math.floor(r() * 7)
      const lean = r() < 0.5 ? -1 : 1
      for (const cx of [x, x - 320, x + 320]) {
        line(g, cx, 12, cx + lean, 12 - tall, pal.front)
        line(g, cx + lean, 12 - tall, cx + lean * 4, 15 - tall, pal.front)
      }
    }
  })
  const mist = paint(328, 26, (x, y) => {
    const u = x % 320
    const a = 0.5 - Math.abs(y - 13) / 14 + 0.16 * Math.sin((u / 320) * Math.PI * 6) + 0.1 * Math.sin((u / 320) * Math.PI * 14 + y * 0.5)
    const d = ((x * 7 + y * 13) % 5) / 25
    return a - d > 0.04 ? [196, 206, 222, Math.round(clamp(a - d, 0, 0.6) * 255)] : null
  })
  return { pal, sky, dawn, moon, hills, treeline, ground, front, mist }
}

function wing(g, x, y, pose, far) {
  const [tx, ty] = WING[pose]
  const sx = x + 1 + (far ? 1 : 0)
  const sy = y - 2 - (far ? 1 : 0)
  const ex = x + tx + (far ? 2 : 0)
  const ey = y + ty - (far ? 1 : 0)
  const len = Math.hypot(ex - sx, ey - sy) || 1
  let nx = -(ey - sy) / len
  let ny = (ex - sx) / len
  if (ny < 0) {
    nx = -nx
    ny = -ny
  }
  const cols = far ? [O.far, O.far, O.far] : [O.buff, O.light, O.brown, O.dark]
  cols.forEach((col, k) => line(g, sx + nx * k, sy + ny * k, ex + nx * k * 0.5, ey + ny * k * 0.5, col))
  if (!far) for (let k = 1; k < 4; k += 1) px(g, ex + (sx - ex) * (k / 6) + nx * 2, ey + (sy - ey) * (k / 6) + ny * 2, O.dark) // the bars on its flight feathers
}

/** A great horned owl in flight, facing right; x, y its middle. face: its head turned, looking down at you (and a mouse). */
function drawOwl(g, x, y, pose, face) {
  x = Math.round(x)
  y = Math.round(y)
  if (pose !== 'dive') wing(g, x, y, pose, true)
  px(g, x - 8, y - 1, O.brown, 3, 2) // the tail
  px(g, x - 9, y - 1, O.dark, 1, 2)
  px(g, x - 5, y - 3, O.brown, 8, 5) // the body
  px(g, x - 4, y + 1, O.buff, 6, 2) // its barred breast, underneath
  for (let k = -4; k < 2; k += 2) px(g, x + k, y + 1, O.dark)
  px(g, x + 2, y - 6, O.brown, 5, 5) // the head
  px(g, x + 3, y - 7, O.brown, 3, 1)
  px(g, x + 2, y - 8, O.dark) // the ear tufts
  px(g, x + 6, y - 8, O.dark)
  if (face) {
    px(g, x + 2, y - 5, O.disc, 5, 3)
    px(g, x + 3, y - 5, O.eye)
    px(g, x + 5, y - 5, O.eye)
    px(g, x + 4, y - 4, O.beak)
    px(g, x + 3, y - 2, O.white, 3, 1)
  } else {
    px(g, x + 5, y - 5, O.disc, 2, 3)
    px(g, x + 6, y - 5, O.eye)
    px(g, x + 7, y - 4, O.beak)
    px(g, x + 5, y - 2, O.white, 2, 1)
  }
  if (pose === 'dive') {
    // talons out, forward
    px(g, x + 1, y + 2, O.talon, 1, 2)
    px(g, x + 2, y + 3, O.talon, 2, 1)
    px(g, x + 4, y + 2, O.talon, 1, 2)
    px(g, x + 5, y + 3, O.talon, 2, 1)
  }
  wing(g, x, y, pose, false)
}

/** Sitting on a perch, facing you; x, y: its feet. */
function drawPerched(g, x, y, blink) {
  x = Math.round(x)
  y = Math.round(y)
  px(g, x - 2, y - 8, O.brown, 5, 7)
  px(g, x - 1, y - 6, O.buff, 3, 4)
  px(g, x - 1, y - 5, O.dark, 3, 1)
  px(g, x - 1, y - 3, O.dark, 3, 1)
  px(g, x + 3, y - 3, O.dark, 1, 3) // its tail, behind
  px(g, x - 2, y - 12, O.brown, 5, 4)
  px(g, x - 2, y - 13, O.dark)
  px(g, x + 2, y - 13, O.dark)
  px(g, x - 1, y - 11, O.disc, 3, 2)
  if (!blink) {
    px(g, x - 1, y - 11, O.eye)
    px(g, x + 1, y - 11, O.eye)
  }
  px(g, x, y - 10, O.beak)
  px(g, x - 1, y - 1, O.talon)
  px(g, x + 1, y - 1, O.talon)
}

function drawMouse(g, x, y, pose, glint) {
  x = Math.round(x)
  if (pose === 'alert') {
    // up on its hind legs, listening
    px(g, x - 1, y - 5, FUR, 2, 4)
    px(g, x - 1, y - 6, '#b09a88')
    px(g, x, y - 5, '#1a1410')
    line(g, x - 2, y - 1, x - 4, y - 1, '#5a4a3c')
  } else if (pose === 'bolt') {
    px(g, x - 2, y - 2, FUR, 5, 1)
    px(g, x - 1, y - 3, FUR, 3, 1)
    line(g, x - 3, y - 2, x - 6, y - 3, '#5a4a3c')
  } else {
    px(g, x - 2, y - 3, FUR, 4, 2)
    px(g, x - 1, y - 4, FUR, 2, 1)
    px(g, x + 2, y - 2, FUR)
    px(g, x + 1, y - 3, '#1a1410')
    px(g, x, y - 5, '#b09a88')
    line(g, x - 3, y - 2, x - 5, y - 1, '#5a4a3c')
  }
  if (glint) px(g, x + (pose === 'alert' ? 0 : 1), y - (pose === 'alert' ? 5 : 3), '#e8eeff')
}

/** Flipped for the way it's facing. */
function pxf(g, x, y, dir, ox, oy, color, w = 1, h = 1) {
  px(g, dir > 0 ? x + ox : x - ox - w + 1, y + oy, color, w, h)
}

function drawFox(g, x, y, dir, time, pounce) {
  x = Math.round(x)
  const coat = '#7e4424'
  const step = Math.floor(time * 6) % 2
  const lift = pounce ? -3 : 0
  pxf(g, x, y, dir, -5, -6 + lift, coat, 9, 3) // the body
  pxf(g, x, y, dir, 4, -8 + lift, coat, 3, 3) // the head
  pxf(g, x, y, dir, 7, -7 + lift, coat, 2, 1) // its snout
  pxf(g, x, y, dir, 8, -7 + lift, '#1a100a') // nose
  pxf(g, x, y, dir, 4, -9 + lift, '#4a2412') // ears
  pxf(g, x, y, dir, 6, -9 + lift, '#4a2412')
  pxf(g, x, y, dir, 6, -7 + lift, '#e6c040') // an eye, catching the moon
  pxf(g, x, y, dir, 4, -5 + lift, '#c8b8a0', 2, 1) // its white chest
  pxf(g, x, y, dir, -9, -6 + lift, coat, 4, 2) // the brush
  pxf(g, x, y, dir, -11, -6 + lift, '#d8d0c0', 2, 2)
  for (const [ox, k] of [[-4, 0], [-2, 1], [2, 0], [4, 1]]) pxf(g, x, y, dir, ox, -3 + lift, '#2a160c', 1, 3 - (k === step ? 1 : 0))
}

function drawPine(g, x, top, pal) {
  x = Math.round(x)
  px(g, x, top + 4, '#1a140e', 1, GROUND - top - 4)
  for (let y = top; y < GROUND - 3; y += 1) {
    const d = y - top
    const half = Math.max(0, Math.min(9, Math.floor(d / 3)) - (d % 8 === 0 && d > 4 ? 2 : 0))
    px(g, x - half, y, pal.pine, half * 2 + 1, 1)
    if (half > 0) px(g, x + half, y, pal.pineLit)
    // snow lying along each tier, in ragged runs
    if (pal.snow && d % 8 === 1 && d > 4) for (let k = -half; k <= half; k += 1) if ((k * 7 + d * 13 + 40) % 5 < 3) px(g, x + k, y, pal.snow)
  }
  if (pal.snow) px(g, x, top, pal.snow)
}

function drawSnag(g, x, top, pal) {
  x = Math.round(x)
  px(g, x - 1, top, '#3a332c', 2, GROUND - top)
  px(g, x, top + 1, '#544a40', 1, GROUND - top - 1)
  px(g, x - 1, top - 1, '#3a332c')
  line(g, x - 1, top + 9, x - 4, top + 6, '#3a332c')
  line(g, x + 1, top + 16, x + 4, top + 13, '#3a332c')
  if (pal.snow) px(g, x - 1, top - 1, pal.snow, 2, 1)
}

/** The snag at a stretch's end, where you rest (and the one you leave from). */
function drawPerch(g, x, top, pal) {
  x = Math.round(x)
  px(g, x - 1, top, '#4a4238', 3, GROUND - top)
  px(g, x + 1, top + 1, '#655a4e', 1, GROUND - top - 1)
  px(g, x - 1, top - 2, '#4a4238', 1, 2) // the break, jagged
  px(g, x + 1, top - 1, '#4a4238')
  line(g, x + 1, top + 10, x + 8, top + 6, '#4a4238')
  line(g, x - 1, top + 18, x - 6, top + 15, '#4a4238')
  if (pal.snow) {
    px(g, x - 1, top - 2, pal.snow)
    px(g, x + 4, top + 8, pal.snow, 3, 1)
  }
}

function drawBough(g, b, cam, pal) {
  const x0 = Math.round(b.x - cam)
  // the dark of the tree above, its edge ragged
  for (let cx = -3; cx <= b.w + 3; cx += 1) {
    const bottom = boughBottom(b, b.x + clamp(cx, 0, b.w))
    const mass = bottom - 9 - Math.round(2.5 + 2 * Math.sin(cx * 0.7) + 1.5 * Math.sin(cx * 1.9)) - (cx < 0 || cx > b.w ? 4 : 0)
    px(g, x0 + cx, 0, '#070b08', 1, Math.max(0, mass))
  }
  // the branch it hangs from
  line(g, x0 - 8, 0, x0 + Math.round(b.w * 0.5), b.low - 10, '#1a140e')
  line(g, x0 + Math.round(b.w * 0.5), b.low - 10, x0 + b.w + 2, b.low - 14, '#1a140e')
  // needles hanging in clumps, longest in the middle of each
  for (let cx = 0; cx <= b.w; cx += 1) {
    const bottom = boughBottom(b, b.x + cx)
    const k = cx % 6
    const short = Math.abs(k - 3) >= 3 ? 2 : 0
    px(g, x0 + cx, bottom - 10, pal.pine, 1, 10 - short)
    if (k === 2 || k === 4) px(g, x0 + cx, bottom - 4 - short, pal.pineLit)
    if (pal.snow && (cx * 7 + 3) % 5 < 3) px(g, x0 + cx, bottom - 10, pal.snow)
  }
}

export const OWLS_GLIDE = {
  id: 'owlglide',
  title: "Owl's Glide",
  size: [W, H],
  help: 'Space (or tap) to flap: it costs a feather, and nearby mice hear it · when the owl looks down at a mouse, ↓ (or tap below the owl) to swoop · land on the snag at the end of each stretch',
  fieldNote: 'An owl’s soft-fringed feathers make its flight almost silent. In winter it hunts by ear, and plunges through the snow onto mice it cannot see.',
  sounds: ['flutter', 'leaf', 'night'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    let season = seasonFor(day)
    let art = artFor(season)
    sound.loop('night', { volume: 0.3 })
    let s

    const say = (text, secs = 2.5) => {
      s.message = text
      s.messageT = secs
    }
    const ox = () => s.x + HOME_X + s.off
    const speedOf = () => 40 + 2 * s.n
    const scoreOf = () => s.mice * 50 + s.perches * 100 + (s.phase === 'dawn' ? 200 : 0)
    const winter = () => season === 'winter'
    /** Mice heard, not seen: under the snow, or in the mist. */
    const rustling = (m) => winter() || s.course.mists.some((k) => m.x > k.x0 && m.x < k.x1)
    const isOut = (m) => !m.caught && m.hide <= 0 && m.bolt <= 0 && (m.frozen || Math.sin(m.t * 1.1 + m.ph) > -0.35)
    function foxAt() {
      const f = s.course.fox
      if (!f) return null
      const a = s.t * 0.35 + f.ph
      return { x: f.x0 + (0.5 - 0.5 * Math.cos(a)) * (f.x1 - f.x0), dir: Math.sin(a) >= 0 ? 1 : -1 }
    }

    /** The mouse the owl is looking at: out, ahead, within reach, nothing standing in the way. */
    function target() {
      const o = ox()
      const reach = reachOf(s.y)
      const trunks = [...s.course.pines, ...s.course.snags]
      let best = null
      for (const m of s.course.mice) {
        const dx = m.x - o
        if (dx < 10 || dx > reach || !isOut(m)) continue
        if (rustling(m) && m.alert > 0) continue // (it heard you, and went still: you can't hear it now)
        if (trunks.some((t) => t.x > o - 2 && t.x < m.x + 10)) continue
        if (!best || dx < best.x - o) best = m
      }
      return best
    }

    function startStretch(n, top) {
      s.n = n
      s.course = courseFor(day, n)
      s.x = 0
      s.off = 0
      s.y = top - 6
      s.vy = -8
      s.swoop = null
      s.phase = 'fly'
      s.startTop = top
      s.feathers = Math.max(s.feathers, START_FEATHERS)
      say(`Stretch ${n + 1} of ${STRETCHES.length}: ${STRETCHES[n].name}.`, 3)
    }

    function reset() {
      s = { t: 0, n: 0, x: 0, off: 0, y: 20, vy: 0, feathers: 0, mice: 0, perches: 0, swoop: null, phase: 'fly', flapT: 0, carryT: 0, snapT: 0, aim: null, puffs: [], restT: 0, endT: 0, pending: null, message: '', messageT: 0, wrongT: 0, startTop: 22, course: null }
      // the haunting: on one crossing of a moonlit clearing tonight (most nights), the shadow isn't yours
      s.wrong = rng() < 0.75 ? { n: [2, 3, 5][Math.floor(rng() * 3)], at: 0.2 + rng() * 0.5, done: false } : null
      startStretch(0, 22)
    }
    reset()

    function flap() {
      if (s.feathers <= 0) {
        s.vy = Math.min(s.vy, 0) - 6
        say('Too tired to flap. Glide, and hunt.')
        return
      }
      s.feathers -= 1
      s.vy = Math.min(s.vy, 0) - FLAP
      s.flapT = 0.45
      sound.play('flutter', { volume: 0.25 })
      const o = ox()
      for (const m of s.course.mice) if (m.x > o - HEARD.behind && m.x < o + HEARD.ahead) m.alert = 1.6
    }

    function swoop(m) {
      const o = ox()
      s.swoop = { x0: o, y0: s.y, dx: m.x - o, t: 0, dur: clamp(Math.hypot(m.x - o, GROUND - s.y) / 120, 0.35, 0.95), m }
      m.frozen = true
      if (m.alert > 0) {
        // it heard you, and runs
        m.frozen = false
        m.bolt = 0.5
        m.hide = 3
      }
    }

    function strike() {
      const { m } = s.swoop
      s.swoop = null
      s.y = GROUND - 5
      m.frozen = false
      const o = ox()
      for (let k = 0; k < 6; k += 1) s.puffs.push({ x: o + (rng() - 0.5) * 6, y: GROUND - 2, vx: (rng() - 0.5) * 30, vy: -20 - rng() * 25, life: 0.5 })
      const fox = foxAt()
      if (m.bolt > 0 || m.hide > 0) {
        s.vy = -40
        say(rustling(m) ? 'Nothing there: it went still, and slipped away.' : 'It heard you, and ran.')
        return
      }
      if (fox && Math.abs(fox.x - m.x) < 16) {
        m.caught = true // (the fox's, now)
        s.feathers = Math.max(0, s.feathers - 1)
        s.vy = -40
        s.snapT = 0.6
        sound.play('leaf', { volume: 0.3, rate: 0.7 })
        say('The fox snapped at you. A feather lost, and the mouse.')
        return
      }
      m.caught = true
      s.mice += 1
      s.feathers = Math.min(MAX_FEATHERS, s.feathers + 2)
      s.vy = -RISE // up again, silently, with it: back near the height you dropped from
      s.carryT = 1.2
      sound.chime(note(s.mice + 3), { volume: 0.05 })
    }

    function perch() {
      const c = s.course
      s.perches += 1
      s.off = c.perch.x - (s.x + HOME_X)
      s.y = c.perch.top - 1
      s.swoop = null
      s.restT = 0
      sound.play('leaf', { volume: 0.2, rate: 1.3 })
      if (s.n === STRETCHES.length - 1) {
        s.phase = 'dawn'
        s.endT = 0
        s.pending = { score: scoreOf(), keepsake: { perches: s.perches, mice: s.mice, dawn: true, season }, message: `First light, on the last snag. ${s.mice} mice in the night.` }
        return
      }
      s.phase = 'perch'
      say(`Rest. Next: ${STRETCHES[s.n + 1].name}. Space to fly on.`, 99)
    }

    function down(why) {
      s.phase = 'over'
      s.endT = 0
      s.swoop = null
      sound.play('leaf', { volume: 0.3, rate: 0.8 })
      s.pending = { score: scoreOf(), keepsake: { perches: s.perches, mice: s.mice, dawn: false, season }, message: `${why} ${s.perches} of ${STRETCHES.length} perches, ${s.mice} mice.` }
      say(why, 99)
    }

    function fly(dt, input) {
      const c = s.course
      s.x += speedOf() * dt
      if (s.swoop) {
        const w = s.swoop
        w.t += dt
        const u = Math.min(1, w.t / w.dur)
        s.off = w.x0 + w.dx * u - (s.x + HOME_X)
        s.y = w.y0 + (GROUND - 3 - w.y0) * (1 - (1 - u) ** 2)
        if (u >= 1) strike()
      } else {
        const tap = input.pressed && input.touching && input.pointer
        const dive = input.taps.has('down') || (tap && input.pointer.y > s.y + 8)
        if (dive) {
          const m = target()
          if (m) swoop(m)
          else s.vy = Math.max(s.vy, 38) // (a stoop, nothing under you: just lower)
        } else if (input.pressed) flap()
        if (!s.swoop) {
          s.vy += (SINK - s.vy) * 1.4 * dt
          s.y = Math.max(7, s.y + s.vy * dt)
          s.off -= s.off * Math.min(1, 1.1 * dt)
        }
      }
      const o = ox()
      // the moon on the clearing: your shadow, ahead of you on the bracken
      const shadow = o + (GROUND - s.y) * 0.3
      const clearing = c.clearings.find((k) => shadow > k.x0 && shadow < k.x1)
      if (clearing && s.wrong && !s.wrong.done && s.wrong.n === s.n && shadow > clearing.x0 + (clearing.x1 - clearing.x0) * s.wrong.at) {
        s.wrong.done = true
        s.wrongT = 1.6
      }
      if (clearing && s.y > LOW && s.wrongT <= 0) {
        for (const m of c.mice) {
          if (isOut(m) && !m.frozen && Math.abs(m.x - shadow) < 5) {
            m.bolt = 0.5
            m.hide = 3
          }
        }
      }
      if (s.swoop) return
      // into something
      for (const p of c.pines) if (s.y > p.top && Math.abs(p.x - o) <= Math.min(9, (s.y - p.top) / 3)) return down('Into the boughs of a pine.')
      for (const n of c.snags) if (s.y > n.top && Math.abs(n.x - o) < 2) return down('Into a dead snag.')
      for (const b of c.boughs) if (o >= b.x && o <= b.x + b.w && s.y < boughBottom(b, o)) return down('Into a low bough.')
      if (o >= c.perch.x - 1) return s.y <= c.perch.top + PERCH_REACH ? perch() : down(`Under the snag, into the ${winter() ? 'snow' : 'bracken'}.`)
      if (s.y >= GROUND - 4) down(`Down in the ${winter() ? 'snow' : 'bracken'}, short of the snag.`)
    }

    return {
      update(dt, input) {
        s.t += dt
        s.messageT = Math.max(0, s.messageT - dt)
        s.flapT = Math.max(0, s.flapT - dt)
        s.carryT = Math.max(0, s.carryT - dt)
        s.snapT = Math.max(0, s.snapT - dt)
        s.wrongT = Math.max(0, s.wrongT - dt)
        for (const m of s.course.mice) {
          m.t += dt
          m.alert = Math.max(0, m.alert - dt)
          m.hide = Math.max(0, m.hide - dt)
          m.bolt = Math.max(0, m.bolt - dt)
        }
        for (const p of s.puffs) {
          p.life -= dt
          p.vy += 60 * dt
          p.x += p.vx * dt
          p.y += p.vy * dt
        }
        s.puffs = s.puffs.filter((p) => p.life > 0)
        if (s.phase === 'over' || s.phase === 'dawn') {
          s.endT += dt
          if (s.phase === 'over') s.y = Math.min(GROUND - 3, s.y + 50 * dt)
          if (s.pending && s.endT > (s.phase === 'dawn' ? 3.5 : 1.6)) {
            finish(s.pending)
            s.pending = null
          }
          return
        }
        if (s.phase === 'perch') {
          s.restT += dt
          if (s.restT > 0.6 && (input.pressed || s.restT > 10)) startStretch(s.n + 1, s.course.perch.top)
          return
        }
        fly(dt, input)
        s.aim = s.phase === 'fly' && !s.swoop ? target() : null
      },

      draw(g, time) {
        const c = s.course
        const { pal } = art
        const cam = s.x
        const o = ox()
        const last = s.n === STRETCHES.length - 1
        const dawnP = last ? clamp((o / c.length) * 0.55 + (s.phase === 'dawn' ? 0.2 + s.endT * 0.15 : 0), 0, 1) : 0
        g.drawImage(art.sky, 0, 0)
        if (dawnP > 0) {
          g.globalAlpha = dawnP
          g.drawImage(art.dawn, 0, 0)
        }
        g.globalAlpha = 1 - dawnP * 0.85
        g.drawImage(art.moon, MOON[0] - 16, MOON[1] - 16)
        g.globalAlpha = 1
        for (let k = 0; k < 5; k += 1) if (Math.sin(time * 2 + k * 9) > 0.9) px(g, (k * 37 + 11) % W, (k * 23 + 7) % 60, '#e8ecff') // a star, twinkling
        tile(g, art.hills, cam * 0.1, 0)
        tile(g, art.treeline, cam * 0.3, 0)
        tile(g, art.ground, cam, GROUND - 6)
        // the moonlit clearing
        for (const k of c.clearings) {
          const a = Math.round(k.x0 - cam)
          const b = Math.round(k.x1 - cam)
          if (b < 0 || a > W) continue
          // moonlight on the bracken tops and the ground, fading down into the dark under them
          for (const [y0, rows, alpha] of [[GROUND - 6, 7, 1], [GROUND + 1, 2, 0.55], [GROUND + 3, 2, 0.25]]) {
            g.globalAlpha = alpha
            g.fillStyle = pal.lit
            g.fillRect(a, y0, b - a, rows)
            for (let e = 1; e < 6; e += 2) {
              g.fillRect(a - e, y0, 1, rows) // (ragged at its edges)
              g.fillRect(b + e - 1, y0, 1, rows)
            }
          }
          g.globalAlpha = 1
        }
        // where you took off from: the Owl's Pine, or last stretch's snag
        const sx = HOME_X - 4 - cam
        if (sx > -14) {
          if (s.n === 0) drawPine(g, sx, s.startTop, pal)
          else drawPerch(g, sx, s.startTop, pal)
        }
        for (const p of c.pines) if (p.x - cam > -12 && p.x - cam < W + 12) drawPine(g, p.x - cam, p.top, pal)
        for (const n of c.snags) if (n.x - cam > -8 && n.x - cam < W + 8) drawSnag(g, n.x - cam, n.top, pal)
        if (c.perch.x - cam < W + 10) drawPerch(g, c.perch.x - cam, c.perch.top, pal)
        // the mice (or where the bracken stirs, or the snow)
        for (const m of c.mice) {
          const x = Math.round(m.x - cam)
          if (x < -8 || x > W + 8 || m.caught) continue
          const aimed = s.aim === m || s.swoop?.m === m
          if (m.bolt > 0 && !rustling(m)) {
            drawMouse(g, x + (0.5 - m.bolt) * 18, GROUND, 'bolt')
            continue
          }
          if (!isOut(m)) continue
          if (rustling(m)) {
            if (m.alert > 0 && !aimed) continue // (gone still)
            const j = Math.sin(time * 18 + m.ph) > 0 ? 1 : 0
            if (winter()) {
              // the snow stirring, over a mouse running under it: a dimple, and flung crystals
              px(g, x - 2, GROUND + 1, '#4e5a74', 5, 1)
              px(g, x - 1, GROUND, '#5e6a84', 3, 1)
              px(g, x - 2 + j * 3, GROUND - 1 - j, '#f2f6fb')
              px(g, x + 1 - j, GROUND - 2 + j, '#e4ebf3')
            } else {
              px(g, x - 1 + j, GROUND - 5, pal.frondLit, 1, 3)
              px(g, x + 1 - j, GROUND - 4, pal.frondLit, 1, 2)
            }
            if (aimed) px(g, x, GROUND - (winter() ? 4 : 7), '#e8eeff')
            continue
          }
          drawMouse(g, x, GROUND, m.alert > 0 ? 'alert' : 'out', aimed)
        }
        const fox = foxAt()
        if (fox && fox.x - cam > -14 && fox.x - cam < W + 14) drawFox(g, fox.x - cam, GROUND, fox.dir, time, s.snapT > 0)
        // your shadow, on the moonlit clearing
        const shadow = o + (GROUND - s.y) * 0.3
        if (s.phase === 'fly' && c.clearings.some((k) => shadow > k.x0 && shadow < k.x1)) {
          const x = Math.round(shadow - cam)
          if (s.wrongT > 0) {
            // not yours: bigger, its wings spread wide and slowly beating, while you glide
            const beat = Math.sin((1.6 - s.wrongT) * 3)
            g.fillStyle = 'rgba(2,3,8,0.8)'
            g.fillRect(x - 4, GROUND - 4, 10, 3)
            g.fillRect(x + 5, GROUND - 6, 3, 3)
            for (let i = 1; i <= 13; i += 1) {
              const rise = Math.round(i * (0.25 + 0.3 * beat))
              g.fillRect(x - 4 - i, GROUND - 4 - rise, 1, 2)
              g.fillRect(x + 5 + i, GROUND - 4 - rise, 1, 2)
            }
          } else {
            // sharp when you're low (the mice see it), faint and soft when you're high
            g.fillStyle = s.y > LOW ? 'rgba(2,3,8,0.75)' : 'rgba(2,3,8,0.28)'
            g.fillRect(x - 2, GROUND - 4, 5, 2)
            g.fillRect(x - 6, GROUND - 3, 13, 1)
            if (s.y <= LOW) g.fillRect(x - 8, GROUND - 2, 17, 1)
          }
        }
        for (const p of s.puffs) px(g, p.x - cam, p.y, winter() ? '#e8eef6' : pal.frondLit)
        // the owl
        const x = o - cam
        if (s.phase === 'perch' || s.phase === 'dawn') drawPerched(g, x, s.y, Math.sin(time * 0.7) > 0.97)
        else {
          const pose = s.phase === 'over' ? 'tumble' : s.swoop ? 'dive' : s.flapT > 0 ? (Math.floor(time * 14) % 2 ? 'up' : 'down') : 'glide'
          drawOwl(g, x, s.y, pose, !!s.aim || !!s.swoop)
          if (s.carryT > 0) px(g, x + 2, s.y + 3, FUR, 2, 2) // a mouse, in its talons
        }
        for (const b of c.boughs) if (b.x - cam < W + 10 && b.x + b.w - cam > -10) drawBough(g, b, cam, pal)
        // mist over the low ground
        for (const k of c.mists) {
          const a = Math.floor((k.x0 - cam) / 8) * 8
          const b = k.x1 - cam
          if (b < 0 || a > W) continue
          const drift = Math.round(cam * 0.6 + time * 5)
          for (let xs = a; xs < b; xs += 8) {
            if (xs < -8 || xs > W) continue
            g.globalAlpha = clamp(Math.min(xs - (k.x0 - cam), b - xs) / 30, 0, 1)
            const src = (((xs + drift) % 320) + 320) % 320
            g.drawImage(art.mist, src, 0, 8, 26, xs, GROUND - 18, 8, 26)
          }
          g.globalAlpha = 1
        }
        tile(g, art.front, cam * 1.25, H - 12)
        // the season in the air
        if (season === 'winter') for (let k = 0; k < 22; k += 1) px(g, (((k * 53 + time * 6 - cam * 0.4) % W) + W) % W, (k * 41 + time * (8 + (k % 4) * 2)) % H, '#dfe6ee')
        if (season === 'summer') {
          for (let k = 0; k < 9; k += 1) {
            if (Math.sin(time * 1.4 + k * 2.3) > 0.55) px(g, (((k * 61 - cam * 0.8) % W) + W) % W, GROUND - 10 - ((k * 7) % 18) + Math.sin(time + k) * 2, '#c8e060')
          }
        }
        if (season === 'autumn') for (let k = 0; k < 5; k += 1) px(g, (((k * 71 + Math.sin(time + k) * 6 - cam * 0.5) % W) + W) % W, (k * 29 + time * 9) % H, pal.frondLit)
        // how you're doing: your strength, as feathers; the night's stretches, top right
        for (let k = 0; k < s.feathers; k += 1) {
          px(g, 4 + k * 4, 4, O.buff, 1, 4)
          px(g, 5 + k * 4, 5, O.light, 1, 3)
        }
        for (let k = 0; k < Math.min(s.mice, 24); k += 1) px(g, 4 + k * 3, 10, FUR, 2, 1)
        for (let k = 0; k < STRETCHES.length; k += 1) {
          const sx2 = 102 + k * 9
          px(g, sx2, 4, '#2a3040', 7, 1)
          const fill = k < s.perches ? 7 : k === s.n && s.phase === 'fly' ? Math.round(7 * clamp(o / c.length, 0, 1)) : 0
          if (fill) px(g, sx2, 4, O.buff, fill, 1)
        }
      },

      status() {
        let message = s.message
        if (s.messageT <= 0) {
          if (s.phase !== 'fly') message = s.message
          else if (s.feathers === 0) message = 'No strength left to flap: glide, and hunt.'
          else if (s.aim && s.aim.alert > 0 && !rustling(s.aim)) message = 'It’s listening. Wait…'
          else message = `Stretch ${s.n + 1} of ${STRETCHES.length} · ${s.mice} mice`
        }
        return { score: scoreOf(), over: s.phase === 'over' || s.phase === 'dawn', message }
      },
      restart: reset,
      /** (to look at another season) */
      setSeason(name) {
        season = name
        art = artFor(name)
      },
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the night's snags, the ones you reached, and the mice; first light, if you saw it. */
  drawKeepsake(g, keepsake, w, h) {
    if (keepsake.marks) {
      // (an older page: the mice, as marks along your flight)
      const { marks = [], d = 0 } = keepsake
      g.fillStyle = '#5a4a3a'
      g.fillRect(3, h / 2, w - 6, 1)
      g.fillStyle = '#c8b090'
      for (const m of marks) g.fillRect(3 + (m / Math.max(1, d + HOME_X)) * (w - 6), h / 2 - 3, 1, 3)
      return
    }
    const { perches = 0, mice = 0, dawn = false } = keepsake
    if (dawn) {
      g.fillStyle = 'rgba(228,164,102,0.3)'
      g.fillRect(0, Math.round(h * 0.45), w, Math.round(h * 0.55))
    }
    g.fillStyle = '#2a2420'
    g.fillRect(2, h - 6, w - 4, 1)
    const at = (k) => Math.round(6 + (k * (w - 14)) / (STRETCHES.length - 1))
    const top = (k) => h - 22 - (k % 2) * 4
    for (let k = 0; k < STRETCHES.length; k += 1) {
      g.fillStyle = k < perches ? '#8a7a66' : '#3a3430'
      g.fillRect(at(k), top(k), 2, h - 6 - top(k))
    }
    if (perches > 0) {
      const x = at(perches - 1)
      const y = top(perches - 1)
      g.fillStyle = O.brown
      g.fillRect(x - 1, y - 6, 4, 6)
      g.fillStyle = O.eye
      g.fillRect(x, y - 5, 1, 1)
      g.fillRect(x + 2, y - 5, 1, 1)
    }
    g.fillStyle = '#c8b090'
    for (let k = 0; k < Math.min(mice, 24); k += 1) g.fillRect(3 + k * 3, h - 4, 2, 1)
  },
}
