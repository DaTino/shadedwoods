/**
 * The map: a sheet of parchment with the woods drawn on it in ink, as far as you've explored.
 *
 * Everything (the island's coast and the lake round it, stream, paths, bridges, every tree, the
 * hill's hachures, clearings, the minor places) is inked once into a hidden layer. What you've explored is a soft mask over it. Newly explored
 * ground inks itself in over a second or so while the map is open, as if drawn while you look.
 * Names appear once you've found the place. Your exploration can be saved and restored per day.
 */
import { makeRng } from './map/rng.js'
import { themeOf } from './clearings.js'
import { SUMMIT_NAME } from './layout.js'

const MARGIN = 50 // world units shown beyond the map's edge: the rest of the island, and the lake
const PX = 4 // sheet pixels per world unit
const BORDER = 130 // sheet pixels of parchment round the woods (frame, title, compass)
const MASK_PX = 1 // explored-mask pixels per world unit
const INK = '#2b1a10'
const INK_SOFT = 'rgba(43, 26, 16, 0.55)'
const RED_INK = '#8c2a1a'
const WASH = 'rgba(74, 104, 132, 0.36)'
const PAPER = '#e8d8b2'
const FONT = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif"
// where the compass rose and the scale sit on a sheet W wide (kept clear of ink)
const compassAt = (W) => [W - BORDER - 90, W - BORDER - 90, 70]
const scaleAt = (W) => [BORDER + 50, W - BORDER - 50]

export function createParchmentMap(canvas, { woods, layout, hill, sites, seed }) {
  const ctx = canvas.getContext('2d')
  const lo = -MARGIN
  const span = woods.size + MARGIN * 2
  const S = Math.round(span * PX) // the woods, on the sheet
  const W = S + BORDER * 2 // the whole sheet
  const toSheet = (x, z) => [BORDER + (x - lo) * PX, BORDER + (z - lo) * PX]

  let paper = null // painted on first open
  let ink = null
  const explored = makeCanvas(span * MASK_PX, span * MASK_PX)
  const inked = makeCanvas(explored.width, explored.height)
  const ectx = explored.getContext('2d')
  const ictx = inked.getContext('2d')
  const tmp = document.createElement('canvas')
  const trail = [] // where you've walked (world points), drawn as faint red dots
  const rng = makeRng(`${seed}/parchment-reveal`)
  let width = 0
  let height = 0
  let dpr = 1
  let view = { k: 1, ox: 0, oy: 0 }

  function resize() {
    const rect = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = rect.width
    height = rect.height
    canvas.width = Math.max(1, Math.round(width * dpr))
    canvas.height = Math.max(1, Math.round(height * dpr))
    tmp.width = canvas.width
    tmp.height = canvas.height
    const k = Math.min((width - 16) / W, (height - 16) / W)
    view = { k, ox: (width - W * k) / 2, oy: (height - W * k) / 2 }
  }

  /** Mark ground around (x, z) as explored: a soft blot with a ragged edge, like spreading ink. */
  function reveal(x, z, radius) {
    const cx = (x - lo) * MASK_PX
    const cz = (z - lo) * MASK_PX
    const blot = (bx, bz, r) => {
      const g = ectx.createRadialGradient(bx, bz, r * 0.35, bx, bz, r)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ectx.fillStyle = g
      ectx.fillRect(bx - r, bz - r, r * 2, r * 2)
    }
    blot(cx, cz, radius * MASK_PX)
    for (let i = 0; i < 3; i += 1) {
      const a = rng.range(0, Math.PI * 2)
      const d = radius * MASK_PX * rng.range(0.55, 0.85)
      blot(cx + Math.cos(a) * d, cz + Math.sin(a) * d, radius * MASK_PX * rng.range(0.25, 0.4))
    }
    const last = trail[trail.length - 1]
    if (!last || Math.hypot(last[0] - x, last[1] - z) > 2.5) trail.push([x, z])
    if (trail.length > 4000) trail.splice(0, trail.length - 4000)
  }

  /** Your exploration, to keep for the rest of the day (a PNG data URL and your trail). */
  function snapshot() {
    return { mask: explored.toDataURL('image/png'), trail: trail.slice(-1500) }
  }

  function restore(saved) {
    if (!saved?.mask) return
    const img = new Image()
    img.onload = () => {
      ectx.drawImage(img, 0, 0)
      ictx.drawImage(img, 0, 0) // already inked
    }
    img.src = saved.mask
    if (Array.isArray(saved.trail)) trail.push(...saved.trail.filter((p) => Array.isArray(p) && p.length === 2))
  }

  /** Paint the parchment and ink the woods (once; slow-ish, so call it before the map is opened). */
  function prepare() {
    if (paper) return
    paper = paintPaper(W, S, seed)
    ink = paintInk(W, { woods, layout, hill, sites, toSheet, shore: layout.shore })
  }

  /**
   * state: {player: {x, z}, heading, dt, discovered: Set<clearingId>, found: Set (clearing ids,
   * 'summit'), sitesFound: Set<siteId>, boat: {x, z, inland} | null (yours)}
   */
  function render(state) {
    if (!width || !height) return
    prepare()
    const { k, ox, oy } = view
    // newly explored ground inks in
    ictx.globalAlpha = Math.min(1, 1 - Math.exp(-(state.dt || 0.016) * 1.6))
    ictx.drawImage(explored, 0, 0)
    ictx.globalAlpha = 1

    // the ink, through what you've explored
    const t = tmp.getContext('2d')
    t.setTransform(dpr, 0, 0, dpr, 0, 0)
    t.globalCompositeOperation = 'copy'
    t.imageSmoothingEnabled = true
    t.drawImage(ink, ox, oy, W * k, W * k)
    t.globalCompositeOperation = 'destination-in'
    t.drawImage(inked, ox + BORDER * k, oy + BORDER * k, S * k, S * k)
    t.globalCompositeOperation = 'source-over'

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(paper, ox, oy, W * k, W * k)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(tmp, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const screen = (x, z) => {
      const [sx, sz] = toSheet(x, z)
      return [ox + sx * k, oy + sz * k]
    }

    // where you've been: faint red dots
    ctx.fillStyle = 'rgba(140, 42, 26, 0.35)'
    for (const [x, z] of trail) {
      const [sx, sz] = screen(x, z)
      ctx.fillRect(sx - 0.7, sz - 0.7, 1.4, 1.4)
    }

    // your boat, where you came ashore
    if (state.boat) {
      const [bx, bz] = screen(state.boat.x, state.boat.z)
      ctx.save()
      ctx.translate(bx, bz)
      ctx.rotate(state.boat.inland)
      ctx.fillStyle = 'rgba(232, 216, 178, 0.9)'
      ctx.strokeStyle = RED_INK
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(7, 0) // the bow, up the beach
      ctx.quadraticCurveTo(2, -3.5, -6, -2.6)
      ctx.lineTo(-6, 2.6)
      ctx.quadraticCurveTo(2, 3.5, 7, 0)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-2, -2.8)
      ctx.lineTo(-2, 2.8)
      ctx.stroke()
      ctx.restore()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = RED_INK
      ctx.font = `italic 11px ${FONT}`
      ctx.fillText('your boat', bx, bz + 12)
    }

    // names, once found
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const c of woods.clearings) {
      if (!state.discovered.has(c.id)) continue
      const [sx, sz] = screen(c.x, c.z - c.r - 3.5)
      inkText(ctx, c.name, sx, sz, Math.max(12, 15 * Math.min(1.2, k * 1.6)), { italic: true, spacing: 1 })
    }
    if (state.found.has('summit')) {
      const [sx, sz] = screen(hill.x, hill.z + hill.r * 0.42)
      inkText(ctx, SUMMIT_NAME, sx, sz, 13, { italic: true, spacing: 1 })
    }
    for (const site of sites) {
      if (!state.sitesFound.has(site.id)) continue
      const [sx, sz] = screen(site.x, site.z + 4.5)
      inkText(ctx, site.name, sx, sz, 11, { italic: true })
    }

    // you are here
    const [px, pz] = screen(state.player.x, state.player.z)
    const a = state.heading ?? 0
    ctx.save()
    ctx.translate(px, pz)
    ctx.rotate(a)
    ctx.fillStyle = RED_INK
    ctx.strokeStyle = 'rgba(232, 216, 178, 0.9)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(8, 0)
    ctx.lineTo(-5, -5)
    ctx.lineTo(-2.5, 0)
    ctx.lineTo(-5, 5)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }

  return { resize, reveal, render, snapshot, restore, prepare }
}

