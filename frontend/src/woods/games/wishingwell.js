/**
 * The Wishing Well (The Old Well). Down the well, as a shade: it goes deeper than any well should.
 * Fall between the mossy walls, land on old ledges, and in the air, fire wishlight straight down: a
 * burst of pale light that slows your fall and hits whatever's below. You have only a few; landing (on
 * stone, or on something's back) fills them again. Spiders on their silk and bats you can stomp;
 * crayfish (claws up) and the pale hands that reach from the cracks you can't, so light them, or go
 * round. Old coins glint in the cracks: other people's wishes. Every stretch ends at a still pool:
 * sink through, rest a breath (a heart back), and below it the well goes on, darker. Four hearts.
 *
 * Together: tonight's wishes, the coins every shade brought back up, as a tally on the well's rim.
 * The haunting: once, as you break through a pool, there's a face under the surface, looking up at you.
 */
import { banded, canvas, clamp, note, paint, px, seeded, shadeFigure } from './kit.js'

const W = 160
const H = 120
export const L = 40 // the shaft's walls
export const R = 120
export const GRAV = 320
export const FALL_MAX = 140
export const MOVE = 64
export const JUMP = 125
export const KICK = -28 // a burst of wishlight lifts you this much
const BOLT = 240
const REFIRE = 0.17
export const HEARTS = 4
export const CAP = 10000
const POOL = 36
const METRE = 10 // pixels to the metre, for the depth

/** Stretch n (0 the first): how long, how many of what, how dark. */
export function stretchOf(n) {
  return {
    length: Math.min(1400, 640 + 120 * n),
    spiders: Math.min(18, 3 + 2 * n),
    bats: Math.min(16, 1 + 2 * n),
    crayfish: Math.min(12, Math.round(1.5 * n)),
    hands: Math.max(0, Math.min(12, Math.round(1.5 * (n - 1)))),
    reach: Math.min(36, 22 + 2 * n), // how far the hands reach
    grab: Math.max(0.25, 0.45 - 0.02 * n), // and how quickly
    dark: n === 0 ? 0 : Math.min(0.9, 0.2 + 0.14 * n), // (the first stretch is lit from the sky)
    light: Math.max(24, 46 - 3 * n), // how far your own glow reaches
  }
}
/** How many bursts of wishlight you carry, after this many pools. */
export const chargesAfter = (pools) => Math.min(6, 4 + Math.floor(pools / 2))

/**
 * Stretch n of today's well (the same for everyone today): its ledges (each row always leaves a way
 * down), coins in the cracks and on ledges, and what lives there. It ends in a still pool.
 */
