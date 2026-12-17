/**
 * Upstream (Hemlock Falls). You're a brook trout at the foot of the falls, and the falls go on up as
 * far as you can leap. ← → aim your leap; hold Space to gather strength and let go to leap. Land in
 * the next pool up (or further, if you can); fall short and the falls sweep you back down a ledge.
 *
 * Higher up the pools are further apart and narrower, and things wait for you: hemlock branches
 * hanging over the falls (leap over or under them), eagles gliding back and forth across the spray,
 * and bears on the banks, swiping at anything that leaps past. A branch, an eagle or a bear (or the
 * rocks either side) knocks you back to the pool you leapt from; three knocks and the falls carry you
 * away. Every tenth pool is a still one, where you get a little of your strength back.
 *
 * Together: today's falls are the same for everyone.
 * The haunting: a pale trout leaps beside you, always one pool ahead.
 */
import { banded, clamp, glow, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const G = 240 // gravity, px a second²
export const VMAX = 150 // a full-strength leap
export const AIM = 0.95 // the furthest you can lean a leap from straight up, radians
export const STRENGTH = 3
const FLOOR = 100 // where the pool you're in sits on the screen
export const STILL = 10 // every tenth pool is a still one

/** The banks either side at a height: rocks, and the hemlocks over them. */
export const banks = (h) => ({ left: 36 + Math.sin(h * 0.05) * 4, right: 124 + Math.sin(h * 0.04 + 1) * 4 })

/** Where a leap from (x, h) at this angle and power is, t seconds in. */
export function flight(from, angle, power, t) {
  const v = VMAX * power
  return { x: from.x + v * Math.sin(angle) * t, h: from.h + v * Math.cos(angle) * t - (G * t * t) / 2 }
}

/**
 * Today's falls, pool by pool (made as you climb, the same for everyone). Pool 0 is the foot of the
 * falls. Each: {k, x, w, h, still, branch?, eagle?, bear?}; the hazards belong to the leap up to it.
 */
export function makeFalls(day) {
  const pools = [{ k: 0, x: 80, w: 40, h: 0, still: true }]
  const at = (k) => {
    while (pools.length <= k) {
      const n = pools.length
      const prev = pools[n - 1]
      for (let attempt = 0; ; attempt += 1) {
        const r = seeded(day, 'upstream', n, attempt)
        const still = n % STILL === 0
        const gap = 18 + Math.min(12, n * 0.2) + r() * 6
        const reach = 14 + Math.min(20, n * 0.3)
        const b = banks(prev.h + gap)
        const x = clamp(prev.x + (r() * 2 - 1) * reach, b.left + 14, b.right - 14)
        const w = still ? 30 : Math.max(12, 26 - n * 0.12) + r() * 4
        const pool = { k: n, x, w, h: prev.h + gap, still }
        // what waits on the way up to it
        if (n >= 4 && !still && r() < Math.min(0.55, 0.25 + n * 0.01)) {
          const side = r() < 0.5 ? -1 : 1
          const bb = banks(prev.h + gap * 0.6)
          pool.branch = { side, h: prev.h + gap * (0.45 + r() * 0.35), reach: 20 + r() * 22, from: side < 0 ? bb.left - 4 : bb.right + 4 }
        }
        if (n >= 12 && !still && !pool.branch && r() < Math.min(0.45, 0.15 + (n - 12) * 0.012)) {
          pool.eagle = { h: prev.h + gap * (0.5 + r() * 0.3), speed: 22 + Math.min(18, n * 0.25) + r() * 8, phase: r() * 10 }
        }
        if (n >= 22 && !still && r() < Math.min(0.4, 0.12 + (n - 22) * 0.012)) {
          pool.bear = { side: x < 80 ? -1 : 1, every: 2.4 + r() * 1.2, phase: r() * 3 }
        }
        if (attempt > 30 || reachable(prev, pool)) {
          pools.push(pool)
          break
        }
      }
    }
    return pools[k]
  }
  return { at, pools }
}

/** Is there a leap (some aim and strength) from one pool into the next that the rocks and branch allow? */
export function reachable(from, to) {
  for (let a = -AIM; a <= AIM; a += 0.05) {
    for (let p = 0.3; p <= 1; p += 0.025) {
      if (leapLands({ x: from.x, h: from.h }, a, p, to, to.branch) === 'land') return true
    }
  }
  return false
}

/** Where a leap ends, ignoring eagles and bears: 'land' in `to`, 'rocks', 'branch', or 'short'. */
export function leapLands(start, angle, power, to, branch) {
  let prev = start
  for (let t = 0.01; t < 3; t += 0.01) {
    const p = flight(start, angle, power, t)
    const b = banks(p.h)
    if (p.x < b.left || p.x > b.right) return 'rocks'
    if (branch && crossesBranch(prev, p, branch)) return 'branch'
    if (prev.h >= to.h && p.h < to.h && Math.abs(p.x - to.x) <= to.w / 2) return 'land'
    if (p.h < start.h - 2) return 'short'
    prev = p
  }
  return 'short'
}

function crossesBranch(a, b, br) {
  if ((a.h - br.h) * (b.h - br.h) > 0 && Math.abs(b.h - br.h) > 1.5) return false
  const x = (a.x + b.x) / 2
  return br.side < 0 ? x < br.from + br.reach : x > br.from - br.reach
}

function backdrop() {
  return paint(W, 64, (x, y) => {
    const left = 36 + Math.sin(y * 0.2) * 2
    const right = 124 + Math.sin(y * 0.15 + 1) * 2
    if (x < left || x > right) return banded([[0, '#0a1410'], [1, '#14221a']], ((x * 3 + y) % 13) / 13, x, y, { spread: 0.1 })
    return banded([[0, '#24384a'], [1, '#3a5a6e']], ((y * 2 + x) % 9) / 9, x, y, { spread: 0.15 })
  })
}

export const UPSTREAM = {
  id: 'upstream',
  title: 'Upstream',
  size: [W, H],
  controls: 'dirs',
  help: '← → aim · hold Space to gather strength, let go to leap (or hold a finger where to leap) · over or under the branches · mind the eagles and bears',
  fieldNote: 'Brook trout need cold water, and the hemlocks’ deep shade keeps a stream cool.',
  sounds: ['splash', 'lapping', 'strike'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('lapping', { volume: 0.35 })

    function reset() {
      s = {
        t: 0,
        falls: makeFalls(day),
        k: 0, // the pool you're in
        best: 0,
        angle: 0,
        power: 0,
        holding: false,
        leap: null, // {from, angle, power, t, prev}
        fall: null, // {from {x,h}, to k, t, knock}
        strength: STRENGTH,
        camH: 0,
        said: '',
        saidT: 0,
        over: false,
        ghost: rng() < 0.5,
        ghostLeap: 0,
      }
    }
    reset()

    const pool = (k) => s.falls.at(k)
    const say = (text, t = 2) => {
      s.said = text
      s.saidT = t
    }
    const eagleAt = (e) => {
      const span = 70
      const u = ((s.t * e.speed + e.phase * 20) % (span * 2)) - span
      return { x: 80 + (u < 0 ? -u : u) - span / 2, dir: u < 0 ? -1 : 1 }
    }
    const bearSwipe = (b) => {
      const u = (s.t + b.phase) % b.every
      return u > b.every - 0.9 ? (u > b.every - 0.35 ? 'swipe' : 'raise') : 'wait'
    }
    const bearPaw = (p, b) => {
      const bk = banks(p.h)
      return { x: b.side < 0 ? bk.left + 10 : bk.right - 10, h: p.h + 6 }
    }

    function end() {
      s.over = true
      const n = s.best
      finish({
        score: n * 25,
        keepsake: { height: n, of: Math.max(12, Math.ceil(n / 10) * 10) },
        message: `The falls carried you away, ${n} pool${n === 1 ? '' : 's'} up.`,
      })
    }

    function knock(why) {
      s.strength -= 1
      sound.play('strike', { volume: 0.4 })
      const from = flightNow()
      s.leap = null
      s.fall = { from, to: s.k, t: 0, knock: true }
      say(why, 2.2)
    }

    function flightNow() {
      const l = s.leap
      return flight(l.from, l.angle, l.power, l.t)
    }

    function landIn(k) {
      s.leap = null
      s.k = k
      sound.play('splash', { volume: 0.3, rate: 1.5 })
      if (k > s.best) {
        s.best = k
        if (pool(k).still && k > 0 && s.strength < STRENGTH) {
          s.strength += 1
          say('A still pool. You get a little strength back.', 2.5)
        }
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        s.ghostLeap = Math.max(0, s.ghostLeap - dt)
        const here = pool(s.k)
        pool(s.k + 6) // make the falls ahead

        if (s.fall) {
          s.fall.t += dt
          if (s.fall.t >= 0.6) {
            const knocked = s.fall.knock
            s.k = s.fall.to
            s.fall = null
            if (knocked && s.strength <= 0) return end()
          }
        } else if (s.leap) {
          const l = s.leap
          l.t += dt
          const p = flightNow()
          const prev = l.prev
          l.prev = p
          const b = banks(p.h)
          if (p.x < b.left || p.x > b.right) return knock('Into the rocks.')
          // whatever's on the way up to the next pools
          for (let k = s.k + 1; k <= s.k + 3; k += 1) {
            const q = pool(k)
            if (q.branch && crossesBranch(prev, p, q.branch)) return knock('A branch knocked you back.')
            if (q.eagle) {
              const e = eagleAt(q.eagle)
              if (Math.hypot(e.x - p.x, q.eagle.h - p.h) < 7) return knock('An eagle snatched at you. You wriggled free.')
            }
            if (q.bear && bearSwipe(q.bear) === 'swipe') {
              const paw = bearPaw(q, q.bear)
              if (Math.hypot(paw.x - p.x, paw.h - p.h) < 11) return knock('A bear swiped you out of the air.')
            }
          }
          // landing: coming down into a pool, the highest you can
          if (p.h < prev.h) {
            for (let k = s.k + 4; k >= Math.max(0, s.k - 1); k -= 1) {
              const q = pool(k)
              if (prev.h >= q.h && p.h < q.h && Math.abs(p.x - q.x) <= q.w / 2) return landIn(k)
            }
          }
          if (p.h < here.h - 4) {
            // short: the falls sweep you back down a ledge
            s.leap = null
            s.fall = { from: p, to: Math.max(0, s.k - 1), t: 0, knock: false }
            say(s.k > 0 ? 'Too short: the falls sweep you back down.' : 'Too short.', 1.8)
            sound.play('splash', { volume: 0.4 })
          }
        } else {
          // aiming: the arrows lean the leap; a finger held points it
          const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0)
          s.angle = clamp(s.angle + turn * 1.6 * dt, -AIM, AIM)
          if (input.touching && input.pointer) {
            const dx = input.pointer.x - here.x
            const dh = FLOOR - input.pointer.y + 2
            if (dh > 2) s.angle = clamp(Math.atan2(dx, dh), -AIM, AIM)
          }
          if (input.held) {
            s.holding = true
            s.power = Math.min(1, s.power + dt * 0.9)
          } else if (s.holding) {
            s.holding = false
            const start = { x: here.x, h: here.h }
            s.leap = { from: start, angle: s.angle, power: Math.max(0.15, s.power), t: 0, prev: start }
            s.power = 0
            if (s.ghost) s.ghostLeap = 0.6
            sound.play('splash', { volume: 0.2, rate: 1.9 })
          }
        }
        // the view climbs with you
        const target = (s.fall ? pool(s.fall.to) : pool(s.k)).h
        s.camH += (target - s.camH) * Math.min(1, dt * 3)
      },

      draw(g, time) {
        const cam = s.camH
        const sy = (h) => Math.round(FLOOR - (h - cam))
        // the falls, scrolling with you
        const off = Math.round(cam) % 64
        for (let y = -64 + off; y < H; y += 64) g.drawImage(back, 0, y)
        for (let k = 0; k < 40; k += 1) {
          const x = 40 + ((k * 31) % 84)
          const speed = 30 + (k % 5) * 8 + Math.min(30, s.best * 0.4)
          const y = (time * speed + k * 17 + cam) % H
          px(g, x, y, 'rgba(220,235,245,0.4)', 1, 3)
        }
        // the pools, and what waits between them
        const lo = Math.max(0, s.k - 3)
        for (let k = lo; k <= s.k + 5; k += 1) {
          const q = pool(k)
          const y = sy(q.h)
          if (y < -20 || y > H + 10) continue
          px(g, q.x - q.w / 2 - 3, y + 1, '#2a2a2e', q.w + 6, 3)
          px(g, q.x - q.w / 2, y - 2, q.still ? '#2a4a5e' : '#34566c', q.w, 3)
          px(g, q.x - q.w / 2, y - 2, 'rgba(230,240,250,0.5)', q.w, 1)
          if (q.branch) {
            const br = q.branch
            const by = sy(br.h)
            const x0 = br.side < 0 ? br.from - 6 : br.from - br.reach
            px(g, x0, by, '#3a2a1e', br.reach + 6, 2)
            for (let n = 0; n < br.reach; n += 3) px(g, (br.side < 0 ? br.from : br.from - br.reach) + n, by - 2 + (n % 2) * 4, '#1e3a24', 2, 2)
          }
          if (q.eagle) {
            const e = eagleAt(q.eagle)
            const ey = sy(q.eagle.h)
            const flap = Math.floor(time * 6) % 2
            px(g, e.x - 3, ey, '#5a3e24', 7, 2) // body and wings
            px(g, e.x - 7, ey - 1 + flap * 2, '#4a3220', 4, 1)
            px(g, e.x + 4, ey - 1 + flap * 2, '#4a3220', 4, 1)
            px(g, e.x + (e.dir > 0 ? 3 : -4), ey - 1, '#f0f0e8', 2, 2) // the white head
          }
          if (q.bear) {
            const b = q.bear
            const paw = bearPaw(q, b)
            const bx = b.side < 0 ? banks(q.h).left - 6 : banks(q.h).right + 1
            const byy = sy(q.h + 4)
            // a black bear on the bank: dark brown, with a tan muzzle, watching the falls
            px(g, bx, byy - 8, '#3a2618', 6, 9)
            px(g, bx, byy - 8, '#5a3a24', 6, 1)
            const hx = bx + (b.side < 0 ? 3 : -1)
            px(g, hx, byy - 12, '#3a2618', 4, 4) // head
            px(g, hx + (b.side < 0 ? 3 : -1), byy - 10, '#b08a5a', 2, 2) // muzzle
            px(g, hx + (b.side < 0 ? 0 : 3), byy - 13, '#3a2618', 1, 1) // ear
            const st = bearSwipe(b)
            if (st !== 'wait') {
              const reach = st === 'swipe' ? 1 : 0.4
              const px0 = bx + (b.side < 0 ? 6 : -1)
              const tx = px0 + (paw.x - px0) * reach
              const pyy = sy(paw.h) - (st === 'raise' ? 6 : 0)
              px(g, Math.min(px0, tx), pyy, '#4a301e', Math.abs(tx - px0) + 2, 2)
              px(g, tx + (b.side < 0 ? 1 : -1), pyy - 1, '#e8dcc0', 1, 3) // claws
            }
          }
        }
        // the fish
        const fish = (x, h, alpha, tilt = 0) => {
          const y = sy(h) - 3
          g.globalAlpha = alpha
          const dx = Math.round(tilt * 2)
          px(g, x - 3, y + dx, '#5a6a4a', 3, 2)
          px(g, x, y, '#5a6a4a', 3, 2)
          px(g, x - 3, y + 1 + dx, '#c8603a', 6, 1)
          px(g, x - 5, y - 1 + dx, '#5a6a4a', 2, 1)
          px(g, x - 5, y + 2 + dx, '#5a6a4a', 2, 1)
          px(g, x + 2, y - dx, '#e8e0c0')
          g.globalAlpha = 1
        }
        if (s.leap) {
          const p = flight(s.leap.from, s.leap.angle, s.leap.power, s.leap.t)
          fish(p.x, p.h, 1, clamp(-(VMAX * s.leap.power * Math.cos(s.leap.angle) - G * s.leap.t) / 120, -1, 1))
        } else if (s.fall) {
          const to = pool(s.fall.to)
          const u = clamp(s.fall.t / 0.6, 0, 1)
          fish(s.fall.from.x + (to.x - s.fall.from.x) * u, s.fall.from.h + (to.h - s.fall.from.h) * u * u, s.fall.knock && Math.floor(time * 12) % 2 ? 0.4 : 1)
        } else {
          const here = pool(s.k)
          fish(here.x, here.h, 1)
          // the aim, and the strength gathering
          const len = 6 + s.power * 16
          for (let n = 2; n < len; n += 2) px(g, here.x + Math.sin(s.angle) * n, sy(here.h) - 4 - Math.cos(s.angle) * n, s.holding ? '#f0e0b0' : 'rgba(240,224,176,0.55)')
        }
        // the haunting: a pale trout, one pool ahead
        if (s.ghost && !s.over) {
          const next = pool(s.k + 1)
          const up = s.ghostLeap > 0 ? Math.sin((1 - s.ghostLeap / 0.6) * Math.PI) * 8 : 0
          fish(next.x, next.h + up, 0.3)
        }
        // strength, and the gauge
        for (let k = 0; k < STRENGTH; k += 1) px(g, 4 + k * 5, 4, k < s.strength ? '#c8603a' : '#3a2a22', 3, 3)
        px(g, 145, 19, 'rgba(232,216,176,0.35)', 8, 82)
        px(g, 146, 20, '#1a1410', 6, 80)
        px(g, 147, 20 + Math.round((1 - s.power) * 80), '#e8d8b0', 4, Math.round(s.power * 80))
        glow(g, pool(s.k).x, sy(pool(s.k).h), 10, [200, 220, 255], pool(s.k).still ? 0.15 : 0.05)
      },

      status: () => ({
        score: s.best * 25,
        over: s.over,
        message: s.over ? '' : s.saidT ? s.said : `Pool ${s.k}${s.best > s.k ? ` · best ${s.best}` : ''}`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('lapping')
      },
    }
  },

  /** The keepsake: the highest you climbed, marked on a sketch of the falls. */
  drawKeepsake(g, { height = 0, of = 12 }, w, h) {
    g.fillStyle = '#3a5a6e'
    g.fillRect(w / 2 - 8, 3, 16, h - 6)
    g.fillStyle = '#2a2a2e'
    const marks = Math.min(of, 20)
    for (let k = 0; k <= marks; k += 1) g.fillRect(w / 2 - 10, h - 4 - (k / marks) * (h - 8), 20, 1)
    g.fillStyle = '#c8603a'
    g.fillRect(w / 2 - 3, h - 6 - (Math.min(height, of) / of) * (h - 8), 6, 2)
  },
}
