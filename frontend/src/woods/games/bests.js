/**
 * Tonight's best at a place: an anonymous number shared by everyone in today's woods (from the
 * server), or, in the offline demo, just this device's.
 */
import { getBest, submitScore } from '../../api/client.js'

export function createBests({ live, seed }) {
  if (live) {
    return {
      get: (game, place) => getBest(game, place).catch(() => null),
      submit: (game, place, score) => submitScore(game, place, score).catch(() => null),
    }
  }
  const key = `shadedwoods.bests.${seed}`
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(key) || '{}')
    } catch {
      return {}
    }
  }
  return {
    get: async (game, place) => read()[`${game}:${place}`] ?? null,
    submit: async (game, place, score) => {
      const all = read()
      const k = `${game}:${place}`
      all[k] = Math.max(all[k] ?? 0, Math.round(score))
      try {
        localStorage.setItem(key, JSON.stringify(all))
      } catch {
        // fine
      }
      return all[k]
    },
  }
}