export function stretchFor(day, n, top) {
  const S = stretchOf(n)
  const r = seeded(day, 'well', n)
  const pick = (k) => Math.floor(r() * k)
  const end = top + S.length
  const ledges = []
  if (n === 0) ledges.push({ x0: L, x1: L + 30, y: 28 }) // where you start, on the lip
  for (let y = top + (n === 0 ? 70 : 50); y < end - 40; y += 26 + pick(18)) {
    const kind = pick(5)
    if (kind === 0) ledges.push({ x0: L, x1: L + 12 + pick(22), y })
    else if (kind === 1) {
      const w = 12 + pick(22)
      ledges.push({ x0: R - w, x1: R, y })
    } else if (kind === 2) {
      // both walls, a gap between
      const a = 10 + pick(18)
      const b = 10 + pick(18)
      if (R - L - a - b >= 22) {
        ledges.push({ x0: L, x1: L + a, y })
        ledges.push({ x0: R - b, x1: R, y })
      }
    } else {
      const w = 12 + pick(12)
      const x0 = L + 8 + pick(R - L - 16 - w)
      ledges.push({ x0, x1: x0 + w, y })
    }
  }
  const clearOf = (y, pad = 12) => !ledges.some((l) => Math.abs(l.y - y) < pad)
  const coins = []
  for (let y = top + 40; y < end - 30; y += 36 + pick(30)) coins.push({ x: r() < 0.5 ? L + 2 : R - 3, y, crack: true }) // in the cracks
  for (const l of ledges) if (l.x1 - l.x0 >= 14 && r() < 0.35) coins.push({ x: Math.round((l.x0 + l.x1) / 2), y: l.y - 3 })
  const creatures = []
  const spot = (tries = 20) => {
    for (let k = 0; k < tries; k += 1) {
      const y = top + 80 + r() * (S.length - 140)
      if (clearOf(y) && creatures.filter((c) => Math.abs(c.y - y) < 10).length < 2) return y
    }
    return null
  }
  for (let k = 0; k < S.spiders; k += 1) {
    const y = spot()
    if (y != null) creatures.push({ kind: 'spider', x: L + 10 + r() * (R - L - 20), y, ay: y - 20 - r() * 20, len: 16 + r() * 18, phase: r() * 6, speed: 1 + r() * 1.2 + 0.15 * n, hp: 1 })
  }
  for (let k = 0; k < S.bats; k += 1) {
    const y = spot()
    if (y != null) creatures.push({ kind: 'bat', x: L + 6 + r() * (R - L - 12), y, y0: y, dir: r() < 0.5 ? -1 : 1, speed: 26 + r() * 16 + 3 * n, phase: r() * 6, hp: 1 })
  }
  const wide = ledges.filter((l) => l.x1 - l.x0 >= 18 && l.y > top + 60)
  for (let k = 0; k < S.crayfish && wide.length; k += 1) {
    const l = wide.splice(pick(wide.length), 1)[0]
    creatures.push({ kind: 'crayfish', ledge: l, x: (l.x0 + l.x1) / 2, y: l.y - 2, dir: r() < 0.5 ? -1 : 1, speed: 9 + 1.5 * n, hp: 2 })
  }
  for (let k = 0; k < S.hands; k += 1) {
    const y = spot()
    if (y != null) creatures.push({ kind: 'hand', side: r() < 0.5 ? -1 : 1, x: 0, y, ext: 0, state: 'hide', t: 0, hp: 1, reach: S.reach, grab: S.grab })
  }
  return { n, top, end, ledges, coins, creatures, ...S }
}

// ---- the stone, the water ----

function wallTile() {
  return paint(40, 64, (x, y) => {
    const row = Math.floor(y / 8)
    const brick = (x + (row % 2) * 7) % 14
    if (y % 8 === 7 || brick === 13) return [30, 30, 34] // mortar
    const h = (x * 13 + y * 7 + row * 5) % 17
    if (h === 3) return [72, 96, 58] // moss
    return banded([[0, '#5a5a60'], [1, '#3e3e44']], ((x + row * 3) % 9) / 9, x, y, { spread: 0.18 })
  })
}

// a little lettering, for the depth and the count
const DIGITS = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '011', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'], m: ['000', '000', '111', '111', '101'], x: ['000', '101', '010', '101', '000'],
}
function digits(g, text, x, y, color) {
  for (const ch of String(text)) {
    const rows = DIGITS[ch]
    if (rows) rows.forEach((row, ry) => [...row].forEach((b, rx) => b === '1' && px(g, x + rx, y + ry, color)))
    x += 4
  }
}

const near = (a, b, r) => Math.abs(a.x - b.x) < r && Math.abs(a.y - b.y) < r
/** A creature's box: [x0, y0, x1, y1] (in the world). */
function boxOf(c) {
  if (c.kind === 'spider') return [c.x - 3, c.y - 2, c.x + 3, c.y + 3]
  if (c.kind === 'bat') return [c.x - 4, c.y - 2, c.x + 4, c.y + 2]
  if (c.kind === 'crayfish') return [c.x - 4, c.y - 3, c.x + 4, c.y + 1]
  const wall = c.side < 0 ? L : R
  const reach = c.ext * (c.reach ?? 22)
  return c.side < 0 ? [wall, c.y - 3, wall + reach + 4, c.y + 3] : [wall - reach - 4, c.y - 3, wall, c.y + 3]
}
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

