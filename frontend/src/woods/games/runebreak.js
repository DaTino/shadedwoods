/**
 * Runebreak (the Stone Circle): a spark bounces round inside the ring of standing stones, and you
 * hold a lantern on the rim to keep it in. Each strike on a stone lights a rune; light them all to
 * clear the level. Played together: everyone in the circle guards their own arc of the rim. The
 * round itself runs elsewhere (the server, or the offline demo's local table): this draws it, and
 * moves your lantern.
 *
 * The haunting: now and then, after the last rune, the fire spits one more spark. It isn't yours,
 * and nobody else sees it.
 */
import { shadeColor } from '../../utils/colors.js'
import { STONES, stoneAt, TAU, wrap } from './runebreak-sim.js'

const S = 160
const C = 80
const R = 70 // the rim, in screen pixels
export const STONE_NOTES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4] // the stones ring in a pentatonic run

/** The clearing's floor and the rim, painted once. */
function floorCanvas() {
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const g = c.getContext('2d')
  g.fillStyle = '#05060d'
  g.fillRect(0, 0, S, S)
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const d = Math.hypot(x - C, y - C)
      if (d > R) continue
      const n = (x * 7 + y * 13 + ((x * y) % 5)) % 9
      g.fillStyle = d < 14 ? '#1b1520' : n === 0 ? '#2f2826' : n < 3 ? '#26201f' : '#1e1a1d'
      g.fillRect(x, y, 1, 1)
    }
  }
  g.fillStyle = '#3a3346'
  for (let a = 0; a < TAU; a += 0.05) g.fillRect(Math.round(C + Math.cos(a) * (R + 2)), Math.round(C + Math.sin(a) * (R + 2)), 1, 1)
  return c
}

