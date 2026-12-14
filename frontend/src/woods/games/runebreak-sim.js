/**
 * Runebreak's rules, for the offline demo. The real game is run by the server
 * (backend/app/services/runebreak.py), so everyone in the Stone Circle sees the same round; this
 * mirrors it, number for number. Keep the two in step.
 *
 * The circle's centre is (0, 0) and its rim is at radius 1. Angles are atan2(y, x).
 */
export const TAU = Math.PI * 2
export const RIM = 1
export const SPARK_R = 0.03
export const STONES = 7
export const STONE_RING = 0.6
export const STONE_R = 0.1
export const LIVES = 3
export const PADDLE_HALF = 0.42
export const LATENCY_SLACK = 0.1
export const COUNTDOWN = 3
export const RELAUNCH = 1.2
export const CLEARED = 2.5
export const OVER = 4
const MAX_SPEEDUP = 1.3

export const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI
export const stoneAt = (i) => {
  const a = -Math.PI / 2 + (i * TAU) / STONES
  return [Math.cos(a) * STONE_RING, Math.sin(a) * STONE_RING]
}
export const runesFor = (level) => (level < 3 ? 2 : 3)
export const speedFor = (level) => Math.min(1, 0.5 + 0.08 * (level - 1))

export function createRunebreak(rng = Math.random) {
  const sim = {
    phase: 'idle',
    timer: 0,
    level: 0,
    lives: LIVES,
    score: 0,
    lit: new Array(STONES).fill(0),
    sparks: [], // [x, y, vx, vy]
    players: {}, // id -> {angle, start, width, half}
    order: [],

    startGame(ids) {
      sim.level = 1
      sim.score = 0
      sim.lives = LIVES
      startLevel(ids)
    },
    nextLevel(ids) {
      sim.level += 1
      startLevel(ids)
    },
    stop() {
      sim.phase = 'idle'
      sim.sparks = []
      sim.players = {}
      sim.order = []
    },

    setPlayers(ids) {
      const n = ids.length
      const old = sim.players
      sim.order = [...ids]
      sim.players = {}
      ids.forEach((pid, k) => {
        let start
        let width
        let half
        if (n === 1) {
          start = -Math.PI
          width = TAU
          half = PADDLE_HALF
        } else {
          width = TAU / n
          start = -Math.PI / 2 + k * width - width / 2
          half = Math.min(PADDLE_HALF, width * 0.35)
        }
        sim.players[pid] = { start, width, half, angle: old[pid]?.angle ?? start + width / 2 }
        sim.setPaddle(pid, sim.players[pid].angle)
      })
    },

    setPaddle(pid, angle) {
      const p = sim.players[pid]
      if (!p || !Number.isFinite(angle)) return
      if (p.width >= TAU) {
        p.angle = wrap(angle)
        return
      }
      let offset = (((angle - p.start) % TAU) + TAU) % TAU
      offset = Math.min(Math.max(offset, p.half), p.width - p.half)
      p.angle = wrap(p.start + offset)
    },

    ownerOf(angle) {
      const n = sim.order.length
      if (!n) return null
      if (n === 1) return sim.order[0]
      const first = sim.players[sim.order[0]]
      const k = Math.floor(((((angle - first.start) % TAU) + TAU) % TAU) / first.width)
      return sim.order[Math.min(k, n - 1)]
    },

    step(dt) {
      const events = []
      if (sim.phase === 'countdown' || sim.phase === 'relaunch') {
        sim.timer -= dt
        if (sim.timer <= 0) {
          sim.phase = 'playing'
          launch()
          events.push({ e: 'launch' })
        }
        return events
      }
      if (sim.phase === 'cleared' || sim.phase === 'over') {
        sim.timer -= dt
        return events
      }
      if (sim.phase !== 'playing') return events
      for (let k = 0; k < 2 && sim.phase === 'playing'; k += 1) move(dt / 2, events)
      return events
    },

    state() {
      return {
        phase: sim.phase,
        timer: Math.max(0, sim.timer),
        level: sim.level,
        lives: sim.lives,
        score: sim.score,
        runes: runesFor(Math.max(1, sim.level)),
        lit: [...sim.lit],
        sparks: sim.sparks.map((s) => [s[0], s[1]]),
        players: sim.order.map((id) => ({ id, ...sim.players[id] })),
      }
    },
  }

  function startLevel(ids) {
    sim.lit = new Array(STONES).fill(0)
    sim.sparks = []
    sim.setPlayers(ids)
    sim.phase = 'countdown'
    sim.timer = COUNTDOWN
  }

  function launch() {
    const a = rng() * TAU
    const s = speedFor(sim.level)
    sim.sparks = [[0, 0, Math.cos(a) * s, Math.sin(a) * s]]
  }

  function move(dt, events) {
    const runes = runesFor(sim.level)
    const base = speedFor(sim.level)
    for (const spark of [...sim.sparks]) {
      spark[0] += spark[2] * dt
      spark[1] += spark[3] * dt
      let [x, y, vx, vy] = spark
      for (let i = 0; i < STONES; i += 1) {
        const [sx, sy] = stoneAt(i)
        const dx = x - sx
        const dy = y - sy
        const d = Math.hypot(dx, dy)
        if (d >= STONE_R + SPARK_R || d === 0 || dx * vx + dy * vy >= 0) continue
        const nx = dx / d
        const ny = dy / d
        const dot = vx * nx + vy * ny
        vx -= 2 * dot * nx
        vy -= 2 * dot * ny
        x = sx + nx * (STONE_R + SPARK_R)
        y = sy + ny * (STONE_R + SPARK_R)
        if (sim.lit[i] < runes) {
          sim.lit[i] += 1
          sim.score += 10 * sim.level
          events.push({ e: 'rune', stone: i, n: sim.lit[i] })
          if (sim.level >= 3 && sim.sparks.length === 1 && rng() < 0.15) {
            const c = Math.cos(0.6)
            const s = Math.sin(0.6)
            sim.sparks.push([x, y, vx * c - vy * s, vx * s + vy * c])
            events.push({ e: 'split' })
          }
        } else {
          events.push({ e: 'stone', stone: i })
        }
        break
      }
      const r = Math.hypot(x, y)
      if (r >= RIM - SPARK_R && x * vx + y * vy > 0) {
        const angle = Math.atan2(y, x)
        const who = sim.ownerOf(angle)
        const p = who ? sim.players[who] : null
        if (p && Math.abs(wrap(angle - p.angle)) <= p.half + LATENCY_SLACK) {
          const nx = x / r
          const ny = y / r
          const dot = vx * nx + vy * ny
          vx -= 2 * dot * nx
          vy -= 2 * dot * ny
          const off = Math.max(-1, Math.min(1, wrap(angle - p.angle) / p.half))
          const turn = -off * 0.45
          const c = Math.cos(turn)
          const s = Math.sin(turn)
          ;[vx, vy] = [vx * c - vy * s, vx * s + vy * c]
          const speed = Math.min(Math.hypot(vx, vy) * 1.02, base * MAX_SPEEDUP)
          const k = speed / (Math.hypot(vx, vy) || 1)
          vx *= k
          vy *= k
          if (x * vx + y * vy >= 0) {
            vx = -nx * speed
            vy = -ny * speed
          }
          x = nx * (RIM - SPARK_R)
          y = ny * (RIM - SPARK_R)
          events.push({ e: 'paddle', who })
        }
      }
      spark.splice(0, 4, x, y, vx, vy)
      if (Math.hypot(x, y) > RIM + 0.1) sim.sparks.splice(sim.sparks.indexOf(spark), 1)
    }
    if (sim.lit.every((n) => n >= runes)) {
      sim.score += 50 * sim.level
      sim.phase = 'cleared'
      sim.timer = CLEARED
      sim.sparks = []
      events.push({ e: 'cleared', level: sim.level })
    } else if (!sim.sparks.length) {
      sim.lives -= 1
      events.push({ e: 'lost', lives: sim.lives })
      if (sim.lives <= 0) {
        sim.phase = 'over'
        sim.timer = OVER
        events.push({ e: 'over', score: sim.score })
      } else {
        sim.phase = 'relaunch'
        sim.timer = RELAUNCH
      }
    }
  }

  return sim
}

/**
 * A table for one, played locally (the offline demo): the same shape as the server's, so the
 * cabinet can't tell the difference. Call tick(dt) every frame.
 */
export function createLocalTable(me = 'me') {
  const sim = createRunebreak()
  let open = false
  let best = null
  let listener = null
  const events = []
  return {
    open() {
      open = true
      if (sim.phase === 'idle') sim.startGame([me])
    },
    close() {
      open = false
      sim.stop()
    },
    paddle(angle) {
      sim.setPaddle(me, angle)
    },
    onState(fn) {
      listener = fn
    },
    tick(dt) {
      if (!open) return
      events.push(...sim.step(dt))
      for (const e of events) {
        if (e.e === 'over') {
          best = Math.max(best ?? 0, sim.score)
          e.best = best
        }
      }
      if ((sim.phase === 'cleared' || sim.phase === 'over') && sim.timer <= 0) {
        if (sim.phase === 'cleared') sim.nextLevel([me])
        else sim.startGame([me])
      }
      listener?.({ ...sim.state(), role: 'player', you: me, best, events: events.splice(0) })
    },
  }
}
