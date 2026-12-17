/**
 * The tales the fireflies tell at the bench: four stories of the peoples of the western Great Lakes,
 * each as it has been shared publicly by the nation's own people or a public body working with them,
 * and credited so. Told in pictures only: outlines, drawn in firefly light, six to a tale. The
 * pictures follow those tellings as closely as outlines can; they don't add to them.
 *
 * A picture is a list of strokes (polylines) in a frame 100 wide and 50 high, y up. The fireflies
 * spread themselves evenly along a picture's strokes (sample), and drift from one picture to the
 * next (nearest first, so the shapes flow into each other).
 */

// ---- drawing with strokes ----

const ellipse = (cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, n = 18) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + ((a1 - a0) * i) / n) * rx, cy + Math.sin(a0 + ((a1 - a0) * i) / n) * ry])
const wave = (x0, x1, y, amp = 0.8, period = 7) => Array.from({ length: Math.ceil((x1 - x0) / 1.5) + 1 }, (_, i) => [x0 + i * 1.5, y + Math.sin(((x0 + i * 1.5) / period) * Math.PI * 2) * amp])
/** Move, scale and (if flip) mirror a shape's strokes. */
const place = (strokes, dx, dy, s = 1, flip = false) => strokes.map((st) => st.map(([x, y]) => [dx + (flip ? -x : x) * s, dy + y * s]))

