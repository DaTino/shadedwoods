import { makeRng } from './rng.js'

/**
 * Every clearing the woods can grow: the pool. Each day's woods take nine of them (clearingsFor),
 * laid out on a 3×3 grid in row-major order. Mirrors POOL in backend/app/services/world_service.py.
 * A clearing keeps its id whichever day and cell it's in; its look is in clearings.js.
 */
export const CLEARING_POOL = [
  { id: 'clearing_1', name: 'Mossy Clearing' },
  { id: 'clearing_2', name: 'Fern Hollow' },
  { id: 'clearing_3', name: 'Twilight Grove' },
  { id: 'clearing_4', name: 'Stone Circle' },
  { id: 'clearing_5', name: 'Deep Shade' },
  { id: 'clearing_6', name: 'Bramble Edge' },
  { id: 'clearing_7', name: 'Elder Boughhall' },
  { id: 'clearing_8', name: 'Veilwood' },
  { id: 'clearing_9', name: 'Dimwater Reach' },
  { id: 'clearing_10', name: 'Tamarack Fen' },
  { id: 'clearing_11', name: 'The Drowned Wood' },
  { id: 'clearing_12', name: 'The Carried Stone' },
  { id: 'clearing_13', name: 'Ghost Forest' },
  { id: 'clearing_14', name: 'Cedar Tangle' },
  { id: 'clearing_15', name: 'Hemlock Falls' },
  { id: 'clearing_16', name: 'Northlight Heath' },
  { id: 'clearing_17', name: 'Seedsilk Meadow' },
  { id: 'clearing_18', name: 'Whispering Beeches' },
  { id: 'clearing_19', name: 'Coldbreath Sink' },
  { id: 'clearing_20', name: 'The Old Burn' },
  { id: 'clearing_21', name: 'Foxfire Clearing' },
  { id: 'clearing_22', name: 'Howling Ridge' },
]

export const CLEARINGS_A_DAY = 9

/** The first nine: the woods as they were before the pool. */
export const ROOMS = CLEARING_POOL.slice(0, CLEARINGS_A_DAY)

/**
 * Today's nine, in grid order (row by row from the north-west), from the day's seed: the same for
 * everyone. The server picks the same nine the same way (world_service.pick_clearings).
 */
export function clearingsFor(seed) {
  return makeRng(`${seed}/clearings`).shuffle(CLEARING_POOL).slice(0, CLEARINGS_A_DAY)
}

/** Copy for landmarks found at the ends of trails (the map itself only stores `kind`). */
export const LANDMARK_LABELS = {
  stone: 'A standing stone, furred with moss',
  mushrooms: 'A ring of pale mushrooms',
  hollow: 'A hollow oak, wide enough to sit inside',
  shrine: 'A small shrine, its candles long burnt out',
  log: 'A fallen log, soft with rot',
  well: 'An old well, still holding water',
  bank: 'The trail ends at the water',
}
