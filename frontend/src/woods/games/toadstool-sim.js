/**
 * Toadstool Hop's rules, on this device: for the arcade and the offline demo. The live game runs on
 * the server (backend/app/services/toadstools.py) so everyone in Dimwater Reach hops the same rounds;
 * this mirrors it, so keep the two in step.
 *
 * Twenty-one toadstools on a 5x5 grid (its corners are open water), each one of four kinds to begin
 * with; a fifth comes up at round 6, a sixth at 12, a seventh at 20. Every round a firefly lands on
 * one kind, and a moment later every other kind sinks. A frog still on one that sinks goes in with
 * it; three splashes and it's out. Each sinking a frog stays dry through scores a point.
 */
import { seeded } from './kit.js'

export const KINDS = ['red', 'brown', 'violet', 'pale', 'gold', 'blue', 'green']
export const NEW_KIND_AT = [6, 12, 20] // the rounds a fifth, sixth and seventh kind come up for
/** The kinds in the pool for a round: four to begin with, and one more at each of NEW_KIND_AT. */
export const kindsFor = (round) => KINDS.slice(0, 4 + NEW_KIND_AT.filter((r) => round >= r).length)
export const SIZE = 5
/** [col, row] of each toadstool, row by row, without the corners. */
export const CELLS = []
for (let r = 0; r < SIZE; r += 1) {
  for (let c = 0; c < SIZE; c += 1) if (!((c === 0 || c === SIZE - 1) && (r === 0 || r === SIZE - 1))) CELLS.push([c, r])
}
const INDEX = new Map(CELLS.map(([c, r], i) => [`${c},${r}`, i]))
export const cellAt = (c, r) => INDEX.get(`${c},${r}`) ?? null
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const START = [[2, 2], [1, 2], [3, 2], [2, 1], [2, 3], [1, 1], [3, 1], [1, 3], [3, 3], [2, 0], [2, 4], [0, 2], [4, 2]].map(([c, r]) => cellAt(c, r))
export const LIVES = 3
export const COUNTDOWN = 3
export const UNDER = 1.4
export const RISE = 0.9
export const OVER = 4
export const HOP = 0.2
const HOP_SLACK = 0.05
export const MAX_ROUNDS = 40

/** Seconds from the firefly landing to the sinking: a little shorter every round. */
export const warningFor = (n) => Math.max(1, 3 - 0.1 * (n - 1))
export const distance = (a, b) => Math.abs(CELLS[a][0] - CELLS[b][0]) + Math.abs(CELLS[a][1] - CELLS[b][1])

/** The neighbour of cell `from` in direction `dir`, or null. */
export function neighbour(from, dir) {
  const d = DIRS[dir]
  return d ? cellAt(CELLS[from][0] + d[0], CELLS[from][1] + d[1]) : null
}