// the shapes (each facing right, standing at y = 0)
const BEAR = [
  [[1, 4], [0, 6], [2, 9], [7, 11], [12, 11], [14, 12], [16, 10], [17, 11.5], [19, 11], [20, 10.5], [23, 8.5], [22.5, 7.5], [20, 7.5], [18, 6.5], [17, 6], [17, 0], [15, 0], [15, 4], [8, 4], [7, 0], [5, 0], [4.5, 3], [1, 4]],
]
const BEAR_LYING = [[[0, 0], [4, 2.5], [10, 4.5], [16, 6], [20, 7], [22, 8.6], [23, 10], [24, 8.8], [26, 8.4], [28.5, 6.8], [28, 5.6], [33, 2.5], [42, 0]]] // a bear lying down, head up: a dune
const HEAD = [[[0, 0], [1, 1.5], [1.6, 2.6], [2.2, 2], [3.5, 2.4], [4.8, 2], [5.4, 2.6], [6, 1.4], [7, 0]]] // a swimming head: ears, and the water
const PINE = [[[1.5, 0], [1.5, 1.5]], [[-2.5, 1.5], [1.5, 6], [5.5, 1.5], [-2.5, 1.5]], [[-1.5, 4.5], [1.5, 9], [4.5, 4.5]]]
const BARE = [[[0, 0], [0, 7]], [[0, 4], [-3, 7]], [[0, 5], [3, 8]], [[0, 7], [-1, 10]], [[0, 7], [1.5, 10]]]
const FLAME = [[[0, 0], [1, 3], [2, 1.5], [3, 6], [4, 2], [5, 4], [6, 0]]]
const ISLAND = [[[0, 0], [2, 2], [6, 3], [10, 3], [14, 2], [16, 0]], ...place(PINE, 6, 2.8, 0.45), ...place(PINE, 10, 2.6, 0.4)]
const MOON = [ellipse(0, 0, 3.5, 3.5)]
const EAGLE = [[[-11, 3], [-7, 5], [-4, 4], [-1.5, 5], [0, 6], [1.5, 5], [4, 4], [7, 5], [11, 3], [7, 2], [2, 1], [1, -3], [-1, -3], [-2, 1], [-7, 2], [-11, 3]], ellipse(0, 6.8, 1, 1, 0, Math.PI * 2, 8)]
const MOOSE = [
  [[0, 9], [2, 13], [10, 14], [14, 15], [16, 14], [18, 15], [22, 13], [24.5, 12.5], [25.5, 11], [23.5, 10], [21, 11], [19, 10.5], [18, 9], [18, 0], [16.5, 0], [16.5, 8], [6, 8], [5, 0], [3.5, 0], [3.5, 8], [0, 9]],
  [[18, 15], [16, 18.5], [17.5, 17.5], [18.5, 19.5], [19.5, 17.5], [21, 19], [21, 16]],
]
const WOLF = [[[0, 8], [3, 9], [5, 8], [7, 9], [14, 9], [16, 10], [17, 12.5], [18, 11], [19, 12.5], [20, 10], [23, 9], [22, 8], [19, 8], [18, 7], [17, 7], [17, 0], [16, 0], [15.5, 6], [7, 6], [6, 0], [5, 0], [5, 6], [3, 7], [0, 8]]]
const CRANE = [[[6, 0], [6, 7]], [[8, 0], [7.5, 7]], ellipse(7, 9, 4, 2), [[10, 10], [11.5, 13], [12, 17], [14, 17.6], [16.5, 17.2]]]
const PERSON = [ellipse(0, 9, 1, 1, 0, Math.PI * 2, 8), [[0, 8], [0, 4]], [[0, 7], [-2, 5]], [[0, 7], [2, 5]], [[0, 4], [-1.5, 0]], [[0, 4], [1.5, 0]]]
const BENT = [ellipse(1.5, 7.5, 1, 1, 0, Math.PI * 2, 8), [[1, 6.6], [0, 3.6]], [[0.6, 5.6], [2, 3.4]], [[0, 3.6], [-1, 0]], [[0, 3.6], [1.2, 0]]] // walking, weak
const LYING = [ellipse(9, 1, 1, 1, 0, Math.PI * 2, 8), [[8, 1], [3, 0.6]], [[3, 0.6], [0, 0]], [[3, 0.6], [0, 1.2]], [[6.5, 1], [5, 2.6]]]
const KNEELING = [ellipse(0, 6.4, 1, 1, 0, Math.PI * 2, 8), [[0, 5.4], [0, 2.4]], [[0, 4.8], [-2, 7.6]], [[0, 4.8], [2, 7.6]], [[0, 2.4], [2, 2]], [[2, 2], [2.4, 0]], [[0, 2.4], [-1.8, 0]]]
const GIANT = place(PERSON, 0, 0, 2.6)
const MAPLE = [
  [[-0.8, 0], [-0.8, 7]], [[0.8, 0], [0.8, 7]],
  [[0, 7], [-5, 12]], [[0, 7], [5, 12]], [[0, 8], [0, 14]],
  ellipse(-6, 13, 4.5, 3.6), ellipse(6, 13, 4.5, 3.6), ellipse(0, 17, 5.5, 4), ellipse(-3, 20, 3.5, 2.5), ellipse(3.5, 20, 3.5, 2.5),
]
const DROPS = (x, y) => [[[x, y], [x, y - 0.8]], [[x + 0.4, y - 2], [x + 0.4, y - 2.8]], [[x, y - 4], [x, y - 4.8]]]
const VESSEL = [[[-2, 0], [2, 0], [2.6, 2.6], [-2.6, 2.6], [-2, 0]]] // a birch-bark container
const SERPENT = (x0, x1, y, amp = 4) => {
  const body = Array.from({ length: 30 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / 29
    return [x, y + Math.sin((i / 29) * Math.PI * 3) * amp]
  })
  const [hx, hy] = body[body.length - 1]
  return [body, ellipse(hx + 1.6, hy, 2, 1.2, 0, Math.PI * 2, 10), [[hx + 3.4, hy], [hx + 5, hy + 0.6]], [[hx + 3.4, hy], [hx + 5, hy - 0.6]]]
}
const BANKS = (x0, x1, y, amp, gap = 3) => [wave(x0, x1, y + gap, amp, 26), wave(x0, x1, y - gap, amp, 26)]
/** A towering cliff of the Dells: its face at x (facing right, or left if flip), its top running back, the rock in beds. */
const CLIFF = (x, flip = false) => {
  const f = flip ? -1 : 1
  return [
    [[x - f * 22, 34], [x - f * 3, 34], [x + f * 0.5, 31], [x - f * 1, 25], [x + f * 1.5, 19], [x - f * 0.5, 13], [x + f * 1, 7], [x, 0]],
    [[x - f * 20, 26], [x - f * 1.2, 26]],
    [[x - f * 18, 17], [x + f * 0.8, 17]],
    [[x - f * 21, 9], [x + f * 0.2, 9]],
  ]
}

