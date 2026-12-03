/** Mirrors ROOMS in backend/app/services/world_service.py: a 3×3 grid in row-major order. */
export const ROOMS = [
  { id: 'clearing_1', name: 'Mossy Clearing' },
  { id: 'clearing_2', name: 'Fern Hollow' },
  { id: 'clearing_3', name: 'Twilight Grove' },
  { id: 'clearing_4', name: 'Stone Circle' },
  { id: 'clearing_5', name: 'Deep Shade' },
  { id: 'clearing_6', name: 'Bramble Edge' },
  { id: 'clearing_7', name: 'Elder Boughhall' },
  { id: 'clearing_8', name: 'Veilwood' },
  { id: 'clearing_9', name: 'Dimwater Reach' },
]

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