export function createToadstools(rand = Math.random) {
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const p = {
    phase: 'idle', // idle | countdown | call | under | rise | over
    timer: 0,
    round: 0,
    safe: null,
    caps: [],
    sunk: CELLS.map(() => false),
    frogs: new Map(), // id -> {cell, frm, hop, lives, alive, swim, score}
    rested: false,
  }

  function sprout() {
    const first = kindsFor(1)
    const kinds = CELLS.map((_, i) => first[i % first.length])
    for (let i = kinds.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1))
      ;[kinds[i], kinds[j]] = [kinds[j], kinds[i]]
    }
    p.caps = kinds
    p.sunk = CELLS.map(() => false)
  }

  const frog = (cell) => ({ cell, frm: null, hop: 0, lives: LIVES, alive: true, swim: false, score: 0 })
  function freeStart() {
    const taken = new Set([...p.frogs.values()].map((f) => f.cell))
    return START.find((c) => !taken.has(c)) ?? START[p.frogs.size % START.length]
  }

  function call(events) {
    p.round += 1
    p.safe = pick([...new Set(p.caps)].sort())
    p.phase = 'call'
    p.timer = warningFor(p.round)
    events.push({ e: 'call', kind: p.safe, round: p.round })
  }

  function over(events) {
    p.phase = 'over'
    p.timer = OVER
    const scores = {}
    for (const [id, f] of p.frogs) if (f.alive) scores[id] = f.score
    events.push({ e: 'over', rested: p.rested, scores })
  }

  function sink(events) {
    p.phase = 'under'
    p.timer = UNDER
    p.sunk = p.caps.map((k) => k !== p.safe)
    events.push({ e: 'sink' })
    for (const [id, f] of p.frogs) {
      if (!f.alive) continue
      if (p.sunk[f.cell]) {
        f.lives -= 1
        f.swim = true
        events.push({ e: 'splash', who: id, cell: f.cell })
        if (f.lives <= 0) {
          f.alive = false
          events.push({ e: 'out', who: id, score: f.score })
        }
      } else {
        f.score += 1
      }
    }
    if (![...p.frogs.values()].some((f) => f.alive)) over(events)
  }

  function nearestDry(cell) {
    const dry = CELLS.map((_, i) => i).filter((i) => !p.sunk[i])
    const best = Math.min(...dry.map((i) => distance(cell, i)))
    return pick(dry.filter((i) => distance(cell, i) === best))
  }

  function rise(events) {
    for (const f of p.frogs.values()) {
      if (f.alive && f.swim) {
        const to = nearestDry(f.cell)
        Object.assign(f, { frm: f.cell, cell: to, hop: HOP, swim: false })
      }
    }
    // the sunk ones come back up as whichever kinds there are fewest of (a new kind, the first time it
    // comes up, is fewest of all)
    const kinds = kindsFor(p.round + 1)
    const counts = Object.fromEntries(kinds.map((k) => [k, 0]))
    p.caps.forEach((k, i) => !p.sunk[i] && (counts[k] += 1))
    p.caps.forEach((_, i) => {
      if (!p.sunk[i]) return
      const fewest = Math.min(...Object.values(counts))
      const kind = pick(kinds.filter((k) => counts[k] === fewest))
      p.caps[i] = kind
      counts[kind] += 1
    })
    if (kinds.length > kindsFor(p.round).length) events.push({ e: 'new', kind: kinds[kinds.length - 1], round: p.round + 1 })
    p.sunk = CELLS.map(() => false)
    p.safe = null
    p.phase = 'rise'
    p.timer = RISE
    events.push({ e: 'rise' })
  }

  return Object.assign(p, {
    startGame(ids) {
      p.round = 0
      p.safe = null
      p.rested = false
      sprout()
      p.frogs = new Map()
      for (const id of ids) p.frogs.set(id, frog(freeStart()))
      p.phase = 'countdown'
      p.timer = COUNTDOWN
    },
    setPlayers(ids) {
      for (const id of [...p.frogs.keys()]) if (!ids.includes(id)) p.frogs.delete(id)
      for (const id of ids) if (!p.frogs.has(id)) p.frogs.set(id, frog(freeStart()))
    },
    stop() {
      p.phase = 'idle'
      p.frogs = new Map()
    },
    hop(id, dir) {
      const f = p.frogs.get(id)
      if (!f || !f.alive || f.swim || f.hop > HOP_SLACK || p.phase === 'idle' || p.phase === 'over') return false
      const to = neighbour(f.cell, dir)
      if (to == null || p.sunk[to]) return false
      Object.assign(f, { frm: f.cell, cell: to, hop: HOP })
      return true
    },
    step(dt) {
      const events = []
      for (const f of p.frogs.values()) f.hop = Math.max(0, f.hop - dt)
      p.timer -= dt
      if (p.phase === 'idle' || p.phase === 'over' || p.timer > 0) return events
      if (p.phase === 'countdown') call(events)
      else if (p.phase === 'call') sink(events)
      else if (p.phase === 'under') rise(events)
      else if (p.phase === 'rise') {
        if (p.round >= MAX_ROUNDS) {
          p.rested = true
          over(events)
        } else call(events)
      }
      return events
    },
    state() {
      return {
        phase: p.phase,
        timer: p.timer,
        round: p.round,
        safe: p.safe,
        warning: p.phase === 'call' ? warningFor(p.round) : null,
        caps: [...p.caps],
        sunk: [...p.sunk],
        frogs: [...p.frogs].map(([id, f]) => ({ id, ...f })),
      }
    },
  })
}

