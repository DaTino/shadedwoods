/**
 * Seeded randomness. Everything about a day's woods derives from one seed string, so the
 * same seed always grows the same woods. Each generation stage forks its own stream, so
 * tweaking one stage (say, trails) doesn't reshuffle the others (say, the stream).
 */

function hashString(str) {
  // xmur3
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^= h >>> 16) >>> 0
}

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeRng(seed) {
  const label = String(seed)
  const next = mulberry32(hashString(label))
  const rng = {
    next,
    range: (a, b) => a + (b - a) * next(),
    /** Integer in [a, b], inclusive. */
    int: (a, b) => Math.floor(a + (b - a + 1) * next()),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle: (arr) => {
      const out = [...arr]
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },
    /** An independent stream for one stage of generation. */
    fork: (name) => makeRng(`${label}/${name}`),
  }
  return rng
}

/** Smooth 1D value noise in [-1, 1]. */
export function makeNoise1D(rng) {
  const N = 256
  const values = Array.from({ length: N }, () => rng.range(-1, 1))
  return (x) => {
    const i = Math.floor(x)
    const f = x - i
    const t = f * f * (3 - 2 * f)
    const a = values[((i % N) + N) % N]
    const b = values[(((i + 1) % N) + N) % N]
    return a + (b - a) * t
  }
}