// ---------------------------------------------------------------- the paper

function paintPaper(W, S, seed) {
  const rng = makeRng(`${seed}/parchment`)
  const c = makeCanvas(W, W)
  const g = c.getContext('2d')

  // a deckled, slightly torn edge
  const edge = []
  const N = 280
  let wob = 0
  for (let i = 0; i < N; i += 1) {
    wob = Math.max(0, Math.min(14, wob + rng.range(-3, 3)))
    const t = (i / N) * 4
    const side = Math.floor(t)
    const u = (t - side) * W
    const inset = 6 + wob + (rng.next() < 0.03 ? rng.range(6, 16) : 0)
    edge.push(side === 0 ? [u, inset] : side === 1 ? [W - inset, u] : side === 2 ? [W - u, W - inset] : [inset, W - u])
  }
  const outline = new Path2D()
  edge.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)))
  outline.closePath()
  g.save()
  g.clip(outline)

  const base = g.createRadialGradient(W * 0.48, W * 0.45, W * 0.05, W / 2, W / 2, W * 0.75)
  base.addColorStop(0, '#eedfbb')
  base.addColorStop(0.6, '#e3cf9f')
  base.addColorStop(1, '#c5a874')
  g.fillStyle = base
  g.fillRect(0, 0, W, W)

  // mottling, stains, fibres, specks
  for (let i = 0; i < 46; i += 1) {
    // broad, uneven tide-marks of age, never quite round
    const x = rng.range(0, W)
    const y = rng.range(0, W)
    const r = rng.range(120, 360)
    const dark = rng.next() < 0.7
    g.save()
    g.translate(x, y)
    g.rotate(rng.range(0, Math.PI))
    g.scale(1, rng.range(0.35, 0.8))
    const blot = g.createRadialGradient(0, 0, 0, 0, 0, r)
    blot.addColorStop(0, dark ? `rgba(150, 105, 55, ${rng.range(0.03, 0.06)})` : `rgba(255, 248, 228, ${rng.range(0.04, 0.08)})`)
    blot.addColorStop(0.7, dark ? 'rgba(150, 105, 55, 0.015)' : 'rgba(255, 248, 228, 0.02)')
    blot.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = blot
    g.fillRect(-r, -r, r * 2, r * 2)
    g.restore()
  }
  {
    // one faint ring where a cup once stood
    const x = rng.range(W * 0.6, W * 0.8)
    const y = rng.range(W * 0.15, W * 0.35)
    g.strokeStyle = 'rgba(130, 85, 40, 0.06)'
    g.lineWidth = 4
    g.beginPath()
    g.arc(x, y, rng.range(45, 60), rng.range(0, 1), rng.range(4, 5.5))
    g.stroke()
  }
  for (let i = 0; i < 7000; i += 1) {
    const x = rng.range(0, W)
    const y = rng.range(0, W)
    const len = rng.range(2, 9)
    const a = rng.range(0, Math.PI)
    g.strokeStyle = rng.next() < 0.5 ? 'rgba(120, 85, 45, 0.07)' : 'rgba(255, 250, 230, 0.1)'
    g.lineWidth = rng.range(0.5, 1.1)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  for (let i = 0; i < 2500; i += 1) {
    g.fillStyle = `rgba(90, 60, 30, ${rng.range(0.05, 0.18)})`
    g.fillRect(rng.range(0, W), rng.range(0, W), rng.range(0.6, 1.6), rng.range(0.6, 1.6))
  }

  // folded in four
  for (const [x0, y0, x1, y1] of [[W / 2, 0, W / 2, W], [0, W / 2, W, W / 2]]) {
    g.strokeStyle = 'rgba(255, 252, 238, 0.35)'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
    g.strokeStyle = 'rgba(110, 75, 40, 0.14)'
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(x0 + (x0 === x1 ? 2 : 0), y0 + (y0 === y1 ? 2 : 0))
    g.lineTo(x1 + (x0 === x1 ? 2 : 0), y1 + (y0 === y1 ? 2 : 0))
    g.stroke()
  }

  // darkened, singed edges
  g.shadowColor = 'rgba(90, 55, 20, 0.6)'
  g.shadowBlur = 40
  g.strokeStyle = 'rgba(120, 80, 35, 0.35)'
  g.lineWidth = 26
  g.stroke(outline)
  g.shadowBlur = 0
  g.strokeStyle = 'rgba(70, 40, 18, 0.55)'
  g.lineWidth = 3
  g.stroke(outline)
  g.restore()

  // the frame, the title, the compass and a scale, always there
  g.strokeStyle = INK
  g.globalAlpha = 0.8
  g.lineWidth = 2.4
  g.lineWidth = 3
  g.strokeRect(BORDER * 0.72, BORDER * 0.72, W - BORDER * 1.44, W - BORDER * 1.44)
  g.lineWidth = 1.2
  g.strokeRect(BORDER * 0.72 + 9, BORDER * 0.72 + 9, W - BORDER * 1.44 - 18, W - BORDER * 1.44 - 18)
  g.globalAlpha = 1
  const day = dayOf(seed)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = INK
  g.font = `italic 46px ${FONT}`
  if ('letterSpacing' in g) g.letterSpacing = '5px'
  g.fillText('The Twilight Woods', W / 2, BORDER * 0.47)
  if ('letterSpacing' in g) g.letterSpacing = '0px'
  if (day) {
    g.font = `italic 24px ${FONT}`
    g.fillStyle = INK_SOFT
    g.fillText(`as they grew on ${day}`, W / 2, W - BORDER * 0.45)
  }
  g.font = `italic 30px ${FONT}`
  g.fillStyle = INK_SOFT
  if ('letterSpacing' in g) g.letterSpacing = '14px'
  g.fillText('the lake', BORDER + 170, BORDER + 70)
  if ('letterSpacing' in g) g.letterSpacing = '0px'
  compassRose(g, ...compassAt(W))
  scaleBar(g, ...scaleAt(W))
  return c
}