export const RUNEBREAK = {
  id: 'runebreak',
  title: 'Runebreak',
  size: [S, S],
  help: 'Move your lantern with the mouse or touch (or ← →) · keep the spark in',
  fieldNote: 'Some stones really do ring like bells when struck.',
  sounds: ['fire', 'strike', 'knock', 'hiss'],
  continuous: true, // rounds follow one another; leave when you like
  scoredByServer: true,

  /** net: {open(), close(), paddle(angle), onState(fn), tick?(dt)} */
  create({ sound, finish, net }) {
    const floor = floorCanvas()
    let state = null
    let prev = null
    let recvAt = 0
    let prevAt = 0
    let angle = Math.PI / 2 // your lantern (bottom of the circle)
    let sentAngle = null
    let sentAt = 0
    const flashes = new Array(STONES).fill(0)
    let ghost = null // the spark that isn't yours
    let levelOrder = [] // the order the runes were lit in, this level
    let lastOrder = []
    let message = ''
    let clears = 0

    net.onState((s) => {
      prev = state
      prevAt = recvAt
      state = s
      recvAt = performance.now()
      for (const e of s.events || []) {
        if (e.e === 'rune') {
          flashes[e.stone] = 1
          levelOrder.push(e.stone)
          sound.play('strike', { volume: 0.55, rate: STONE_NOTES[e.stone] })
        } else if (e.e === 'stone') {
          flashes[e.stone] = 0.5
          sound.play('strike', { volume: 0.25, rate: STONE_NOTES[e.stone] * 0.5 })
        } else if (e.e === 'paddle') {
          sound.play('knock', { volume: e.who === s.you ? 0.6 : 0.3 })
        } else if (e.e === 'lost') {
          sound.play('hiss', { volume: 0.5 })
        } else if (e.e === 'cleared') {
          ;[1, 5 / 4, 3 / 2].forEach((k, i) => sound.chime(261.6 * k, { volume: 0.07, duration: 1.6, delay: i * 0.12 }))
          lastOrder = levelOrder
          levelOrder = []
          clears += 1
          if (clears % 3 === 1) ghost = { t: 0, a: Math.random() * TAU } // the fire spits one more
        } else if (e.e === 'over' && s.role === 'player') {
          const order = levelOrder.length ? levelOrder : lastOrder
          finish({ score: e.score, keepsake: { order: order.slice(0, 40), level: s.level }, message: 'The last spark went out.' })
          levelOrder = []
        }
      }
      const me = s.players.find((p) => p.id === s.you)
      if (me && sentAngle === null) angle = me.angle
    })
    net.open()
    sound.loop('fire', { volume: 0.35 })

    const mine = () => state?.players.find((p) => p.id === state.you) || null

    function clampToArc(a) {
      const p = mine()
      if (!p || p.width >= TAU - 1e-6) return wrap(a)
      let offset = (((a - p.start) % TAU) + TAU) % TAU
      offset = Math.min(Math.max(offset, p.half), p.width - p.half)
      return wrap(p.start + offset)
    }

    function sparkPositions(now) {
      if (!state) return []
      const lead = prev && prev.sparks.length === state.sparks.length ? Math.min(1.5, (now - recvAt) / Math.max(16, recvAt - prevAt)) : 0
      return state.sparks.map(([x, y], i) => {
        if (!lead) return [x, y]
        const [px, py] = prev.sparks[i]
        return [x + (x - px) * lead, y + (y - py) * lead]
      })
    }

    return {
      update(dt, input) {
        net.tick?.(dt)
        const p = mine()
        if (p && state.role === 'player') {
          if (input.pointer?.active) {
            const target = Math.atan2(input.pointer.y - C, input.pointer.x - C)
            const d = wrap(target - angle)
            angle += Math.sign(d) * Math.min(Math.abs(d), 7 * dt)
          }
          if (input.left) angle -= 2.8 * dt
          if (input.right) angle += 2.8 * dt
          angle = clampToArc(angle)
          const now = performance.now()
          if ((sentAngle === null || Math.abs(wrap(angle - sentAngle)) > 0.004) && now - sentAt > 45) {
            net.paddle(angle)
            sentAngle = angle
            sentAt = now
          }
        }
        for (let i = 0; i < STONES; i += 1) flashes[i] = Math.max(0, flashes[i] - dt * 1.5)
        if (ghost && (ghost.t += dt) > 3) ghost = null
        if (!state) message = 'Listening for the stones…'
        else if (state.role === 'watcher') message = "Watching. You'll join the next round."
        else if (state.phase === 'countdown') message = `Level ${state.level}. Get ready…`
        else if (state.phase === 'relaunch') message = 'The fire spits another…'
        else if (state.phase === 'cleared') message = 'The stones hum.'
        else if (state.phase === 'over') message = 'The last spark went out.'
        else message = ''
      },

      draw(g, time) {
        const now = performance.now()
        g.drawImage(floor, 0, 0)
        // arcs between players
        if (state && state.players.length > 1) {
          g.fillStyle = '#6a6080'
          for (const p of state.players) {
            for (let k = 0; k < 4; k += 1) g.fillRect(Math.round(C + Math.cos(p.start) * (R + k)), Math.round(C + Math.sin(p.start) * (R + k)), 1, 1)
          }
        }
        // the white fire
        const f = Math.floor(time * 10) % 3
        g.fillStyle = ['#fff6d8', '#ffffff', '#ffe4a0'][f]
        g.fillRect(C - 1, C - 2 - (f === 1 ? 1 : 0), 3, 4)
        g.fillStyle = '#f0b860'
        g.fillRect(C - 2, C + 1, 5, 1)
        // the stones and their runes
        const runes = state?.runes ?? 2
        for (let i = 0; i < STONES; i += 1) {
          const [sx, sy] = stoneAt(i)
          const x = Math.round(C + sx * R)
          const y = Math.round(C + sy * R)
          g.fillStyle = '#323951'
          g.fillRect(x - 3, y - 5, 7, 10)
          g.fillStyle = '#474f6d'
          g.fillRect(x - 2, y - 6, 5, 11)
          g.fillStyle = '#6a7397'
          g.fillRect(x + 1, y - 5, 1, 9)
          const lit = state?.lit[i] ?? 0
          for (let k = 0; k < runes; k += 1) {
            g.fillStyle = k < lit ? (flashes[i] > 0.3 ? '#ffffff' : '#bfe6ff') : '#232839'
            g.fillRect(x - 1, y - 3 + k * 3, 2, 2)
          }
          if (flashes[i] > 0) {
            g.fillStyle = `rgba(191, 230, 255, ${flashes[i] * 0.5})`
            g.fillRect(x - 5, y - 7, 11, 14)
          }
        }
        // the lanterns on the rim
        if (state) {
          for (const p of state.players) {
            const own = p.id === state.you && state.role === 'player'
            const a0 = own ? angle : p.angle
            g.fillStyle = own ? '#ffd99a' : shadeColor(p.id)
            for (let a = a0 - p.half; a <= a0 + p.half; a += 0.02) {
              g.fillRect(Math.round(C + Math.cos(a) * (R + 1)), Math.round(C + Math.sin(a) * (R + 1)), 1, 1)
              g.fillRect(Math.round(C + Math.cos(a) * R), Math.round(C + Math.sin(a) * R), 1, 1)
            }
            g.fillStyle = own ? '#ffffff' : '#e6eef8'
            g.fillRect(Math.round(C + Math.cos(a0) * (R + 1)) - 1, Math.round(C + Math.sin(a0) * (R + 1)) - 1, 3, 3)
          }
        }
        // the spark(s)
        for (const [x, y] of sparkPositions(now)) {
          const px = Math.round(C + x * R)
          const py = Math.round(C + y * R)
          g.fillStyle = '#fff3c4'
          g.fillRect(px - 1, py - 1, 3, 3)
          g.fillStyle = '#ffffff'
          g.fillRect(px, py, 1, 1)
        }
        // the one that isn't yours
        if (ghost) {
          const d = (ghost.t / 3) * (R + 10)
          g.fillStyle = `rgba(200, 215, 255, ${0.7 * (1 - ghost.t / 3)})`
          g.fillRect(Math.round(C + Math.cos(ghost.a) * d), Math.round(C + Math.sin(ghost.a) * d), 2, 2)
        }
        // lives and level
        for (let i = 0; i < 3; i += 1) {
          g.fillStyle = i < (state?.lives ?? 3) ? '#fff3c4' : '#2a2633'
          g.fillRect(4 + i * 5, 4, 3, 3)
        }
        if (state?.level) {
          g.fillStyle = '#9aa0c4'
          for (let i = 0; i < Math.min(state.level, 10); i += 1) g.fillRect(S - 6 - i * 4, 4, 2, 3)
        }
      },

      status: () => ({ score: state?.score ?? 0, over: false, message, tonight: state?.best ?? null }),
      restart() {},
      dispose() {
        net.close()
        sound.stopLoop('fire')
      },
    }
  },

  /** The keepsake: the runes of your best round, joined in the order they were lit. */
  drawKeepsake(g, { order = [] }, w, h) {
    const cx = w / 2
    const cy = h / 2
    const r = Math.min(w, h) * 0.42
    const at = (i) => {
      const [x, y] = stoneAt(i)
      return [cx + (x / 0.6) * r, cy + (y / 0.6) * r]
    }
    g.strokeStyle = '#2b1a10'
    g.lineWidth = 1
    g.beginPath()
    order.forEach((i, k) => {
      const [x, y] = at(i)
      if (k) g.lineTo(x, y)
      else g.moveTo(x, y)
    })
    g.stroke()
    for (let i = 0; i < STONES; i += 1) {
      const [x, y] = at(i)
      g.fillStyle = '#2b1a10'
      g.fillRect(Math.round(x) - 2, Math.round(y) - 3, 4, 6)
    }
  },
}
