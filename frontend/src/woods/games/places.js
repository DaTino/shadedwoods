/**
 * Where the games are found in the woods, and when they're open. No menus: you walk up to a place
 * and a prompt offers its game. Pure (no Three.js, no DOM), so it can be tested in Node.
 */
import { landingAt } from '../shore.js'

const NIGHT = 0.35 // light.day below this: dark enough
const DUSK = 0.6
const STARLIGHT = 0.2

/** Games in the clearings (once you're in, and the clearing's open). */
export const CLEARING_GAMES = {
  clearing_1: { id: 'fireflyjar', label: 'Firefly Jar', when: NIGHT, note: 'The fireflies come out after dusk.' },
  clearing_3: { id: 'wisps', label: 'Wisp Line' },
  clearing_4: { id: 'runebreak', label: 'Play Runebreak' },
  clearing_5: { id: 'darkness', label: 'Hold Back the Dark', when: NIGHT, note: 'The dark comes after dusk. Come back then.' },
  clearing_6: { id: 'bramble', label: 'The Bramble Run' },
  clearing_7: { id: 'goldenfall', label: 'The Golden Fall' },
}

/** Games at the minor places (on the days those places are in the woods). */
export const SITE_GAMES = {
  lantern: { id: 'moth', label: 'Moth to the Lantern', when: NIGHT, note: "By day the lantern's light is lost. Come back at dusk." },
  mushrooms: { id: 'ringdance', label: 'The Ring Dance', when: NIGHT, note: 'The caps only glow at night.' },
  mirror: { id: 'twolights', label: 'Two Lights', when: NIGHT, note: 'The pool holds the sky best at night.' },
  chimney: { id: 'woodpile', label: 'The Woodpile', when: DUSK, note: 'Come back at dusk, when a fire would be welcome.' },
  graves: { id: 'statues', label: 'Statues' },
}

/**
 * Where cairns are built: one spot on each stretch of boulder shore (16 stretches round the
 * island), and one on the top of the knoll. [{place, x, z}]
 */
export function cairnSpots({ shore, stream, summit }) {
  const spots = []
  for (let k = 0; k < 16; k += 1) {
    for (let j = 1; j < 8; j += 1) {
      const bearing = ((k + j / 8) / 16) * Math.PI * 2 - Math.PI
      const stand = landingAt(shore, stream, bearing).stand
      const at = shore.at(stand.x, stand.z)
      if (at.kind !== 'boulders') continue
      // a few steps up the beach from where a boat would land
      const dx = stand.x + Math.cos(stand.yaw) * 1.5
      const dz = stand.z + Math.sin(stand.yaw) * 1.5
      spots.push({ place: `cairn-${k}`, x: dx, z: dz })
      break
    }
  }
  if (summit) spots.push({ place: 'cairn-knoll', x: summit.x + 3.2, z: summit.z + 1.5 })
  return spots
}

const open = (spec, day) => (spec.when == null || day < spec.when ? { ...spec, available: true } : { ...spec, available: false })

/**
 * Is there a game here? -> {id, label, available, note, place, spot?} or null.
 * at: {x, z, yaw}; here: the clearing you're in (or null); chatOpen: can you take part there;
 * atSummit; day: light.day (0 night … 1 noon); sites; cairns (from cairnSpots); myBoat {x, z} or
 * null; skipping, leafboats: their spotAt()s.
 */
export function findGameAt({ at, here, chatOpen, atSummit, summit, day, sites, cairns = [], myBoat = null, skipping = null, leafboats = null }) {
  if (here && CLEARING_GAMES[here.id] && chatOpen) return { ...open(CLEARING_GAMES[here.id], day), place: here.id }
  for (const site of sites) {
    const spec = SITE_GAMES[site.kind]
    if (spec && Math.hypot(site.x - at.x, site.z - at.z) < site.clear + 1.5) return { ...open(spec, day), place: site.id }
  }
  const cairn = cairns.find((c) => Math.hypot(c.x - at.x, c.z - at.z) < 2.6)
  if (cairn) return { id: 'cairn', label: 'Build a cairn', available: true, place: cairn.place, spot: cairn }
  if (atSummit && summit && Math.hypot(summit.x - at.x, summit.z - at.z) < summit.r) {
    return day < STARLIGHT
      ? { id: 'stars', label: 'Join the Stars', available: true, place: 'knoll' }
      : { id: 'stars', label: 'Join the Stars', available: false, note: "Come back when it's dark enough for stars.", place: 'knoll' }
  }
  if (myBoat && Math.hypot(myBoat.x - at.x, myBoat.z - at.z) < 3.5) return { id: 'rowing', label: 'Row out into the dark', available: true, place: 'lake' }
  const bridge = leafboats?.spotAt(at.x, at.z)
  if (bridge) return { id: 'leafboats', label: 'Drop a leaf from the bridge', available: true, place: bridge.place, spot: bridge }
  const beach = skipping?.spotAt(at.x, at.z, at.yaw)
  if (beach) return { id: 'skipping', label: 'Skip a stone', available: true, place: beach.place, spot: beach }
  return null
}