// ---- the tales ----

export const TALES = {
  sleepingbear: {
    title: 'Sleeping Bear',
    credit: 'Anishinaabe (Michigan), as shared by the National Park Service at Sleeping Bear Dunes',
    scenes: [
      // fire in the forest on the far shore of the lake
      [[[0, 10], [100, 10]], ...[10, 24, 38, 52, 66, 80].flatMap((x) => place(PINE, x, 10, 1.3)), ...[22, 36, 50, 64].flatMap((x) => place(FLAME, x, 12, 1.4)), wave(0, 100, 5)],
      // the mother bear and her two cubs go into the lake
      [...place(BEAR, 34, 12, 1.4), ...place(BEAR, 14, 12, 0.6), ...place(BEAR, 66, 12, 0.6), wave(0, 100, 12, 0.6)],
      // swimming through the night; the cubs fall behind
      [wave(0, 100, 16, 0.7), ...place(HEAD, 70, 16, 1.3), ...place(HEAD, 42, 16, 0.8), ...place(HEAD, 24, 16, 0.8), ...place(MOON, 86, 40)],
      // she reaches the far shore alone, and looks back
      [[[58, 12], [66, 15], [100, 15]], ...place(BEAR, 92, 15, 1.1, true), wave(0, 58, 12, 0.6)],
      // where the cubs went down, two islands rise
      [wave(0, 100, 12, 0.6), ...place(ISLAND, 12, 12, 1.4), ...place(ISLAND, 48, 12, 1.4)],
      // she lies on the shore, a dune, watching them still
      [wave(0, 52, 12, 0.6), ...place(ISLAND, 4, 12, 1.1), ...place(ISLAND, 26, 12, 1.1), ...place(BEAR_LYING, 56, 12, 1.05)],
    ],
  },
  serpent: {
    title: 'The Serpent of the Wisconsin River',
    credit: 'Ho-Chunk (Wisconsin), as shared by the Lower Wisconsin State Riverway Board',
    scenes: [
      // a great spirit, a serpent, among the northern forests
      [...[6, 18, 30, 68, 80, 91].flatMap((x) => place(PINE, x, 6, 1.6)), ...SERPENT(36, 64, 22, 3)],
      // he journeys toward the sea, his body leaving a trail
      [...SERPENT(40, 92, 25, 5), wave(4, 40, 25, 4, 34)],
      // water fills the trail he leaves behind
      [...BANKS(0, 70, 25, 4), ...SERPENT(70, 96, 25, 3)],
      // the movements of his tail make lakes
      [...BANKS(0, 76, 25, 4), ellipse(20, 38, 8, 3.5), ellipse(52, 12, 9, 3.5), ...SERPENT(74, 93, 25, 2.5)],
      // at the Dells he forces his way through the stone
      [...CLIFF(44), ...CLIFF(58, true), ...SERPENT(26, 52, 4, 1.5)],
      // the river runs on between the towering cliffs
      [...CLIFF(44), ...CLIFF(58, true), ...place(PINE, 30, 34, 1.1), ...place(PINE, 70, 34, 1.1), wave(45, 57, 3, 0.5, 4), wave(46, 56, 6, 0.4, 4)],
    ],
  },
  maple: {
    title: 'The Gift of the Maple',
    credit: 'Ojibwe (Minnesota), as told by Anton Treuer',
    scenes: [
      // the spring woods, the snow going; a starving man, walking
      [[[0, 6], [100, 6]], ...[8, 22, 72, 88].flatMap((x) => place(BARE, x, 6, 2.2)), ...place(BENT, 48, 6, 2), [[30, 7], [36, 7]], [[60, 7], [66, 7]]],
      // he falls, and calls out to the Creator
      [[[0, 6], [100, 6]], ...[8, 22, 72, 88].flatMap((x) => place(BARE, x, 6, 2.2)), ...place(KNEELING, 50, 6, 2.2)],
      // a being, misaabe, comes to him from the trees
      [[[0, 6], [100, 6]], ...[8, 88].flatMap((x) => place(BARE, x, 6, 2.2)), ...place(KNEELING, 36, 6, 2), ...place(GIANT, 62, 6, 1.4)],
      // he cuts his own leg
      [[[0, 6], [100, 6]], ...place(KNEELING, 36, 6, 2), ...place(GIANT, 62, 6, 1.4), [[64, 15], [66, 13]], ...DROPS(65.5, 12)],
      // and becomes a great maple tree
      [[[0, 6], [100, 6]], ...place(KNEELING, 36, 6, 2), ...place(MAPLE, 62, 6, 1.5)],
      // his blood, sweet sap; the man is strong again
      [[[0, 6], [100, 6]], ...place(PERSON, 40, 6, 2.2), ...place(MAPLE, 62, 6, 1.5), ...DROPS(63.5, 14), ...place(VESSEL, 64, 6, 1.4)],
    ],
  },
  greatbear: {
    title: 'The Great Bear of the Menominee River',
    credit: 'Menominee (Wisconsin and Michigan), as told by Dave Grignon in PBS Wisconsin’s Tribal Histories',
    scenes: [
      // the mouth of the Menominee River, where it meets the bay
      [[[0, 14], [40, 14], [50, 20], [56, 34], [58, 48]], [[100, 14], [64, 14], [62, 20], [64, 34], [66, 48]], wave(0, 100, 8), wave(0, 100, 3)],
      // the Great Bear comes up out of the river's mouth
      [[[0, 10], [36, 10]], [[100, 10], [70, 10]], ...place(BEAR, 40, 10, 1.4), wave(0, 100, 6)],
      // not wishing to be alone, he calls down an eagle
      [[[0, 10], [100, 10]], ...place(BEAR, 30, 10, 1.3), ...place(EAGLE, 66, 36, 1.2)],
      // together they go up the river
      [...BANKS(0, 100, 7, 2, 2.5), ...place(BEAR, 34, 12, 1), ...place(EAGLE, 54, 34, 0.9)],
      // they meet the moose, the wolf and the crane
      [...place(BEAR, 2, 6, 1), ...place(EAGLE, 16, 36, 0.8), ...place(MOOSE, 30, 6, 1), ...place(WOLF, 58, 6, 0.95), ...place(CRANE, 82, 6, 1.1)],
      // together they become the clans of the Menominee
      [...place(BEAR, 1, 6, 1), ...place(EAGLE, 50, 38, 0.9), ...place(MOOSE, 25, 6, 1), ...place(WOLF, 53, 6, 0.95), ...place(CRANE, 80, 6, 1.1)],
    ],
  },
}
export const TALE_IDS = Object.keys(TALES)

