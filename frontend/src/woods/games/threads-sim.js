/**
 * Threads in the Log, the rules: a mirror of backend/app/services/foxthreads.py (keep the two in
 * step). The server runs the rounds when shades play together in Foxfire Clearing; this runs them on
 * this device for the arcade and the offline demo, and lets the game draw a turn before the server
 * confirms it.
 *
 * The log is a grid, COLS across and ROWS down; cell (x, y) is grid[y * COLS + x]: '.' rotten wood,
 * 'k' a knot, 'd' a damp patch, or a digit for the thread whose glow is there ('0' the first).
 */
import { seeded } from './kit.js'

export const COLS = 38
export const ROWS = 22
export const STEP = 0.14
export const COUNTDOWN = 3
export const OVER = 4
export const LONGEST = 90
export const MIN_THREADS = 3
export const BURST = 4
export const WIN = 20
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
export const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' }
export const STARTS = [
  [3, 11, 'right'],
  [34, 10, 'left'],
  [19, 2, 'down'],
  [18, 19, 'up'],
  [3, 3, 'right'],
  [34, 18, 'left'],
  [3, 18, 'right'],
  [34, 3, 'left'],
]
export const isWisp = (id) => id.startsWith('wisp-')

export function createThreads(rand = Math.random) {
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1))
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const t = {
    phase: 'idle',
    timer: 0,
    round: 0,
    grid: Array(COLS * ROWS).fill('.'),
    threads: new Map(),
    acc: 0,
    age: 0,
    winner: null,

    at(x, y) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#'
      return t.grid[y * COLS + x]
    },
    free(x, y) {
      const c = t.at(x, y)
      return c === '.' || c === 'd'
    },

    startGame(ids) {
      t.round += 1
      layOut()
      t.threads = new Map()
      withWisps(ids).forEach((id, i) => t.threads.set(id, thread(i)))
      t.phase = 'countdown'
      t.timer = COUNTDOWN
      t.acc = 0
      t.age = 0
      t.winner = null
    },
    setPlayers(ids) {
      if (t.phase === 'countdown') {
        t.grid = t.grid.map((c) => (/\d/.test(c) ? '.' : c))
        t.threads = new Map()
        withWisps(ids).forEach((id, i) => t.threads.set(id, thread(i)))
        return
      }
      for (const [id, th] of t.threads) if (!isWisp(id) && !ids.includes(id)) th.alive = false
    },
    stop() {
      t.phase = 'idle'
      t.threads = new Map()
    },
    turn(id, dir) {
      const th = t.threads.get(id)
      if (!th || !th.alive || !DIRS[dir] || (t.phase !== 'countdown' && t.phase !== 'growing')) return false
      const last = th.queue.length ? th.queue[th.queue.length - 1] : th.dir
      if (dir === last || dir === OPPOSITE[last] || th.queue.length >= 2) return false
      th.queue.push(dir)
      return true
    },

    step(dt) {
      const events = []
      t.timer -= dt
      if (t.phase === 'idle' || t.phase === 'over') return events
      if (t.phase === 'countdown') {
        if (t.timer <= 0) {
          t.phase = 'growing'
          events.push({ e: 'grow', round: t.round })
        }
        return events
      }
      t.age += dt
      t.acc += dt
      while (t.acc >= STEP && t.phase === 'growing') {
        t.acc -= STEP
        advance(events)
      }
      if (t.phase === 'growing' && t.age >= LONGEST) over(events)
      return events
    },

    /** How much free wood can be reached from (x, y), up to a limit. */
    space(x, y, limit = 40) {
      if (!t.free(x, y)) return 0
      const seen = new Set([`${x},${y}`])
      const queue = [[x, y]]
      while (queue.length && seen.size < limit) {
        const [cx, cy] = queue.shift()
        for (const [dx, dy] of Object.values(DIRS)) {
          const k = `${cx + dx},${cy + dy}`
          if (!seen.has(k) && t.free(cx + dx, cy + dy)) {
            seen.add(k)
            queue.push([cx + dx, cy + dy])
          }
        }
      }
      return seen.size
    },

    state() {
      return {
        phase: t.phase,
        timer: t.timer,
        round: t.round,
        cols: COLS,
        rows: ROWS,
        grid: t.grid.join(''),
        winner: t.winner,
        threads: [...t.threads].map(([id, th]) => ({ id, i: th.i, x: th.x, y: th.y, dir: th.dir, alive: th.alive, len: th.len, wisp: isWisp(id) })),
      }
    },
  }

  const set = (x, y, c) => (t.grid[y * COLS + x] = c)
  const nearStart = (x, y) => STARTS.some(([sx, sy]) => Math.abs(x - sx) + Math.abs(y - sy) < 6)

  function layOut() {
    t.grid = Array(COLS * ROWS).fill('.')
    for (let n = int(4, 6); n > 0; n -= 1) {
      for (let tries = 0; tries < 30; tries += 1) {
        const [w, h] = pick([[2, 2], [3, 2], [2, 3]])
        const x = int(5, COLS - 6)
        const y = int(4, ROWS - 5)
        let near = false
        for (let i = 0; i < w; i += 1) for (let j = 0; j < h; j += 1) near ||= nearStart(x + i, y + j)
        if (near) continue
        for (let i = 0; i < w; i += 1) for (let j = 0; j < h; j += 1) set(x + i, y + j, 'k')
        break
      }
    }
    for (let n = 0; n < 6; n += 1) {
      for (let tries = 0; tries < 30; tries += 1) {
        const x = int(2, COLS - 3)
        const y = int(2, ROWS - 3)
        if (t.at(x, y) === '.' && !nearStart(x, y)) {
          set(x, y, 'd')
          break
        }
      }
    }
  }

  function withWisps(ids) {
    const out = ids.slice(0, STARTS.length)
    for (let k = 1; out.length < MIN_THREADS; k += 1) out.push(`wisp-${k}`)
    return out
  }

  function thread(i) {
    const [x, y, dir] = STARTS[i]
    set(x, y, String(i))
    return { i, x, y, dir, queue: [], alive: true, len: 1, burst: 0 }
  }

  function think() {
    for (const [id, th] of t.threads) {
      if (!isWisp(id) || !th.alive) continue
      const [dx, dy] = DIRS[th.dir]
      if (t.free(th.x + dx, th.y + dy) && t.space(th.x + dx, th.y + dy, 12) >= 12 && rand() > 0.06) continue
      const ways = Object.keys(DIRS).filter((d) => d !== OPPOSITE[th.dir])
      for (let i = ways.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rand() * (i + 1))
        ;[ways[i], ways[j]] = [ways[j], ways[i]]
      }
      let best = ways[0]
      for (const d of ways) if (t.space(th.x + DIRS[d][0], th.y + DIRS[d][1]) > t.space(th.x + DIRS[best][0], th.y + DIRS[best][1])) best = d
      th.queue = best === th.dir ? [] : [best]
    }
  }

  function advance(events) {
    think()
    for (const th of t.threads.values()) if (th.alive && th.queue.length) th.dir = th.queue.shift()
    move([...t.threads.values()].filter((th) => th.alive), events)
    const fast = [...t.threads.values()].filter((th) => th.alive && th.burst > 0)
    for (const th of fast) th.burst -= 1
    if (fast.length) move(fast, events)
    const alive = [...t.threads].filter(([, th]) => th.alive).map(([id]) => id)
    if (alive.length <= 1 && t.threads.size >= 2) {
      t.winner = alive[0] ?? null
      over(events)
    }
  }

  function move(movers, events) {
    const target = new Map(movers.map((th) => [th, [th.x + DIRS[th.dir][0], th.y + DIRS[th.dir][1]]]))
    const landing = new Map()
    for (const [x, y] of target.values()) landing.set(`${x},${y}`, (landing.get(`${x},${y}`) || 0) + 1)
    const idOf = new Map([...t.threads].map(([id, th]) => [th, id]))
    for (const th of movers) {
      const [x, y] = target.get(th)
      if (!t.free(x, y) || landing.get(`${x},${y}`) > 1) {
        th.alive = false
        events.push({ e: 'stop', who: idOf.get(th), len: th.len, x, y })
        continue
      }
      if (t.at(x, y) === 'd') {
        th.burst = BURST
        events.push({ e: 'damp', who: idOf.get(th) })
      }
      set(x, y, String(th.i))
      th.x = x
      th.y = y
      th.len += 1
    }
  }

  function over(events) {
    t.phase = 'over'
    t.timer = OVER
    const scores = {}
    for (const [id, th] of t.threads) if (!isWisp(id)) scores[id] = th.len + (id === t.winner ? WIN : 0)
    events.push({ e: 'over', winner: t.winner, scores })
  }

  return t
}

