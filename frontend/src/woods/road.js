/**
 * Out on the road between the clearings: your lantern, the few set greetings, and the faint lights
 * of other travellers. The rules live on the server (backend/app/ws/road.py); the numbers here
 * mirror it so the controls can say what will happen.
 *
 * Raised lanterns see each other, named; a lowered one sees no one up close and isn't seen. Out
 * here you can only greet: conversations are for the clearings.
 */

export const RELIGHT_SECONDS = 10 // a lowered lantern can be raised again after this
export const GREET_GAP_SECONDS = 3 // one greeting this often
export const GREET_RANGE = 24 // greet anyone whose name you can read
export const EDGE_MARGIN = 14 // by a glade's mouth (beyond its radius) your distant light is hidden
export const WHERE_EVERY_MS = 200 // how often you tell the server where you're walking
export const FAR = { min: 34, max: 140 } // distant lights fade in and out at these distances

/** The set greetings, numbered as the server knows them. Index 0 is a wave: no words at all. */
export const GREETINGS = ['wave', 'good_day', 'over_here', 'follow_me', 'come_sit', 'safe_wandering']
export const INVITE = GREETINGS.indexOf('come_sit')

function goodDay(hour) {
  if (hour >= 4 && hour < 12) return 'Good morning.'
  if (hour >= 12 && hour < 17) return 'Good afternoon.'
  return 'Good evening.'
}

/**
 * What a greeting says. hour: the time of day (0-23); clearing: the name of the clearing an
 * invitation names (if it names one). A wave says nothing: null.
 */
export function greetingWords(phrase, { hour = 20, clearing = null } = {}) {
  switch (GREETINGS[phrase]) {
    case 'good_day':
      return goodDay(hour)
    case 'over_here':
      return 'Over here!'
    case 'follow_me':
      return 'Follow me.'
    case 'come_sit':
      return clearing ? `Come and sit at ${clearing}.` : 'Come and sit by a fire.'
    case 'safe_wandering':
      return 'Safe wandering.'
    default:
      return null
  }
}

/** How a greeting appears on its button. */
export function greetingLabel(phrase, context) {
  return greetingWords(phrase, context) ?? 'Wave'
}

const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** How bright a distant light is at distance d: it fades out far away, and again as you come close. */
export function farAlpha(d, { min, max } = FAR) {
  return smoothstep(max, max - 25, d) * smoothstep(min, min + 16, d)
}

/**
 * The server's distant lights arrive a few times a second, unnamed and in no order. This eases them
 * between updates: each new light takes over the nearest one already shown, new ones fade in and
 * lost ones fade out, so they drift rather than jump.
 */
export function createFarLights({ match = 10, fadePerSecond = 1.5, ease = 5 } = {}) {
  let shown = [] // {x, z, tx, tz, fade, live}
  let last = null

  return {
    /** list: [{x, z}] from the server (a new array each update). */
    set(list) {
      if (list === last) return
      last = list
      const free = new Set(shown.filter((l) => l.live))
      for (const l of shown) l.live = false
      for (const p of list) {
        let best = null
        let bestD = match
        for (const l of free) {
          const d = Math.hypot(l.tx - p.x, l.tz - p.z)
          if (d < bestD) [best, bestD] = [l, d]
        }
        if (best) {
          free.delete(best)
          Object.assign(best, { tx: p.x, tz: p.z, live: true })
        } else {
          shown.push({ x: p.x, z: p.z, tx: p.x, tz: p.z, fade: 0, live: true })
        }
      }
    },

    step(dt) {
      const k = Math.min(1, dt * ease)
      for (const l of shown) {
        l.x += (l.tx - l.x) * k
        l.z += (l.tz - l.z) * k
        l.fade = Math.max(0, Math.min(1, l.fade + (l.live ? dt : -dt) * fadePerSecond))
      }
      shown = shown.filter((l) => l.live || l.fade > 0)
    },

    /** [{x, z, alpha}] as seen from `at`. */
    visible(at) {
      return shown.map((l) => ({ x: l.x, z: l.z, alpha: l.fade * farAlpha(Math.hypot(l.x - at.x, l.z - at.z)) })).filter((l) => l.alpha > 0.01)
    },

    clear() {
      shown = []
      last = null
    },
  }
}

/** Whether a point is by a glade's mouth (or inside one): clearings [{x, z, r}]. */
export function byAGlade(clearings, x, z, margin = EDGE_MARGIN) {
  return clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + margin)
}

/** The nearest clearing whose name you know: [{id, name, x, z}], known: Set of ids. */
export function nearestKnown(clearings, known, at) {
  let best = null
  let bestD = Infinity
  for (const c of clearings) {
    if (!known.has(c.id)) continue
    const d = Math.hypot(c.x - at.x, c.z - at.z)
    if (d < bestD) [best, bestD] = [c, d]
  }
  return best
}
