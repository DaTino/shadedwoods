/**
 * What a night's play leaves behind, anonymously, for everyone in today's woods: tallies (gold
 * leaves caught under the elder, jars filled at the pool) and traces (lines drawn in the sky, ghost
 * leaves on the stream, cairns, lanterns set on the lake). From the server, or, in the offline demo
 * and the arcade, just this device's.
 */
import { addTally, getTally, getTraces, leaveTrace } from '../../api/client.js'

export function createTraces({ live, seed }) {
  if (live) {
    return {
      tally: (game, place) => getTally(game, place).catch(() => null),
      addTally: (game, place, amount) => addTally(game, place, amount).catch(() => null),
      list: (game, place) => getTraces(game, place).catch(() => []),
      leave: (game, place, data) => leaveTrace(game, place, data).catch(() => false),
    }
  }
  const key = `shadedwoods.traces.${seed}`
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(key) || '{}')
    } catch {
      return {}
    }
  }
  const write = (all) => {
    try {
      localStorage.setItem(key, JSON.stringify(all))
    } catch {
      // fine
    }
  }
  return {
    tally: async (game, place) => read().tallies?.[`${game}:${place}`] ?? 0,
    addTally: async (game, place, amount) => {
      const all = read()
      all.tallies ||= {}
      const k = `${game}:${place}`
      all.tallies[k] = (all.tallies[k] ?? 0) + Math.max(0, Math.round(amount))
      write(all)
      return all.tallies[k]
    },
    // offline, a trace counts as "yours" and as old enough to show (ghost leaves wait an hour live)
    list: async (game, place) => (read().traces?.[`${game}:${place}`] ?? []).map((data) => ({ data, mine: true })),
    leave: async (game, place, data) => {
      const all = read()
      all.traces ||= {}
      const k = `${game}:${place}`
      all.traces[k] = [...(all.traces[k] ?? []), data].slice(-20)
      write(all)
      return true
    },
  }
}