function compassRose(g, x, y, r) {
  g.save()
  g.translate(x, y)
  g.globalAlpha = 0.85
  g.strokeStyle = INK
  g.lineWidth = 1
  g.beginPath()
  g.arc(0, 0, r * 0.62, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.arc(0, 0, r * 0.66, 0, Math.PI * 2)
  g.stroke()
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2
    const long = i % 2 === 0
    const len = long ? r : r * 0.55
    const w = long ? r * 0.16 : r * 0.1
    const tip = [Math.cos(a) * len, Math.sin(a) * len]
    const left = [Math.cos(a - Math.PI / 2) * w, Math.sin(a - Math.PI / 2) * w]
    const right = [Math.cos(a + Math.PI / 2) * w, Math.sin(a + Math.PI / 2) * w]
    // one half of each point inked solid, the other left pale: the classic rose
    g.fillStyle = INK
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(...left)
    g.lineTo(...tip)
    g.closePath()
    g.fill()
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(...right)
    g.lineTo(...tip)
    g.closePath()
    g.stroke()
  }
  g.font = `italic 26px ${FONT}`
  g.fillStyle = INK
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('N', 0, -r - 18)
  g.restore()
}

function scaleBar(g, x, y) {
  const len = 50 * PX // fifty paces, near enough
  g.save()
  g.globalAlpha = 0.8
  g.strokeStyle = INK
  g.fillStyle = INK
  g.lineWidth = 1.5
  g.strokeRect(x, y, len, 8)
  for (let i = 0; i < 5; i += 2) g.fillRect(x + (i * len) / 5, y, len / 5, 8)
  g.font = `italic 22px ${FONT}`
  g.textAlign = 'center'
  g.fillText('fifty paces', x + len / 2, y + 30)
  g.restore()
}