// ---- the game ----

export const WISHING_WELL = {
  id: 'wishingwell',
  title: 'The Wishing Well',
  size: [W, H],
  controls: 'dirs',
  help: '← → move · Space (or ↑) jumps, and in the air fires wishlight down: it slows you, and hits what’s below · land (or stomp) to fill it again · ↓ drops through a ledge',
  fieldNote: 'A well has to reach below the water table, where the ground stays wet all year.',
  sounds: ['splash', 'knock', 'strike', 'flutter'],

  create({ sound, finish, day = 'today', place = 'well', traces = null, rng = Math.random }) {
    const wall = wallTile()
    let tally = null
    traces?.tally('wishingwell', place).then((n) => (tally = n ?? 0))
    let s

    function reset() {
      s = {
        me: { x: L + 14, y: 28, vx: 0, vy: 0, state: 'ground', ledge: null, face: 1, drop: null, drop_t: 0 },
        stretches: [stretchFor(day, 0, 0)],
        bolts: [],
        drops: [], // coins let go by what you've lit or stomped, hanging a moment
        sparks: [],
        hearts: HEARTS,
        charges: chargesAfter(0),
        pools: 0,
        coins: 0,
        kills: 0,
        combo: 0,
        points: 0,
        deepest: 0,
        hurtT: 0,
        fireT: 0,
        sinceJump: 9,
        cam: -24,
        t: 0,
        said: '',
        saidT: 0,
        moved: false,
        // the haunting: on which pool (if any) something looks up through the water
        facePool: rng() < 0.5 ? Math.floor(rng() * 3) : -1,
        face: null,
        over: false,
        gone: 0,
        message: '',
      }
      s.me.ledge = s.stretches[0].ledges[0]
    }

    const scoreOf = () => Math.min(CAP, Math.floor(Math.max(0, s.deepest) / METRE) + s.points)

    function say(text, t = 1.8) {
      s.said = text
      s.saidT = t
    }

    /** The stretch at a depth (making the next as you come to it). */
    function stretchAt(y) {
      let last = s.stretches[s.stretches.length - 1]
      while (y > last.end + POOL - 200) {
        last = stretchFor(day, last.n + 1, last.end + POOL)
        s.stretches.push(last)
        if (s.stretches.length > 3) s.stretches.shift()
      }
      return s.stretches.find((st) => y < st.end + POOL) || last
    }
    const poolOf = (y) => s.stretches.find((st) => y >= st.end && y < st.end + POOL) || null

    function burst() {
      const me = s.me
      if (s.charges <= 0) return
      s.charges -= 1
      me.vy = KICK
      s.bolts.push({ x: me.x, y: me.y + 1, t: 0 })
      s.fireT = REFIRE
      sound.chime(note(9 + (s.charges % 3)), { volume: 0.025, duration: 0.12 })
    }

    function land(ledge) {
      const me = s.me
      me.state = 'ground'
      me.ledge = ledge
      me.y = ledge.y
      me.vy = 0
      endCombo()
      s.charges = chargesAfter(s.pools)
    }

    function endCombo() {
      if (s.combo >= 3) {
        s.points += s.combo * 5
        say(`${s.combo} without touching stone.`)
      }
      s.combo = 0
    }

    function kill(c) {
      c.dead = true
      s.kills += 1
      s.combo += 1
      s.points += 3 * s.combo
      s.drops.push({ x: c.x, y: c.y, t: 3 })
      s.sparks.push({ x: c.x, y: c.y, t: 0 })
      sound.play('knock', { volume: 0.12, rate: 1.8 + Math.min(1, s.combo * 0.1) })
    }

    function hurt(why) {
      if (s.hurtT > 0 || s.over) return
      s.hearts -= 1
      s.hurtT = 1.3
      s.me.vy = -70
      s.me.state = 'air'
      s.combo = 0
      say(why, 1.6)
      sound.play('strike', { volume: 0.18, rate: 0.6 })
      if (s.hearts <= 0) s.gone = 1.4
    }

    function end() {
      s.over = true
      const m = Math.floor(s.deepest / METRE)
      const c = s.coins
      s.message = `The well kept you, ${m} m down. You brought back ${c} wish${c === 1 ? '' : 'es'}.`
      if (c) traces?.addTally('wishingwell', place, Math.min(400, c)).then((n) => n != null && (tally = n))
      finish({ score: scoreOf(), keepsake: { depth: m, coins: c }, message: s.message })
    }

    function creatures(dt) {
      const me = s.me
      const box = [me.x - 2, me.y - 9, me.x + 2, me.y]
      for (const st of s.stretches) {
        for (const c of st.creatures) {
          if (c.dead || Math.abs(c.y - me.y) > 140) continue
          if (c.kind === 'spider') c.y = c.ay + c.len * (0.5 + 0.5 * Math.sin(s.t * c.speed + c.phase))
          else if (c.kind === 'bat') {
            const dy = me.y - 5 - c.y
            if (Math.abs(dy) < 50 && Math.abs(me.x - c.x) < 60) {
              // it's seen you: it swoops
              c.dir = me.x > c.x ? 1 : -1
              c.y0 += clamp(dy, -1, 1) * c.speed * 0.5 * dt
            }
            c.x = clamp(c.x + c.dir * c.speed * dt, L + 5, R - 5)
            if (c.x <= L + 5 || c.x >= R - 5) c.dir *= -1
            c.y = c.y0 + Math.sin(s.t * 3 + c.phase) * 6
          } else if (c.kind === 'crayfish') {
            c.x += c.dir * (c.speed ?? 9) * dt
            if (c.x < c.ledge.x0 + 4 || c.x > c.ledge.x1 - 4) c.dir *= -1
          } else if (c.kind === 'hand') {
            c.t += dt
            if (c.state === 'hide' && c.t > 0 && Math.abs(me.y - c.y) < 30) Object.assign(c, { state: 'reach', t: 0 })
            else if (c.state === 'reach') {
              const grab = c.grab ?? 0.45
              c.ext = Math.min(1, c.t / grab)
              if (c.t > grab) Object.assign(c, { state: 'hold', t: 0 })
            } else if (c.state === 'hold' && c.t > 0.5) Object.assign(c, { state: 'back', t: 0 })
            else if (c.state === 'back') {
              c.ext = Math.max(0, 1 - c.t / 0.5)
              if (c.t > 0.5) Object.assign(c, { state: 'hide', t: -2 })
            }
            c.x = c.side < 0 ? L + c.ext * (c.reach ?? 22) : R - c.ext * (c.reach ?? 22)
            if (c.ext <= 0) continue
          }
          // stomped (from above, falling), or touched
          const b = boxOf(c)
          if (!overlaps(box, b)) continue
          const stompable = c.kind === 'spider' || c.kind === 'bat'
          if (me.state === 'air' && me.vy > 0 && me.y - me.vy * dt <= b[1] + 1.5) {
            if (stompable) {
              kill(c)
              me.vy = -115
              s.charges = chargesAfter(s.pools)
              continue
            }
            hurt(c.kind === 'crayfish' ? 'Claws: you can’t land on a crayfish.' : 'A cold hand closed on you.')
          } else hurt(c.kind === 'hand' ? 'A cold hand closed on you.' : c.kind === 'crayfish' ? 'The crayfish nipped you.' : c.kind === 'spider' ? 'The spider bit you.' : 'A bat struck you.')
        }
      }
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        s.hurtT = Math.max(0, s.hurtT - dt)
        s.fireT = Math.max(0, s.fireT - dt)
        s.sinceJump += dt
        if (s.face) s.face.t += dt
        s.sparks = s.sparks.filter((k) => (k.t += dt) < 0.4)
        if (s.gone > 0) {
          s.gone -= dt
          s.me.vy = Math.min(40, s.me.vy + 200 * dt)
          s.me.y += s.me.vy * dt
          if (s.gone <= 0) end()
          return
        }
        const me = s.me
        const p = input.pointer
        // what you mean: the keys, or a finger (the walls to move; the shaft to jump and fire)
        let move = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        const inShaft = p && p.x >= L && p.x <= R
        if (input.touching && p && !inShaft) move = p.x < L ? -1 : 1
        const press = input.taps.has('button') || input.taps.has('up') || (input.pressed && inShaft && !input.taps.has('button'))
        const held = !!(input.space || input.up || (input.touching && inShaft))
        if (move) {
          me.face = move
          s.moved = true
        }
        const pool = poolOf(me.y - 1)

        if (me.state === 'ground') {
          const l = me.ledge
          if (press) {
            me.state = 'air'
            me.vy = -JUMP
            s.sinceJump = 0
            sound.play('flutter', { volume: 0.05, rate: 1.8 })
          } else if (input.down) {
            // drop through the ledge
            me.state = 'air'
            me.vy = 20
            me.drop = l
            me.dropT = 0.25
          } else {
            me.x = clamp(me.x + move * MOVE * dt, L + 3, R - 3)
            if (me.x < l.x0 - 1 || me.x > l.x1 + 1) {
              me.state = 'air'
              me.vy = 0
            }
          }
        } else {
          // in the air (or the water)
          if (pool) {
            if (press) me.vy = -36 // a stroke upward
          } else if (press && s.sinceJump > 0.05) burst()
          else if (held && s.fireT <= 0 && s.sinceJump > 0.25 && s.charges > 0 && me.vy > -20) burst()
          const g = pool ? 130 : GRAV
          const max = pool ? 38 : FALL_MAX
          me.vy = Math.min(max, me.vy + g * dt)
          const y0 = me.y
          me.y += me.vy * dt
          me.x = clamp(me.x + move * (pool ? 40 : MOVE) * dt, L + 3, R - 3)
          me.dropT = Math.max(0, (me.dropT || 0) - dt)
          if (me.vy > 0 && !pool) {
            for (const st of s.stretches) {
              for (const l of st.ledges) {
                if (l === me.drop && me.dropT > 0) continue
                if (y0 < l.y && me.y >= l.y && me.x >= l.x0 - 1 && me.x <= l.x1 + 1) land(l)
              }
            }
          }
        }
        // into a pool: a breath of rest, a heart back, and the well goes on below
        const now = poolOf(me.y - 1)
        if (now && !now.rested) {
          const st = s.stretches.find((k) => k.end === now.end)
          st.rested = true
          endCombo()
          s.pools += 1
          s.hearts = Math.min(HEARTS, s.hearts + 1)
          s.charges = chargesAfter(s.pools)
          sound.play('splash', { volume: 0.25 })
          say('A still pool. You rest a breath, and sink on.', 2.2)
          if (s.pools - 1 === s.facePool) s.face = { x: clamp(me.x + (rng() < 0.5 ? -14 : 14), L + 10, R - 10), y: st.end + 12, t: 0 }
        }
        stretchAt(me.y)
        s.deepest = Math.max(s.deepest, me.y)
        // the bolts of wishlight, down the shaft
        for (const b of s.bolts) {
          b.t += dt
          const y0 = b.y
          b.y += BOLT * dt
          for (const st of s.stretches) {
            for (const l of st.ledges) {
              if (!b.done && y0 < l.y && b.y >= l.y && b.x >= l.x0 && b.x <= l.x1) {
                b.done = true // against the stone
                s.sparks.push({ x: b.x, y: l.y, t: 0 })
              }
            }
            for (const c of st.creatures) {
              if (b.done || c.dead || (c.kind === 'hand' && c.ext <= 0)) continue
              if (overlaps([b.x - 1, b.y - 4, b.x + 1, b.y + 2], boxOf(c))) {
                b.done = true
                c.hp -= 1
                if (c.hp <= 0) kill(c)
                else s.sparks.push({ x: c.x, y: c.y, t: 0 })
              }
            }
          }
        }
        s.bolts = s.bolts.filter((b) => !b.done && b.t < 0.32)
        creatures(dt)
        // coins: in the cracks, on ledges, and let go by what you've lit or stomped
        const body = { x: me.x, y: me.y - 5 }
        for (const st of s.stretches) {
          for (const c of st.coins) {
            if (!c.got && near(c, body, 6)) {
              c.got = true
              s.coins += 1
              s.points += 5
              sound.chime(note(5 + (s.coins % 4)), { volume: 0.03, duration: 0.2 })
            }
          }
        }
        s.drops = s.drops.filter((d) => {
          d.t -= dt
          if (near(d, body, 8)) {
            s.coins += 1
            s.points += 5
            return false
          }
          return d.t > 0
        })
        // the view follows you down, keeping what's below in sight
        s.cam += (me.y - 44 - s.cam) * Math.min(1, dt * 8)
        s.cam = Math.max(-24, s.cam)
      },

      draw(g, time) {
        const me = s.me
        const cam = Math.round(s.cam)
        const st = stretchAt(me.y)
        g.fillStyle = '#0a0a0e'
        g.fillRect(0, 0, W, H)
        // the shaft: dark stone, colder the deeper
        const deep = Math.min(1, st.n / 8)
        g.fillStyle = `rgb(${Math.round(34 - 20 * deep)},${Math.round(36 - 20 * deep)},${Math.round(42 - 18 * deep)})`
        g.fillRect(L, 0, R - L, H)
        // the sky, far up the well's mouth
        if (cam < 8) {
          const top = -cam
          for (let y = 0; y < Math.min(H, top); y += 1) px(g, L, y, y < top - 6 ? '#8aa0b8' : '#5a6878', R - L, 1)
          if (tally) for (let k = 0; k < Math.min(40, tally); k += 1) px(g, L + 2 + ((k * 2) % (R - L - 4)), top - 3 - Math.floor(k / 38), '#d8b060')
        }
        // the walls, scrolling past
        const off = ((cam % 64) + 64) % 64
        for (let y = -off; y < H; y += 64) {
          g.drawImage(wall, 0, y)
          g.drawImage(wall, R, y)
        }
        for (const k of s.stretches) {
          // pools
          const py = k.end - cam
          if (py < H && py + POOL > 0) {
            g.fillStyle = 'rgba(30,60,80,0.75)'
            g.fillRect(L, py, R - L, POOL)
            px(g, L, py, '#8ab0c0', R - L, 1)
            px(g, L + ((time * 20) % (R - L)), py, '#c8e0e8', 6, 1)
          }
          // ledges
          for (const l of k.ledges) {
            const y = l.y - cam
            if (y < -6 || y > H + 6) continue
            px(g, l.x0, y, '#4a6a3a', l.x1 - l.x0, 1)
            px(g, l.x0, y + 1, '#5e5e66', l.x1 - l.x0, 3)
            px(g, l.x0, y + 4, '#2e2e34', l.x1 - l.x0, 1)
          }
          // coins
          for (const c of k.coins) {
            if (c.got) continue
            const y = c.y - cam
            if (y < -4 || y > H + 4) continue
            px(g, c.x - 1, y - 1, '#b89040', 3, 3)
            if (Math.floor(time * 3 + c.y) % 5 === 0) px(g, c.x, y - 1, '#fff0c0')
          }
          // what lives here
          for (const c of k.creatures) {
            if (c.dead) continue
            const y = c.y - cam
            if (y < -50 || y > H + 10) continue
            if (c.kind === 'spider') {
              px(g, c.x, Math.max(0, c.ay - 40 - cam), 'rgba(200,200,210,0.35)', 1, Math.max(0, y - Math.max(0, c.ay - 40 - cam)))
              px(g, c.x - 2, y - 1, '#2a2026', 5, 3)
              for (let k2 = 0; k2 < 3; k2 += 1) {
                px(g, c.x - 4, y - 1 + k2, '#2a2026')
                px(g, c.x + 3, y - 1 + k2, '#2a2026')
              }
              px(g, c.x - 1, y, '#c84848')
              px(g, c.x + 1, y, '#c84848')
            } else if (c.kind === 'bat') {
              const flap = Math.floor(time * 12 + c.phase) % 2
              px(g, c.x - 1, y - 1, '#3a3038', 3, 3)
              px(g, c.x - 4, y - 1 - flap, '#2a2228', 3, 2)
              px(g, c.x + 2, y - 1 - flap, '#2a2228', 3, 2)
              px(g, c.x, y - 1, '#e0d0a0')
            } else if (c.kind === 'crayfish') {
              const f = c.dir
              px(g, c.x - 3, y - 2, '#8a3a2a', 7, 3)
              px(g, c.x + 3 * f - (f < 0 ? 1 : 0), y - 5, '#a84a32', 2, 3) // claws up
              px(g, c.x + 1 * f, y - 5, '#a84a32', 2, 2)
              px(g, c.x - 4 * f, y - 2, '#6a2a1a', 1, 2)
            } else if (c.ext > 0) {
              // a pale hand, reaching from the crack
              const reach = Math.round(c.ext * (c.reach ?? 22))
              const x0 = c.side < 0 ? L : R - reach
              px(g, x0, y - 1, '#c8c4bc', reach, 2)
              const hx = c.side < 0 ? L + reach : R - reach - 4
              px(g, hx, y - 3, '#e0dcd4', 4, 5)
              for (let f = 0; f < 3; f += 1) px(g, c.side < 0 ? hx + 4 : hx - 1, y - 3 + f * 2, '#e0dcd4')
            }
          }
        }
        // coins let go, wishlight, sparks
        for (const d of s.drops) px(g, d.x - 1, d.y - cam - 1 + Math.sin(time * 6) * 1, d.t < 1 && Math.floor(time * 10) % 2 ? '#806030' : '#d8b050', 3, 3)
        for (const b of s.bolts) {
          px(g, b.x - 1, b.y - cam - 5, '#eef4ff', 2, 6)
          px(g, b.x - 1, b.y - cam - 8, 'rgba(220,232,255,0.4)', 2, 3)
        }
        for (const k of s.sparks) px(g, k.x - 2 + k.t * 6, k.y - cam - 2, '#eef4ff', 1, 1)
        // you
        if (s.hurtT <= 0 || Math.floor(time * 12) % 2) shadeFigure(g, me.x, me.y - cam + 1)
        // the dark, closing in: you see by your own glow, your wishlight, the glint of coins
        if (st.dark > 0.05) {
          const lights = [{ x: me.x, y: me.y - 5 - cam, r: st.light }]
          for (const b of s.bolts) lights.push({ x: b.x, y: b.y - cam, r: 26 })
          for (const k of s.stretches) {
            if (k.end - cam > -POOL && k.end - cam < H) lights.push({ x: 80, y: k.end - cam + 4, r: 30 }) // the pool, faintly lit from somewhere
          }
          for (let y = 0; y < H; y += 2) {
            for (let x = L; x < R; x += 2) {
              let lit = 0
              for (const l of lights) lit = Math.max(lit, 1 - Math.hypot(x + 1 - l.x, y + 1 - l.y) / l.r)
              const a = st.dark * clamp(1 - lit * 1.6, 0, 1)
              // in a few soft steps, the edges dithered a little
              const band = Math.round(a * 6 + ((((x + y) >> 1) & 1) - 0.5) * 0.4) / 6
              if (band > 0) {
                g.fillStyle = `rgba(4,4,8,${Math.min(0.95, band).toFixed(2)})`
                g.fillRect(x, y, 2, 2)
              }
            }
          }
          // coins still glint through it
          for (const k of s.stretches) {
            for (const c of k.coins) {
              if (!c.got && Math.floor(time * 2 + c.y) % 4 === 0) px(g, c.x, c.y - cam - 1, 'rgba(255,240,190,0.8)')
            }
          }
        }
        // the face under the water (once, and only for a moment)
        if (s.face && s.face.t < 1.6) {
          const a = Math.min(1, s.face.t * 3, (1.6 - s.face.t) * 2)
          const y = s.face.y - cam
          // an oval, pale, wavering a little with the water
          ;[3, 5, 7, 7, 7, 7, 7, 5, 3].forEach((w, k) => {
            const ripple = Math.round(Math.sin(time * 5 + k * 0.9) * 0.6)
            px(g, s.face.x - (w >> 1) + ripple, y - 5 + k, `rgba(214,218,210,${(0.45 * a).toFixed(2)})`, w, 1)
          })
          px(g, s.face.x - 2, y - 1, `rgba(10,14,18,${a.toFixed(2)})`, 1, 2)
          px(g, s.face.x + 2, y - 1, `rgba(10,14,18,${a.toFixed(2)})`, 1, 2)
          px(g, s.face.x - 1, y + 3, `rgba(10,14,18,${(0.6 * a).toFixed(2)})`, 3, 1)
        }
        // the walls' side: hearts, wishlight, depth, wishes
        g.fillStyle = 'rgba(8,8,12,0.55)'
        g.fillRect(0, 0, L, H)
        g.fillRect(R, 0, W - R, H)
        for (let k = 0; k < HEARTS; k += 1) {
          const c = k < s.hearts ? '#d0566a' : '#3a2a30'
          px(g, 5 + k * 8, 5, c, 2, 2)
          px(g, 8 + k * 8, 5, c, 2, 2)
          px(g, 5 + k * 8, 6, c, 5, 2)
          px(g, 6 + k * 8, 8, c, 3, 1)
          px(g, 7 + k * 8, 9, c)
        }
        const full = chargesAfter(s.pools)
        for (let k = 0; k < full; k += 1) px(g, 8, H - 10 - k * 7, k < s.charges ? '#eef4ff' : '#2e3440', 6, 4)
        digits(g, `${Math.floor(Math.max(0, me.y) / METRE)}m`, R + 5, 6, '#c8d0dc')
        px(g, R + 5, 17, '#c8a050', 3, 3)
        digits(g, s.coins, R + 11, 16, '#e0c070')
        if (s.combo >= 2) digits(g, `x${s.combo}`, R + 5, 28, '#eef4ff')
      },

      status: () => {
        let message
        if (s.over) message = s.message
        else if (s.saidT > 0) message = s.said
        else if (!s.moved && tally) message = `Tonight, ${tally} wish${tally === 1 ? '' : 'es'} brought back up. ← → to move; Space to jump, and for wishlight`
        else message = `${Math.floor(Math.max(0, s.me.y) / METRE)} m down · ${s.coins} wish${s.coins === 1 ? '' : 'es'}${s.charges ? '' : ' · out of wishlight: land to fill it again'}`
        return { score: scoreOf(), over: s.over, message }
      },
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: how deep you went, and the wishes you brought back. */
  drawKeepsake(g, data, w, h) {
    // the shaft
    g.fillStyle = '#2a2a30'
    g.fillRect(w / 2 - 10, 2, 20, h - 4)
    g.fillStyle = '#8aa0b8'
    g.fillRect(w / 2 - 10, 2, 20, 3)
    if (data.depth != null) {
      const d = Math.min(1, data.depth / 400)
      g.fillStyle = '#ece6da'
      g.fillRect(w / 2 - 1, 6 + d * (h - 14), 3, 4) // you, as far down as you got
      g.fillStyle = '#d8b050'
      for (let k = 0; k < Math.min(24, data.coins || 0); k += 1) g.fillRect(w / 2 + 14 + (k % 4) * 4, 6 + Math.floor(k / 4) * 4, 2, 2)
    } else {
      // an older keepsake: acorns in the bucket
      g.fillStyle = '#8a5a2a'
      for (let k = 0; k < Math.min(10, data.hits || 0); k += 1) g.fillRect(w / 2 + 14 + (k % 4) * 4, 6 + Math.floor(k / 4) * 4, 2, 2)
    }
  },
}