/** The shortest way over toadstools still above water from `from` to any cell in `goals`: the first hop's direction, or null. */
export function wayTo(from, goals, sunk) {
  const want = new Set(goals)
  if (want.has(from)) return null
  const came = new Map([[from, null]])
  const queue = [from]
  while (queue.length) {
    const at = queue.shift()
    for (const dir of Object.keys(DIRS)) {
      const to = neighbour(at, dir)
      if (to == null || sunk[to] || came.has(to)) continue
      came.set(to, { at, dir })
      if (want.has(to)) {
        let step = to
        while (came.get(step).at !== from) step = came.get(step).at
        return came.get(step).dir
      }
      queue.push(to)
    }
  }
  return null
}

/**
 * A pond on this device, for the arcade and the offline demo: the same face as the server's (open,
 * close, hop(dir), onState(fn), and tick(dt) to run it). bots: how many other frogs (the arcade's
 * "shades present", to try the game with company): simple frogs that make for the right kind, a
 * little slowly, and now and then for the wrong one.
 */
export function createLocalPond(me = 'me', { bots = 0, day = 'today' } = {}) {
  let games = 0
  let rand = seeded(day, 'toadstool', games)
  const sim = createToadstools(() => rand())
  const others = Array.from({ length: bots }, (_, i) => ({ id: `frog-${i + 1}`, wait: 0, aim: null }))
  const ids = () => [me, ...others.map((b) => b.id)]
  let open = false
  let best = null
  let listener = null
  const events = []

  function start() {
    games += 1
    rand = seeded(day, 'toadstool', games)
    sim.startGame(ids())
  }

  function think(dt, fresh) {
    for (const bot of others) {
      const f = sim.frogs.get(bot.id)
      if (!f?.alive) continue
      if (fresh.some((e) => e.e === 'call')) {
        bot.wait = 0.35 + rand() * 0.8
        const here = [...new Set(sim.caps)]
        bot.aim = rand() < 0.12 ? here[Math.floor(rand() * here.length)] : sim.safe // now and then, the wrong one
      }
      if (sim.phase !== 'call' || !bot.aim || f.hop > 0) continue
      bot.wait -= dt
      if (bot.wait > 0) continue
      const goals = sim.caps.map((k, i) => (k === bot.aim ? i : -1)).filter((i) => i >= 0)
      const dir = wayTo(f.cell, goals, sim.sunk)
      if (dir) sim.hop(bot.id, dir)
      bot.wait = 0.05 + rand() * 0.15
    }
  }

  return {
    open() {
      open = true
      if (sim.phase === 'idle') start()
    },
    close() {
      open = false
      sim.stop()
    },
    hop(dir) {
      if (sim.hop(me, dir)) events.push({ e: 'hop', who: me })
    },
    onState(fn) {
      listener = fn
    },
    tick(dt) {
      if (!open) return
      const fresh = sim.step(dt)
      think(dt, fresh)
      for (const e of fresh) {
        if (e.e === 'out' || e.e === 'over') {
          const score = e.e === 'out' ? (e.who === me ? e.score : null) : e.scores[me]
          if (score != null) best = Math.max(best ?? 0, score)
          e.best = best
        }
      }
      events.push(...fresh)
      if (sim.phase === 'over' && sim.timer <= 0) start()
      listener?.({ ...sim.state(), role: 'player', you: me, best, events: events.splice(0) })
    },
  }
}