function dayOf(seed) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(seed || '')
  if (!m) return ''
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return date.toLocaleDateString([], { day: 'numeric', month: 'long' })
}

// ---------------------------------------------------------------- the ink

function paintInk(W, { woods, layout, hill, sites, toSheet, shore }) {
  const rng = makeRng(`${woods.seed}/ink`)
  const c = makeCanvas(W, W)
  const g = c.getContext('2d')
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const pts = (list) => list.map(([x, z]) => toSheet(x, z))
  // a hand-drawn line: a gentle wobble across the line, never quite ruler-straight
  const wobbly = (list, amp = 0.6) => {
    const phase = rng.range(0, 10)
    return list.map(([x, y], i) => {
      const prev = list[Math.max(0, i - 1)]
      const next = list[Math.min(list.length - 1, i + 1)]
      const tx = next[0] - prev[0]
      const ty = next[1] - prev[1]
      const len = Math.hypot(tx, ty) || 1
      const off = Math.sin(i * 0.31 + phase) * amp + Math.sin(i * 1.7 + phase * 2) * amp * 0.35
      return [x - (ty / len) * off, y + (tx / len) * off]
    })
  }
  const stroke = (list, { width = 1, color = INK, dash = null } = {}) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.setLineDash(dash || [])
    g.beginPath()
    list.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
    g.setLineDash([])
  }

  // the hill: hachures running down its slopes, heavier on the shaded side
  {
    const [hx, hy] = toSheet(hill.x, hill.z)
    for (let a = 0; a < Math.PI * 2; a += 0.045) {
      const shade = 0.5 + 0.5 * Math.cos(a - Math.PI * 0.25) // light from the upper left
      const r0 = hill.r * PX * rng.range(0.3, 0.36)
      const r1 = hill.r * PX * rng.range(0.6, 0.9)
      g.strokeStyle = `rgba(43, 26, 16, ${0.35 + shade * 0.45})`
      g.lineWidth = 0.5 + shade * 1.1
      g.beginPath()
      g.moveTo(hx + Math.cos(a) * r0, hy + Math.sin(a) * r0)
      g.lineTo(hx + Math.cos(a + rng.range(-0.03, 0.03)) * r1, hy + Math.sin(a) * r1)
      g.stroke()
    }
    // the knoll's top: a little cairn
    g.fillStyle = INK
    for (const [dx, dy, r] of [[0, 2, 3.4], [0.5, -2.5, 2.6], [0, -6, 1.8]]) {
      g.beginPath()
      g.ellipse(hx + dx, hy + dy, r * 1.2, r, 0, 0, Math.PI * 2)
      g.fill()
    }
  }

  // the stream: a wash of colour between two inked banks, with ripples
  {
    const center = woods.stream.points
    const half = woods.stream.width / 2
    const side = (s) =>
      center.map((p, i) => {
        const a = center[Math.max(0, i - 1)]
        const b = center[Math.min(center.length - 1, i + 1)]
        const tx = b[0] - a[0]
        const tz = b[1] - a[1]
        const len = Math.hypot(tx, tz) || 1
        return [p[0] - (tz / len) * half * s, p[1] + (tx / len) * half * s]
      })
    const left = wobbly(pts(side(1)), 0.8)
    const right = wobbly(pts(side(-1)), 0.8)
    g.fillStyle = WASH
    g.beginPath()
    ;[...left, ...[...right].reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    g.fill()
    stroke(left, { width: 1.4 })
    stroke(right, { width: 1.4 })
    const mid = pts(center)
    for (let i = 6; i < mid.length - 6; i += 9) {
      const [x, y] = mid[i]
      const [nx, ny] = mid[i + 2]
      const a = Math.atan2(ny - y, nx - x)
      g.save()
      g.translate(x + rng.range(-3, 3), y + rng.range(-3, 3))
      g.rotate(a)
      g.strokeStyle = INK_SOFT
      g.lineWidth = 0.8
      g.beginPath()
      g.moveTo(-6, 0)
      g.quadraticCurveTo(-3, -3, 0, 0)
      g.quadraticCurveTo(3, 3, 6, 0)
      g.stroke()
      g.restore()
    }
  }

  // the island's coast: the lake washed in round it with wave-lines, the beaches stippled
  if (shore) {
    const STEPS = 900
    const coast = (beyond) =>
      Array.from({ length: STEPS }, (_, i) => {
        const theta = (i / STEPS) * Math.PI * 2
        return toSheet(...shore.pointAt(theta, shore.profile(theta).water + beyond))
      })
    const waterline = wobbly(coast(0), 0.9)
    g.fillStyle = 'rgba(74, 104, 132, 0.2)'
    g.beginPath()
    g.rect(-10, -10, W + 20, W + 20)
    waterline.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    g.fill('evenodd')
    // ripples following the shore, fainter further out, broken here and there
    for (const [beyond, alpha] of [[2.5, 0.65], [5.5, 0.5], [9.5, 0.38], [15, 0.27], [22, 0.18], [31, 0.11]]) {
      const line = wobbly(coast(beyond), 1.2)
      g.strokeStyle = `rgba(43, 26, 16, ${alpha})`
      g.lineWidth = 0.9
      g.setLineDash([rng.range(18, 50), rng.range(6, 16), rng.range(8, 24), rng.range(6, 14)])
      g.beginPath()
      line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.closePath()
      g.stroke()
      g.setLineDash([])
    }
    // the beaches: fine sand stipple, shingle, rock
    for (const b of shore.ring(1.1)) {
      const [fx, fy] = toSheet(...b.forest)
      const [wx, wy] = toSheet(...b.waterline)
      const span = Math.hypot(wx - fx, wy - fy)
      const n = Math.round(span / (b.kind === 'boulders' ? 9 : 4))
      for (let i = 0; i < n; i += 1) {
        const u = rng.next() ** 0.8
        const x = fx + (wx - fx) * u + rng.range(-2, 2)
        const y = fy + (wy - fy) * u + rng.range(-2, 2)
        if (b.kind === 'sand' || (b.kind === 'shingle' && rng.chance(0.6))) {
          g.fillStyle = `rgba(43, 26, 16, ${rng.range(0.35, 0.7)})`
          g.fillRect(x - 0.6, y - 0.6, 1.2, 1.2)
        } else {
          g.strokeStyle = INK_SOFT
          g.lineWidth = 0.7
          g.beginPath()
          g.ellipse(x, y, rng.range(1, 2.4), rng.range(0.8, 1.8), rng.range(0, 3), 0, Math.PI * 2)
          g.stroke()
        }
      }
    }
    stroke(waterline, { width: 1.7 })
  }

  // ponds and pools
  for (const p of layout.ponds) {
    const [x, y] = toSheet(p.x, p.z)
    const r = (p.r + 0.3) * PX
    g.fillStyle = WASH
    g.beginPath()
    g.ellipse(x, y, r, r * 0.96, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 1.3
    g.stroke()
    g.strokeStyle = INK_SOFT
    g.lineWidth = 0.7
    g.beginPath()
    g.ellipse(x, y, r * 0.62, r * 0.55, 0, 0.3, Math.PI * 1.6)
    g.stroke()
  }

  // paths (dashed) and trails (dotted)
  for (const e of woods.edges) {
    const line = wobbly(pts(e.points), 0.5)
    if (e.kind === 'path') stroke(line, { width: 1.7, dash: [8, 4.5] })
    else stroke(line, { width: 1.4, dash: [1.2, 4] })
  }

  // bridges and stepping stones
  for (const b of woods.bridges) {
    const [x, y] = toSheet(b.x, b.z)
    g.save()
    g.translate(x, y)
    g.rotate(b.angle)
    const len = (b.span + 1.2) * PX
    if (b.kind === 'bridge') {
      g.fillStyle = PAPER
      g.fillRect(-len / 2, -8, len, 16)
      g.strokeStyle = INK
      g.lineWidth = 1.6
      for (const s of [-8, 8]) {
        g.beginPath()
        g.moveTo(-len / 2, s)
        g.lineTo(len / 2, s)
        g.stroke()
      }
      g.lineWidth = 0.7
      for (let u = -len / 2 + 3; u < len / 2; u += 4) {
        g.beginPath()
        g.moveTo(u, -8)
        g.lineTo(u, 8)
        g.stroke()
      }
    } else {
      g.fillStyle = INK
      for (let i = 0; i < 4; i += 1) {
        g.beginPath()
        g.ellipse(-len / 2 + ((i + 0.5) * len) / 4, i % 2 ? 1.5 : -1.5, 3.4, 2.6, 0, 0, Math.PI * 2)
        g.fill()
      }
    }
    g.restore()
  }

  // clearings: open ground ringed with tufts, and what people gather round
  for (const cl of woods.clearings) {
    const [x, y] = toSheet(cl.x, cl.z)
    const r = cl.r * PX
    g.strokeStyle = INK
    g.lineWidth = 1
    for (let a = 0; a < Math.PI * 2; a += 0.16 + rng.range(0, 0.08)) {
      const rr = r * rng.range(0.94, 1.06)
      const tx = x + Math.cos(a) * rr
      const ty = y + Math.sin(a) * rr
      g.beginPath()
      g.moveTo(tx - 1.5, ty + 1.5)
      g.lineTo(tx, ty - 2)
      g.lineTo(tx + 1.5, ty + 1.5)
      g.stroke()
    }
    const h = layout.hearths.find((hh) => hh.clearing === cl.id)
    if (h) {
      const [fx, fy] = toSheet(h.x, h.z)
      g.save()
      g.translate(fx, fy)
      g.scale(1.5, 1.5)
      focalGlyph(g, themeOf(cl.id).focal, 0, 0)
      g.restore()
    }
  }

  // every tree and stone, top of the sheet first so the nearer ones overlap
  const boards = [...layout.boards].sort((a, b) => a.z - b.z)
  for (const b of boards) {
    const [x, y] = toSheet(b.x, b.z)
    if (x < -20 || y < -20 || x > W + 20 || y > W + 20) continue
    boardGlyph(g, b, x, y, rng)
  }

  // the minor places, a little larger than life, each in a small clearing of parchment
  for (const site of sites) {
    const [x, y] = toSheet(site.x, site.z)
    g.save()
    g.globalCompositeOperation = 'destination-out'
    const halo = g.createRadialGradient(x, y - 6, 4, x, y - 6, 24)
    halo.addColorStop(0, 'rgba(0,0,0,0.9)')
    halo.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = halo
    g.fillRect(x - 26, y - 32, 52, 52)
    g.restore()
    g.save()
    g.translate(x, y)
    g.scale(1.6, 1.6)
    siteGlyph(g, site.kind, 0, 0, rng)
    g.restore()
  }

  // keep the compass rose and the scale clean
  g.save()
  g.globalCompositeOperation = 'destination-out'
  const [cx, cy, cr] = compassAt(W)
  const clear = g.createRadialGradient(cx, cy, cr * 1.1, cx, cy, cr * 1.5)
  clear.addColorStop(0, 'rgba(0,0,0,1)')
  clear.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = clear
  g.fillRect(cx - cr * 1.6, cy - cr * 1.6, cr * 3.2, cr * 3.2)
  const [sx, sy] = scaleAt(W)
  g.fillStyle = 'rgba(0,0,0,1)'
  g.fillRect(sx - 14, sy - 14, 50 * PX + 28, 58)
  g.restore()
  return c
}

/** Trees and stones as small ink drawings; undergrowth is left out (it would only be noise). */
function boardGlyph(g, b, x, y, rng) {
  const name = b.sprite
  const size = Math.max(6, Math.min(16, b.w * PX * 0.42))
  g.lineWidth = 0.85
  g.strokeStyle = 'rgba(43, 26, 16, 0.82)'
  g.fillStyle = PAPER
  if (name.startsWith('pine')) {
    const h = size * 1.5
    g.beginPath()
    g.moveTo(x, y - h)
    g.lineTo(x + size * 0.45, y - h * 0.15)
    g.lineTo(x - size * 0.45, y - h * 0.15)
    g.closePath()
    g.fill()
    g.stroke()
    g.beginPath()
    g.moveTo(x - size * 0.22, y - h * 0.55)
    g.lineTo(x + size * 0.22, y - h * 0.55)
    g.stroke()
    trunk(g, x, y, h * 0.15)
  } else if (/^(oak|maple|birch|hollow|elder)/.test(name)) {
    const s = name === 'elder' ? size * 2.2 : name.startsWith('birch') ? size * 0.7 : size
    const cy = y - s * 0.75
    g.beginPath()
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.4
      g.moveTo(x + Math.cos(a) * s * 0.28 + s * 0.3, cy + Math.sin(a) * s * 0.22)
      g.arc(x + Math.cos(a) * s * 0.28, cy + Math.sin(a) * s * 0.22, s * 0.3, 0, Math.PI * 2)
    }
    g.fill()
    g.stroke()
    // shading on the dark side
    g.strokeStyle = INK_SOFT
    g.lineWidth = 0.6
    for (let i = 0; i < 3; i += 1) {
      g.beginPath()
      g.moveTo(x + s * (0.05 + i * 0.12), cy + s * 0.25)
      g.lineTo(x + s * (0.2 + i * 0.12), cy + s * 0.05)
      g.stroke()
    }
    g.strokeStyle = INK
    g.lineWidth = 0.9
    trunk(g, x, y, s * 0.35)
    if (name === 'hollow') {
      g.fillStyle = INK
      g.beginPath()
      g.ellipse(x, y - s * 0.12, 1.4, 2.2, 0, 0, Math.PI * 2)
      g.fill()
    }
  } else if (/^(bare|dead|belltree|ribbontree|owltree)/.test(name)) {
    const h = size * 1.25
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x, y - h * 0.55)
    g.lineTo(x - h * 0.35, y - h)
    g.moveTo(x, y - h * 0.55)
    g.lineTo(x + h * 0.32, y - h * 0.95)
    g.moveTo(x, y - h * 0.7)
    g.lineTo(x + rng.range(-0.1, 0.1) * h, y - h * 1.05)
    g.stroke()
  } else if (name === 'yew') {
    const s = size * 2
    g.fillStyle = INK
    g.beginPath()
    g.ellipse(x, y - s * 0.7, s * 0.55, s * 0.6, 0, 0, Math.PI * 2)
    g.fill()
  } else if (name === 'pole') {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x, y - size * 1.6)
    g.stroke()
    g.beginPath()
    g.arc(x, y - size * 1.7, size * 0.22, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  } else if (/^(megalith|stone)/.test(name)) {
    const h = name.startsWith('megalith') ? 9 : 6
    g.fillStyle = INK
    g.beginPath()
    g.roundRect(x - 2, y - h, 4, h, [2, 2, 0, 0])
    g.fill()
  } else if (name.startsWith('boulder')) {
    g.beginPath()
    g.ellipse(x, y - 1.5, Math.max(2, b.w * PX * 0.25), Math.max(1.5, b.w * PX * 0.16), 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  } else if (name === 'log') {
    g.beginPath()
    g.roundRect(x - b.w * PX * 0.42, y - 3, b.w * PX * 0.84, 3.4, 1.7)
    g.fill()
    g.stroke()
  } else if (name.startsWith('reeds')) {
    g.lineWidth = 0.6
    for (let i = -1; i <= 1; i += 1) {
      g.beginPath()
      g.moveTo(x + i * 1.5, y)
      g.lineTo(x + i * 2, y - 4)
      g.stroke()
    }
  }
}