/**
 * A log on this device, for the arcade and the offline demo: the same face as the server's (open,
 * close, turn(dir), onState(fn), and tick(dt) to run it). bots: how many other shades (the arcade's
 * "shades present", to try the game with company); they grow as wisps do.
 */
export function createLocalLog(me = 'me', { bots = 0, day = 'today' } = {}) {
  let games = 0
  let rand = seeded(day, 'foxfire', games)
  const sim = createThreads(() => rand())
  const others = Array.from({ length: bots }, (_, i) => `wisp-shade-${i + 1}`)
  let open = false
  let best = null
  let listener = null
  const events = []

  function start() {
    games += 1
    rand = seeded(day, 'foxfire', games)
    sim.startGame([me, ...others])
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
    turn(dir) {
      sim.turn(me, dir)
    },
    onState(fn) {
      listener = fn
    },
    tick(dt) {
      if (!open) return
      const fresh = sim.step(dt)
      for (const e of fresh) {
        if (e.e === 'over' && e.scores[me] != null) {
          best = Math.max(best ?? 0, e.scores[me])
          e.best = best
        }
      }
      events.push(...fresh)
      if (sim.phase === 'over' && sim.timer <= 0) start()
      listener?.({ ...sim.state(), role: 'player', you: me, best, events: events.splice(0) })
    },
  }
}
