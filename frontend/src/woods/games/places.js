/**
 * Where the games are found in the woods, and when they're open. No menus: you walk up to a place
 * and a prompt offers its game. Pure (no Three.js, no DOM), so it can be tested in Node.
 */
import { landingAt } from '../shore.js'

const NIGHT = 0.35 // light.day below this: dark enough
const DUSK = 0.6
const STARLIGHT = 0.2

/** Games in the clearings (offered once you've sat down there). */
export const CLEARING_GAMES = {
  clearing_1: { id: 'fireflyjar', label: 'Firefly Jar', when: NIGHT, note: 'The fireflies come out after dusk.' },
  clearing_3: { id: 'wisps', label: 'Wisp Line' },
  clearing_4: { id: 'runebreak', label: 'Play Runebreak' },
  clearing_5: { id: 'darkness', label: 'Hold Back the Dark', when: NIGHT, note: 'The dark comes after dusk. Come back then.' },
  clearing_6: { id: 'bramble', label: 'The Bramble Run' },
  clearing_7: { id: 'goldenfall', label: 'The Golden Fall' },
  clearing_2: { id: 'fiddleheads', label: 'Watch the fiddleheads' },
  clearing_8: { id: 'lamplighter', label: 'Light the lamps', when: DUSK, note: 'The lamps are lit at dusk. Come back then.' },
  clearing_9: { id: 'toadstool', label: 'Toadstool Hop', when: NIGHT, note: 'The caps only glow at night.' },
  clearing_10: { id: 'lastplanks', label: 'Cross the fen' },
  clearing_11: { id: 'fishing', label: 'Fish from the dam' },
  clearing_12: { id: 'topofstone', label: 'Climb the stone' },
  clearing_13: { id: 'windsand', label: 'Build the dune' },
  clearing_14: { id: 'wayout', label: 'Rise with the smoke' },
  clearing_15: { id: 'upstream', label: 'Leap up the falls' },
  clearing_16: { id: 'northlight', label: 'Call the northern lights', when: NIGHT, note: 'The northern lights only come by night.' },
  clearing_17: { id: 'letgo', label: 'Ride a milkweed seed' },
  clearing_18: { id: 'whispers', label: 'Listen to the beeches' },
  clearing_19: { id: 'echo', label: 'Fly into the cave', when: DUSK, note: 'The bats come out at dusk.' },
  clearing_20: { id: 'embervine', label: 'Jump the Ember Vine' },
  clearing_21: { id: 'foxfire', label: 'Grow through the log', when: NIGHT, note: 'The foxfire only shows in the dark.' },
  clearing_22: { id: 'howl', label: 'Answer the howl', when: NIGHT, note: 'Nothing howls by day. Come back at night.' },
}

/** Games at the minor places (on the days those places are in the woods). */
export const SITE_GAMES = {
  lantern: { id: 'moth', label: 'Moth to the Lantern', when: NIGHT, note: "By day the lantern's light is lost. Come back at dusk." },
  mushrooms: { id: 'ringnight', label: 'Step into the ring', when: NIGHT, note: 'The ring only dances at night.' },
  mirror: { id: 'twolights', label: 'Two Lights', when: NIGHT, note: 'The pool holds the sky best at night.' },
  chimney: { id: 'woodpile', label: 'The Woodpile', when: DUSK, note: 'Come back at dusk, when a fire would be welcome.' },
  graves: { id: 'statues', label: 'Statues' },
  stone: { id: 'rubbing', label: 'Fill the runes with rain' },
  hollow: { id: 'cache', label: 'Be the squirrel' },
  shrine: { id: 'candle', label: 'Keep the candle', when: NIGHT, note: 'The candle is lit at night.' },
  log: { id: 'underlog', label: 'Roll the log' },
  well: { id: 'wishingwell', label: 'Go down the well' },
  signpost: { id: 'paths', label: 'Lay the moving paths' },
  bench: { id: 'stillness', label: 'Sit, and keep still', when: DUSK, note: 'Come back at dusk, when the woods wake up.' },
  bell: { id: 'bellrope', label: 'Play the bells' },
  ribbons: { id: 'ribbons', label: 'Toss a ribbon' },
  owl: { id: 'owlglide', label: 'Glide with the owl', when: NIGHT, note: 'The owl hunts at night.' },
  scarecrow: { id: 'scarecrow', label: 'Step inside the scarecrow', when: DUSK, note: 'They come out of the trees at dusk.' },
  birches: { id: 'birches', label: 'Watch the birches' },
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

/** The clearing's own game, for those sitting in it: {id, label, available, note, place} or null. */
export const clearingGameAt = (clearingId, day) => (CLEARING_GAMES[clearingId] ? { ...open(CLEARING_GAMES[clearingId], day), place: clearingId } : null)

/**
 * Is there a game right where you're standing? -> {id, label, available, note, place, spot?} or null.
 * (A clearing's own game isn't one of these: see clearingGameAt.)
 * at: {x, z, yaw}; atSummit; day: light.day (0 night … 1 noon); sites; cairns (from cairnSpots); myBoat {x, z} or
 * null; skipping, leafboats, stepping: their spotAt()s. A minor place's game comes with its site.
 */
export function findGameAt({ at, atSummit, summit, day, sites, cairns = [], myBoat = null, skipping = null, leafboats = null, stepping = null }) {
  for (const site of sites) {
    const spec = SITE_GAMES[site.kind]
    if (spec && Math.hypot(site.x - at.x, site.z - at.z) < site.clear + 1.5) return { ...open(spec, day), place: site.id, site }
  }
  const cairn = cairns.find((c) => Math.hypot(c.x - at.x, c.z - at.z) < 2.6)
  if (cairn) return { id: 'cairn', label: 'Build a cairn', available: true, place: cairn.place, spot: cairn }
  if (atSummit && summit && Math.hypot(summit.x - at.x, summit.z - at.z) < summit.r) {
    return day < STARLIGHT
      ? { id: 'stars', label: 'Join the Stars', available: true, place: 'knoll' }
      : { id: 'stars', label: 'Join the Stars', available: false, note: "Come back when it's dark enough for stars.", place: 'knoll' }
  }
  if (myBoat && Math.hypot(myBoat.x - at.x, myBoat.z - at.z) < 3.5) return { id: 'rowing', label: 'Row out into the dark', available: true, place: 'lake' }
  const stones = stepping?.spotAt(at.x, at.z)
  if (stones) return { id: 'steppingstones', label: 'Hop the stepping stones', available: true, place: stones.place, spot: stones }
  const bridge = leafboats?.spotAt(at.x, at.z)
  if (bridge) return { id: 'leafboats', label: 'Drop a leaf from the bridge', available: true, place: bridge.place, spot: bridge }
  const beach = skipping?.spotAt(at.x, at.z, at.yaw)
  if (beach) return { id: 'skipping', label: 'Skip a stone', available: true, place: beach.place, spot: beach }
  return null
}