function trunk(g, x, y, len) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x, y - len)
  g.stroke()
}

/** What a clearing gathers round: a fire, a lantern, a ring of lights (pools are drawn as water). */
function focalGlyph(g, focal, x, y) {
  g.strokeStyle = INK
  g.fillStyle = INK
  g.lineWidth = 1
  if (focal.endsWith('fire')) {
    g.beginPath()
    g.moveTo(x, y - 7)
    g.quadraticCurveTo(x + 5, y - 1, x, y + 2)
    g.quadraticCurveTo(x - 5, y - 1, x, y - 7)
    g.fill()
    for (const a of [-0.9, -0.3, 0.3, 0.9]) {
      g.beginPath()
      g.moveTo(x + Math.sin(a) * 7, y - 3 - Math.cos(a) * 7)
      g.lineTo(x + Math.sin(a) * 10, y - 3 - Math.cos(a) * 10)
      g.stroke()
    }
  } else if (focal.startsWith('lantern')) {
    lanternGlyph(g, x, y)
  } else if (focal === 'wisps') {
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2
      g.beginPath()
      g.arc(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 1.8, 0, Math.PI * 2)
      g.stroke()
    }
  } else if (focal === 'fernglow') {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2
      const fx = x + Math.cos(a) * 6
      const fy = y + Math.sin(a) * 6
      for (let k = 0; k < 3; k += 1) {
        const b = (k / 3) * Math.PI
        g.beginPath()
        g.moveTo(fx - Math.cos(b) * 2.5, fy - Math.sin(b) * 2.5)
        g.lineTo(fx + Math.cos(b) * 2.5, fy + Math.sin(b) * 2.5)
        g.stroke()
      }
    }
  }
}

