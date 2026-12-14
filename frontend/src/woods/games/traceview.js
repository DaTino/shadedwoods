/**
 * What tonight's play has left in the woods, drawn there for everyone: cairns standing where they
 * were built (your own too, and as you come back to it, a glimpse of one more stone on top that's
 * gone when you get close: the haunting), and lanterns set on the lake near the landings. Lines in
 * the sky are drawn by the sky itself (sky/render.js setLines). Everything here is anonymous.
 *
 * deps: {scene, traces, terrain, shore, stream, cairns (from places.cairnSpots)}
 */
import * as THREE from 'three'
import { LAKE_LEVEL, landingAt } from '../shore.js'
import { stoneFor, stoneSprite } from './cairn.js'
import { canvas } from './kit.js'

const PX = 0.025 // world units per cairn pixel
const REFRESH = 120 // seconds between looks at what's been left

function cairnCanvas(stones, extra = false) {
  const base = { w: 44, h: 12, seed: 7 }
  const all = [[base.w, base.h, 0, base.seed], ...stones]
  const tall = all.reduce((a, st) => a + st[1], 0) + (extra ? 8 : 0)
  const wide = 60
  return canvas(wide, tall + 2, (g) => {
    let y = tall + 2
    for (const [w, h, x, seed] of all) {
      const img = stoneSprite({ w, h, seed })
      y -= h
      g.drawImage(img, Math.round(wide / 2 + x - w / 2), y)
    }
    if (extra) {
      // one more, on top, that you didn't put there
      const st = stoneFor('elsewhere', stones.length)
      g.drawImage(stoneSprite({ ...st, w: Math.min(st.w, 16), h: 6 }), Math.round(wide / 2 + (stones.at(-1)?.[2] ?? 0) - 8), y - 6)
    }
  })
}

function spriteOf(c) {
  const tex = new THREE.CanvasTexture(c)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.4 }))
  sprite.scale.set(c.width * PX, c.height * PX, 1)
  sprite.center.set(0.5, 0)
  return sprite
}

export function createTraceView({ scene, traces, terrain, shore, stream, cairns }) {
  const group = new THREE.Group()
  scene.add(group)
  let built = [] // {sprite, ghost?, x, z}
  let lanterns = []
  let lastLook = -Infinity
  let alive = true

  function clearCairns() {
    for (const b of built) {
      for (const s of [b.sprite, b.ghost]) {
        if (!s) continue
        group.remove(s)
        s.material.map.dispose()
        s.material.dispose()
      }
    }
    built = []
  }

  async function look(near) {
    if (!traces) return
    const places = cairns.filter((c) => Math.hypot(c.x - near.x, c.z - near.z) < 90)
    const found = await Promise.all(places.map((c) => traces.list('cairn', c.place).then((list) => ({ c, list }))))
    const boats = await traces.list('rowing', 'lake')
    if (!alive) return
    clearCairns()
    for (const { c, list } of found) {
      // a few cairns at each spot, side by side on the stones
      list.slice(0, 5).forEach((t, i) => {
        const stones = t.data?.stones
        if (!Array.isArray(stones) || !stones.length) return
        const x = c.x + (i - (list.length - 1) / 2) * 1.4
        const z = c.z + (i % 2) * 0.6
        const y = terrain.height(x, z) - 0.05
        const sprite = spriteOf(cairnCanvas(stones))
        sprite.position.set(x, y, z)
        group.add(sprite)
        let ghost = null
        if (t.mine) {
          ghost = spriteOf(cairnCanvas(stones, true))
          ghost.position.set(x, y, z)
          ghost.material.opacity = 0
          group.add(ghost)
        }
        built.push({ sprite, ghost, x, z })
      })
    }
    lanterns = boats
      .map((t) => t.data)
      .filter((d) => typeof d?.bearing === 'number')
      .slice(-30)
      .map((d, i) => {
        const land = landingAt(shore, stream, d.bearing)
        const out = 6 + (d.out ?? 0) * 14 + (i % 3)
        const a = land.inland + Math.PI // out toward the open water
        return { x: land.x + Math.cos(a) * out + (i % 2 ? 0.8 : -0.8), z: land.z + Math.sin(a) * out, phase: i * 1.7 }
      })
  }

  return {
    /** Look again soon (after you've left something). */
    refresh() {
      lastLook = -Infinity
    },

    /** Each frame: dyn (the billboard batch), at {x, z} (you), time, day (light.day 0–1). */
    update(dyn, at, time, day) {
      if (time - lastLook > REFRESH) {
        lastLook = time
        look(at)
      }
      const dim = 0.35 + 0.65 * day
      for (const b of built) {
        b.sprite.material.color.setScalar(dim)
        if (b.ghost) {
          // the haunting: from a little way off, one more stone on top; gone when you're close
          const d = Math.hypot(b.x - at.x, b.z - at.z)
          const k = Math.max(0, Math.min(1, (d - 7) / 5)) * Math.max(0, Math.min(1, (30 - d) / 8))
          b.ghost.material.opacity = k
          b.ghost.material.color.setScalar(dim)
          b.sprite.visible = k < 0.5
        }
      }
      for (const l of lanterns) {
        if (Math.hypot(l.x - at.x, l.z - at.z) > 120) continue
        dyn.add('spirit', l.x, LAKE_LEVEL + 0.35 + Math.sin(time * 1.3 + l.phase) * 0.05, l.z, 0.32, { tint: [1, 0.78, 0.42] })
      }
      for (const c of cairns) {
        if (Math.hypot(c.x - at.x, c.z - at.z) > 60) continue
        dyn.add('boulder_0', c.x, terrain.height(c.x, c.z) - 0.1, c.z, 0.7) // a flat stone to build on
      }
    },

    dispose() {
      alive = false
      clearCairns()
      scene.remove(group)
    },
  }
}
