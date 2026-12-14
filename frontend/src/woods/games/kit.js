/**
 * Small shared helpers for the woods' cabinet games: seeded randomness, rounds that everyone present
 * shares (by the clock), the dithered and banded pixel look, and a few drawing shortcuts.
 * No game rules here.
 */

/** FNV-1a: a string to a 32-bit seed. */
export function hashString(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** A small, fast seeded generator (mulberry32): () => [0, 1). */
export function makeRand(seed) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Seeded from any parts: seeded('2026-12-09', 'bramble') gives everyone today's maze. */
export const seeded = (...parts) => makeRand(hashString(parts.join('/')))

/**
 * A stream of moments shared by everyone playing at a place at the same time. The clock is cut
 * into slots of `period` seconds; each slot has its own seeded randomness, the same for everyone.
 * poll(now) returns every slot begun since the last poll, as {slot, rand, at} (at: seconds ago).
 * Games spawn from these, so two people playing side by side see the same leaves fall.
 */
export function sharedClock({ day, place, game, period, now = () => Date.now() }) {
  let last = Math.floor(now() / 1000 / period)
  return {
    poll() {
      const t = now() / 1000
      const current = Math.floor(t / period)
      const out = []
      for (let slot = Math.max(last + 1, current - 20); slot <= current; slot += 1) {
        out.push({ slot, rand: seeded(day, place, game, slot), at: t - slot * period })
      }
      last = current
      return out
    },
  }
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const TAU = Math.PI * 2

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** Ordered-dither offset for a pixel, in [-0.5, 0.5). */
export const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5

/** Parse '#rrggbb' to [r, g, b]. */
export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * A colour from a ramp of stops [[t, '#hex'], …] at t, banded into a few steps and dithered at
 * (x, y): the woods' look, where light falls off in bands rather than smoothly.
 */
export function banded(stops, t, x, y, { bands = 3, spread = 0.08 } = {}) {
  const tt = t + dither(x, y) * spread
  let k = 0
  while (k < stops.length - 2 && tt > stops[k + 1][0]) k += 1
  const [t0, a] = stops[k]
  const [t1, b] = stops[k + 1]
  const f = clamp((tt - t0) / (t1 - t0), 0, 1)
  const step = Math.round(f * bands) / bands
  const ca = typeof a === 'string' ? rgb(a) : a
  const cb = typeof b === 'string' ? rgb(b) : b
  return [0, 1, 2].map((i) => Math.round(ca[i] + (cb[i] - ca[i]) * step))
}

/** Paint a canvas pixel by pixel: fn(x, y) => [r, g, b] (or [r, g, b, a]). */
export function paint(w, h, fn) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  const img = g.createImageData(w, h)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const col = fn(x, y)
      if (!col) continue
      const i = (y * w + x) * 4
      img.data[i] = col[0]
      img.data[i + 1] = col[1]
      img.data[i + 2] = col[2]
      img.data[i + 3] = col[3] ?? 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

/** A blank canvas to draw into once (sprites, backdrops). */
export function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  g.imageSmoothingEnabled = false
  draw?.(g)
  return c
}

export function px(g, x, y, color, w = 1, h = 1) {
  g.fillStyle = color
  g.fillRect(Math.round(x), Math.round(y), w, h)
}

/** A filled pixel disc. */
export function disc(g, cx, cy, r, color) {
  g.fillStyle = color
  const x0 = Math.round(cx)
  const y0 = Math.round(cy)
  for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy += 1) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
    g.fillRect(x0 - half, y0 + dy, half * 2 + 1, 1)
  }
}

/** A one-pixel line (Bresenham). */
export function line(g, x0, y0, x1, y1, color) {
  g.fillStyle = color
  let x = Math.round(x0)
  let y = Math.round(y0)
  const xe = Math.round(x1)
  const ye = Math.round(y1)
  const dx = Math.abs(xe - x)
  const dy = -Math.abs(ye - y)
  const sx = x < xe ? 1 : -1
  const sy = y < ye ? 1 : -1
  let err = dx + dy
  for (let i = 0; i < 2000; i += 1) {
    g.fillRect(x, y, 1, 1)
    if (x === xe && y === ye) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
}

/** A soft glow: rings of fading colour, dithered so it stays pixel art. */
export function glow(g, cx, cy, r, [cr, cg, cb], strength = 1) {
  for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy += 1) {
    for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx += 1) {
      const d = Math.hypot(dx, dy) / r
      if (d >= 1) continue
      const x = Math.round(cx) + dx
      const y = Math.round(cy) + dy
      const a = Math.round((1 - d) * 3 * strength + dither(x, y) * 1.2) / 3
      if (a <= 0) continue
      g.fillStyle = `rgba(${cr},${cg},${cb},${Math.min(0.85, a * 0.45)})`
      g.fillRect(x, y, 1, 1)
    }
  }
}

/**
 * A count kept on this device across rounds (nights kept, leaves pressed). add: how many to add.
 * Returns the new total. storage defaults to localStorage; the arcade passes its own.
 */
export function deviceCount(name, add = 0, storage = globalThis.localStorage) {
  const key = `shadedwoods.count.${name}`
  let n = 0
  try {
    n = Number(storage?.getItem(key) || 0) || 0
    if (add) storage?.setItem(key, String(n + add))
  } catch {
    // fine: it just won't be kept
  }
  return n + add
}

/** A note on the woods' pentatonic scale, from a base pitch: step 0, 1, 2, … */
export const PENTATONIC = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3]
export const note = (step, base = 261.6) => base * PENTATONIC[((step % 5) + 5) % 5] * 2 ** Math.floor(step / 5)

/**
 * 'night', 'dusk' or 'day': from the woods' own sky (dayLight, 0 midnight … 1 noon) when a game is
 * played there, or from the clock (in the arcade).
 */
export function timeOfDay(now = () => Date.now(), dayLight) {
  if (typeof dayLight === 'number') return dayLight < 0.15 ? 'night' : dayLight < 0.5 ? 'dusk' : 'day'
  const h = new Date(now()).getHours()
  return h >= 20 || h < 5 ? 'night' : (h >= 17 && h < 20) || (h >= 5 && h < 7) ? 'dusk' : 'day'
}

/** A shade (you, in most games): a pale figure standing at (x, y) (its feet), w pixels wide. */
export function shadeFigure(g, x, y, { color = '#d8d0c4', head = '#ece6da', alpha = 1 } = {}) {
  g.globalAlpha = alpha
  px(g, x - 1, y - 9, color, 3, 7)
  px(g, x - 1, y - 10, head, 2, 1)
  px(g, x - 1, y - 2, '#6a6258', 1, 2)
  px(g, x + 1, y - 2, '#6a6258', 1, 2)
  g.globalAlpha = 1
}