function lanternGlyph(g, x, y) {
  g.strokeStyle = INK
  g.fillStyle = INK
  g.lineWidth = 1
  g.strokeRect(x - 2.5, y - 8, 5, 7)
  g.beginPath()
  g.arc(x, y - 8, 2, Math.PI, 0)
  g.stroke()
  g.fillRect(x - 1, y - 6, 2, 3)
  for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) {
    g.beginPath()
    g.moveTo(x + Math.sin(a) * 7, y - 4.5 - Math.cos(a) * 7)
    g.lineTo(x + Math.sin(a) * 10, y - 4.5 - Math.cos(a) * 10)
    g.stroke()
  }
}

/** Each minor place's little drawing. */
function siteGlyph(g, kind, x, y, rng) {
  g.save()
  g.strokeStyle = INK
  g.fillStyle = INK
  g.lineWidth = 1.1
  const path = (fn) => {
    g.beginPath()
    fn()
    g.stroke()
  }
  switch (kind) {
    case 'mushrooms':
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2
        g.beginPath()
        g.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 5, 1.3, Math.PI, 0)
        g.fill()
      }
      break
    case 'shrine':
      g.fillStyle = PAPER
      g.fillRect(x - 4, y - 7, 8, 7)
      g.strokeRect(x - 4, y - 7, 8, 7)
      path(() => {
        g.moveTo(x - 6, y - 7)
        g.lineTo(x, y - 12)
        g.lineTo(x + 6, y - 7)
      })
      g.fillStyle = INK
      g.fillRect(x - 1, y - 5, 2, 3)
      break
    case 'log':
      g.fillStyle = PAPER
      g.beginPath()
      g.roundRect(x - 9, y - 4, 18, 5, 2.5)
      g.fill()
      g.stroke()
      path(() => g.ellipse(x + 8, y - 1.5, 1.6, 2.4, 0, 0, Math.PI * 2))
      break
    case 'well':
      path(() => g.ellipse(x, y - 2, 5, 3, 0, 0, Math.PI * 2))
      path(() => {
        g.moveTo(x - 5, y - 2)
        g.lineTo(x - 5, y - 11)
        g.lineTo(x + 5, y - 11)
        g.lineTo(x + 5, y - 2)
      })
      break
    case 'arch':
      g.lineWidth = 2.4
      path(() => {
        g.moveTo(x - 6, y)
        g.lineTo(x - 6, y - 7)
        g.arc(x, y - 7, 6, Math.PI, 0)
        g.lineTo(x + 6, y)
      })
      break
    case 'chimney':
      g.fillRect(x - 2, y - 12, 4, 12)
      g.lineWidth = 0.8
      g.setLineDash([2, 2])
      path(() => {
        g.moveTo(x, y - 13)
        g.bezierCurveTo(x + 4, y - 16, x - 3, y - 19, x + 2, y - 23)
      })
      g.setLineDash([])
      g.lineWidth = 0.7
      g.strokeRect(x - 7, y - 5, 14, 9) // where the walls were
      break
    case 'graves':
      for (let i = -1; i <= 1; i += 1) {
        const gx = x + i * 5
        if (i === 0) {
          g.fillRect(gx - 0.8, y - 8, 1.6, 8)
          g.fillRect(gx - 2.6, y - 6, 5.2, 1.5)
        } else {
          g.beginPath()
          g.roundRect(gx - 1.8, y - 6, 3.6, 6, [1.8, 1.8, 0, 0])
          g.fill()
        }
      }
      break
    case 'signpost':
      path(() => {
        g.moveTo(x, y)
        g.lineTo(x, y - 13)
      })
      for (const [dy, dir] of [[-11, -1], [-7, 1]]) {
        path(() => {
          g.moveTo(x, y + dy)
          g.lineTo(x + dir * 7, y + dy)
          g.lineTo(x + dir * 5.5, y + dy - 1.5)
          g.moveTo(x + dir * 7, y + dy)
          g.lineTo(x + dir * 5.5, y + dy + 1.5)
        })
      }
      break
    case 'bench':
      path(() => {
        g.moveTo(x - 7, y - 5)
        g.lineTo(x + 7, y - 5)
        g.moveTo(x - 7, y - 2.5)
        g.lineTo(x + 7, y - 2.5)
        g.moveTo(x - 5, y - 2.5)
        g.lineTo(x - 5, y + 1)
        g.moveTo(x + 5, y - 2.5)
        g.lineTo(x + 5, y + 1)
      })
      break
    case 'bell':
      bareGlyph(g, x - 2, y, 18)
      path(() => {
        g.moveTo(x + 3, y - 12)
        g.lineTo(x + 3, y - 8)
      })
      g.beginPath()
      g.moveTo(x - 0.5, y - 2)
      g.quadraticCurveTo(x - 0.5, y - 8, x + 3, y - 8)
      g.quadraticCurveTo(x + 6.5, y - 8, x + 6.5, y - 2)
      g.closePath()
      g.fill()
      break
    case 'ribbons':
      bareGlyph(g, x, y, 20)
      g.lineWidth = 0.7
      for (let i = 0; i < 5; i += 1) {
        const rx = x - 8 + i * 4 + rng.range(-1, 1)
        path(() => {
          g.moveTo(rx, y - 16)
          g.quadraticCurveTo(rx + 2, y - 12, rx, y - 9)
        })
      }
      break
    case 'owl':
      bareGlyph(g, x, y, 20)
      g.fillStyle = PAPER
      g.beginPath()
      g.ellipse(x + 4, y - 15, 3.4, 4, 0, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = INK
      for (const dx of [-1.3, 1.3]) {
        g.beginPath()
        g.arc(x + 4 + dx, y - 16, 0.9, 0, Math.PI * 2)
        g.fill()
      }
      break
    case 'scarecrow':
      path(() => {
        g.moveTo(x, y)
        g.lineTo(x, y - 12)
        g.moveTo(x - 6, y - 8)
        g.lineTo(x + 6, y - 8)
        g.moveTo(x - 4, y - 14.5)
        g.lineTo(x + 4, y - 14.5)
      })
      path(() => g.arc(x, y - 12.5, 2, 0, Math.PI * 2))
      // the field: a few furrows
      g.lineWidth = 0.6
      g.strokeStyle = INK_SOFT
      for (let i = -2; i <= 2; i += 1) {
        path(() => {
          g.moveTo(x - 14, y + 5 + i * 3)
          g.lineTo(x + 14, y + 4 + i * 3)
        })
      }
      break
    case 'mirror':
      // the pool is drawn with the water; the sky it holds is a star
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2
        path(() => {
          g.moveTo(x, y)
          g.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4)
        })
      }
      break
    case 'lantern':
      lanternGlyph(g, x, y)
      break
    case 'birches':
      g.lineWidth = 0.6
      g.setLineDash([1.5, 2.5])
      path(() => g.arc(x, y, 4.4 * PX, 0, Math.PI * 2))
      g.setLineDash([])
      break
    default:
      break
  }
  g.restore()
}

/** A bare tree: trunk and a few limbs. */
function bareGlyph(g, x, y, h) {
  g.save()
  g.lineWidth = 1.2
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x, y - h * 0.55)
  g.lineTo(x - h * 0.35, y - h)
  g.moveTo(x, y - h * 0.55)
  g.lineTo(x + h * 0.32, y - h * 0.92)
  g.moveTo(x, y - h * 0.7)
  g.lineTo(x + h * 0.05, y - h * 1.05)
  g.stroke()
  g.restore()
}

function inkText(ctx, text, x, y, size, { italic = false, spacing = 0 } = {}) {
  ctx.font = `${italic ? 'italic ' : ''}${size}px ${FONT}`
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`
  ctx.lineWidth = 3.5
  ctx.strokeStyle = 'rgba(234, 219, 184, 0.85)'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = INK
  ctx.fillText(text, x, y)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w)
  c.height = Math.ceil(h)
  return c
}
