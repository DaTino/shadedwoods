/**
 * Your field journal: personal bests (today's and all-time) and keepsakes from the woods' games.
 * Kept on this device only (localStorage), never sent anywhere.
 */
const KEY = 'shadedwoods.journal'

function read(storage) {
  try {
    const j = JSON.parse(storage.getItem(KEY) || 'null')
    return j && typeof j === 'object' && j.games ? j : { games: {} }
  } catch {
    return { games: {} }
  }
}

function write(storage, journal) {
  try {
    storage.setItem(KEY, JSON.stringify(journal))
  } catch {
    // storage full or off: the journal just won't be kept
  }
}

/**
 * Note a finished round. day: the woods' day (seed date). keepsake: small data for the game to draw.
 * Returns {newToday, newBest, today, best, plays}.
 */
export function recordRound(game, { day, score, keepsake = null }, storage = globalThis.localStorage) {
  const journal = read(storage)
  const g = (journal.games[game] ||= { plays: 0, today: null, best: null })
  g.plays += 1
  const entry = { day, score, keepsake }
  const newToday = !g.today || g.today.day !== day || score > g.today.score
  if (newToday) g.today = entry
  const newBest = !g.best || score > g.best.score
  if (newBest) g.best = entry
  write(storage, journal)
  return { newToday, newBest, today: g.today, best: g.best, plays: g.plays }
}

/** What the journal holds for a game: {plays, today, best} (today only if it's from this day). */
export function journalFor(game, day, storage = globalThis.localStorage) {
  const g = read(storage).games[game]
  if (!g) return { plays: 0, today: null, best: null }
  return { plays: g.plays, today: g.today?.day === day ? g.today : null, best: g.best }
}

/**
 * The arcade's practice journal: the same journal, kept under separate keys, so playtesting never
 * touches your real bests and keepsakes.
 */
export const practiceStorage = {
  getItem: (k) => globalThis.localStorage?.getItem(`${k}.arcade`) ?? null,
  setItem: (k, v) => globalThis.localStorage?.setItem(`${k}.arcade`, v),
  removeItem: (k) => globalThis.localStorage?.removeItem(`${k}.arcade`),
}
