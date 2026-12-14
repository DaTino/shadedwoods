/**
 * Star figures for Join the Stars: the familiar shapes of the northern sky, each star given by its
 * J2000 position (degrees) and snapped to the woods' own star catalogue (sky/stars.json), so the
 * figure you join is drawn on the real stars over the knoll. And the meteor showers worth waiting
 * up for. Pure data and maths: no DOM, no Three.js.
 */

export const FIGURES = [
  {
    name: 'Orion',
    stars: [[88.79, 7.41], [81.28, 6.35], [83.0, -0.3], [84.05, -1.2], [85.19, -1.94], [86.94, -9.67], [78.63, -8.2], [83.78, 9.93]],
    edges: [[0, 1], [0, 4], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [0, 7], [1, 7]],
  },
  {
    name: 'The Plough',
    stars: [[165.93, 61.75], [165.46, 56.38], [178.46, 53.69], [183.86, 57.03], [193.51, 55.96], [200.98, 54.93], [206.89, 49.31]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
  },
  {
    name: 'Cassiopeia',
    stars: [[2.29, 59.15], [10.13, 56.54], [14.18, 60.72], [21.45, 60.24], [28.6, 63.67]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  {
    name: 'The Swan',
    stars: [[310.36, 45.28], [305.56, 40.26], [292.68, 27.96], [311.55, 33.97], [296.24, 45.13]],
    edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
  },
  {
    name: 'The Lyre',
    stars: [[279.23, 38.78], [281.19, 37.61], [283.63, 36.9], [284.74, 32.69], [282.52, 33.36]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
  },
  {
    name: 'The Bull',
    stars: [[68.98, 16.51], [67.15, 19.18], [65.73, 17.54], [64.95, 15.63], [60.17, 12.49], [81.57, 28.61], [84.41, 21.14]],
    edges: [[3, 2], [2, 1], [1, 5], [3, 0], [0, 6], [3, 4]],
  },
  {
    name: 'The Twins',
    stars: [[113.65, 31.89], [116.33, 28.03], [100.98, 25.13], [95.74, 22.51], [110.03, 21.98], [99.43, 16.4]],
    edges: [[0, 2], [2, 3], [1, 4], [4, 5], [0, 1]],
  },
  {
    name: 'The Lion',
    stars: [[152.09, 11.97], [151.83, 16.76], [154.99, 19.84], [154.17, 23.42], [148.19, 26.01], [146.46, 23.77], [168.53, 20.52], [177.26, 14.57], [168.56, 15.43]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [6, 7], [7, 8], [8, 0]],
  },
  {
    name: 'Perseus',
    stars: [[51.08, 49.86], [46.2, 53.51], [55.73, 47.79], [59.46, 40.01], [47.04, 40.96], [58.53, 31.88]],
    edges: [[1, 0], [0, 2], [2, 3], [3, 5], [0, 4]],
  },
  {
    name: 'The Charioteer',
    stars: [[79.17, 46.0], [89.88, 44.95], [89.93, 37.21], [81.57, 28.61], [74.25, 33.17], [75.49, 43.82]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]],
  },
  {
    name: 'The Great Square',
    stars: [[346.19, 15.21], [345.94, 28.08], [2.1, 29.09], [3.31, 15.18]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0]],
  },
  {
    name: 'The Great Dog',
    stars: [[101.29, -16.72], [95.67, -17.96], [105.94, -15.63], [107.1, -26.39], [104.66, -28.97], [111.02, -29.3]],
    edges: [[1, 0], [0, 2], [0, 3], [3, 4], [3, 5]],
  },
  {
    name: 'The Herdsman',
    stars: [[213.92, 19.18], [221.25, 27.07], [228.88, 33.31], [225.49, 40.39], [218.02, 38.31], [218.02, 30.37], [208.67, 18.4]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6]],
  },
  {
    name: 'The Little Bear',
    stars: [[37.95, 89.26], [263.05, 86.59], [251.49, 82.04], [236.01, 77.79], [222.68, 74.16], [230.18, 71.83], [244.38, 75.76]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
  },
  {
    name: 'Andromeda',
    stars: [[2.1, 29.09], [9.83, 30.86], [17.43, 35.62], [30.97, 42.33]],
    edges: [[0, 1], [1, 2], [2, 3]],
  },
]

const RAD = Math.PI / 180

/** Angle between two RA/Dec positions, in degrees. */
export function separation([ra1, dec1], [ra2, dec2]) {
  const c = Math.sin(dec1 * RAD) * Math.sin(dec2 * RAD) + Math.cos(dec1 * RAD) * Math.cos(dec2 * RAD) * Math.cos((ra1 - ra2) * RAD)
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD
}

/**
 * Snap every figure's stars to the catalogue ([[ra, dec, mag, bv]…]): the brightest catalogue star
 * within `within` degrees. Returns figures with `index` (catalogue rows) per star; a figure with a
 * star that can't be found is left out.
 */
export function matchFigures(catalogue, within = 0.6) {
  const out = []
  for (const fig of FIGURES) {
    const index = fig.stars.map((pos) => {
      let best = -1
      for (let i = 0; i < catalogue.length; i += 1) {
        const [ra, dec, mag] = catalogue[i]
        if (mag > 5 || Math.abs(dec - pos[1]) > within) continue
        if (separation([ra, dec], pos) > within) continue
        if (best < 0 || mag < catalogue[best][2]) best = i
      }
      return best
    })
    if (index.every((i) => i >= 0)) out.push({ ...fig, index })
  }
  return out
}

/** The meteor showers worth staying up for: peak (month, day), and how many to expect. */
export const SHOWERS = [
  { name: 'the Quadrantids', month: 1, day: 3, strength: 0.8 },
  { name: 'the Lyrids', month: 4, day: 22, strength: 0.4 },
  { name: 'the Eta Aquariids', month: 5, day: 6, strength: 0.4 },
  { name: 'the Perseids', month: 8, day: 12, strength: 1 },
  { name: 'the Orionids', month: 10, day: 21, strength: 0.5 },
  { name: 'the Leonids', month: 11, day: 17, strength: 0.4 },
  { name: 'the Geminids', month: 12, day: 14, strength: 1 },
  { name: 'the Ursids', month: 12, day: 22, strength: 0.3 },
]

/** Is a shower on tonight? -> {name, strength} (strongest at the peak, fading over about six days either side) or null. */
export function showerOn(date) {
  let best = null
  for (const s of SHOWERS) {
    for (const year of [date.getFullYear() - 1, date.getFullYear(), date.getFullYear() + 1]) {
      const peak = new Date(year, s.month - 1, s.day, 3)
      const days = Math.abs(date.getTime() - peak.getTime()) / 86400000
      if (days > 6) continue
      const strength = s.strength * (1 - days / 6.5)
      if (!best || strength > best.strength) best = { name: s.name, strength }
    }
  }
  return best
}