/** Tonight's tale: the same for everyone on a given night. */
export function taleFor(day) {
  let h = 7
  for (const ch of `${day}/tale`) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return TALE_IDS[h % TALE_IDS.length]
}

/** n points spread evenly along a picture's strokes: [[x, y], …]. */
export function sample(strokes, n) {
  const segs = []
  let total = 0
  for (const st of strokes) {
    for (let i = 0; i < st.length - 1; i += 1) {
      const len = Math.hypot(st[i + 1][0] - st[i][0], st[i + 1][1] - st[i][1])
      if (len > 0) {
        segs.push({ a: st[i], b: st[i + 1], len, at: total })
        total += len
      }
    }
  }
  const out = []
  let k = 0
  for (let i = 0; i < n; i += 1) {
    const d = ((i + 0.5) * total) / n
    while (k < segs.length - 1 && segs[k].at + segs[k].len < d) k += 1
    const s = segs[k]
    const t = Math.min(1, Math.max(0, (d - s.at) / s.len))
    out.push([s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t])
  }
  return out
}

/** Which of the next picture's points each firefly flies to: nearest first, one each. */
export function match(from, to) {
  const taken = new Array(to.length).fill(false)
  const order = from.map((_, i) => i).sort((a, b) => from[a][1] - from[b][1] || from[a][0] - from[b][0])
  const out = new Array(from.length)
  for (const i of order) {
    let best = -1
    let bd = Infinity
    for (let j = 0; j < to.length; j += 1) {
      if (taken[j]) continue
      const d = (to[j][0] - from[i][0]) ** 2 + (to[j][1] - from[i][1]) ** 2
      if (d < bd) {
        bd = d
        best = j
      }
    }
    taken[best] = true
    out[i] = to[best]
  }
  return out
}
