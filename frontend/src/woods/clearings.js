/**
 * Each clearing is staged after its painting, so finding one feels like an event: you see its
 * light through the trees, pass between its markers, and step into a place with its own ground,
 * its own light and air, and something moving in it. On the paths it's just leaf litter and dark.
 *
 * zone: how the air changes as you walk in (Doom-style sector lighting), blended by distance:
 *   tint (multiplies ambient light), fog (colour), fogMix (0–1), far (how far you can see)
 * focal: what everyone gathers round (and what lights the glade)
 * hollow: the glade sits this many units below its surroundings
 * gateway: the pair of markers standing either side of every path into the clearing
 * aurora: the northern lights show over it, some nights
 *
 * A particle set may sit somewhere other than the middle: near (0–1) puts it that far out toward
 * the side away from the paths (where the falls or the cave mouth are).
 *
 * clearing_1 to clearing_9 are the first nine; clearing_10 on joined them in the pool
 * (map/rooms.js), from shaded_woods_clearing_ideas.md.
 */
export const CLEARING_THEMES = {
  clearing_1: {
    subtitle: 'a still pool in a hollow of moss',
    ground: 'moss',
    hollow: 1.6,
    focal: 'pool',
    light: { color: [0.55, 0.85, 0.6], radius: 13 },
    zone: { tint: [0.92, 1.08, 1.0], fog: '#0a1a1d', fogMix: 0.55, far: 60 },
    particles: [{ kind: 'fireflies', count: 110, color: '#f4ff9c', spread: 1.0, height: [0.2, 2.6] }],
    gateway: 'boulder',
    mist: 4,
  },
  clearing_2: {
    subtitle: 'ferns crowd the hollow between the roots',
    ground: 'fern',
    hollow: 2.3,
    focal: 'fernglow',
    light: { color: [0.4, 0.95, 0.75], radius: 12 },
    zone: { tint: [0.85, 1.05, 0.98], fog: '#0b1a1a', fogMix: 0.7, far: 50 },
    particles: [{ kind: 'motes', count: 50, color: '#bfffe0', spread: 0.8, height: [0.3, 3] }],
    gateway: 'roots',
    mist: 6,
  },
  clearing_3: {
    subtitle: 'figures wait at the end of the grove',
    ground: 'violet',
    focal: 'wisps',
    light: { color: [0.9, 0.5, 1.4], radius: 16 },
    zone: { tint: [1.02, 0.86, 1.2], fog: '#1a1030', fogMix: 0.8, far: 58 },
    particles: [{ kind: 'motes', count: 80, color: '#d8b0ff', spread: 1.0, height: [0.4, 4] }],
    gateway: 'hooded',
    mist: 5,
  },
  clearing_4: {
    subtitle: 'the stones keep a small white fire',
    ground: 'earth',
    focal: 'whitefire',
    light: { color: [1.9, 1.55, 0.95], radius: 15 },
    zone: { tint: [0.95, 0.95, 1.02], fog: '#0d1020', fogMix: 0.4, far: 66 },
    particles: [{ kind: 'sparks', count: 40, color: '#fff0c0', spread: 0.12, height: [0.4, 6] }],
    gateway: 'stone',
    mist: 3,
  },
  clearing_5: {
    subtitle: 'the dark is thickest here',
    ground: 'dark',
    focal: 'bluefire',
    light: { color: [0.35, 0.6, 1.4], radius: 10 },
    zone: { tint: [0.6, 0.66, 0.85], fog: '#030408', fogMix: 0.95, far: 34 },
    particles: [{ kind: 'wisps', count: 14, color: '#9fd4ff', spread: 1.1, height: [0.6, 2.4] }],
    gateway: 'deadtree',
    mist: 6,
  },
  clearing_6: {
    subtitle: 'a lantern hangs among the thorns',
    ground: 'thorn',
    focal: 'lanternHang',
    light: { color: [1.75, 1.05, 0.45], radius: 13 },
    zone: { tint: [0.95, 0.88, 0.9], fog: '#120c14', fogMix: 0.5, far: 56 },
    particles: [{ kind: 'leaves', count: 60, color: '#93492c', spread: 1.0, height: [0, 7] }],
    gateway: 'bramble',
    mist: 2,
  },
  clearing_7: {
    subtitle: 'an old tree holds the way open',
    ground: 'goldleaf',
    focal: 'lanternGround',
    light: { color: [1.7, 1.1, 0.5], radius: 14 },
    zone: { tint: [1.0, 0.96, 0.92], fog: '#0f0f18', fogMix: 0.45, far: 62 },
    particles: [{ kind: 'leaves', count: 90, color: '#a68a30', spread: 1.0, height: [0, 11] }],
    gateway: 'lantern',
    mist: 3,
  },
  clearing_8: {
    subtitle: 'the trees stand in rows into the mist',
    ground: 'pale',
    focal: 'lanternPost',
    light: { color: [1.6, 0.95, 0.5], radius: 14 },
    zone: { tint: [0.95, 1.0, 1.1], fog: '#2a3046', fogMix: 0.85, far: 44 },
    particles: [{ kind: 'motes', count: 40, color: '#e6ecff', spread: 1.0, height: [0.3, 3.5] }],
    gateway: 'pole',
    avenue: true,
    mist: 9,
  },
  clearing_9: {
    subtitle: 'the water carries the lantern light',
    ground: 'shore',
    focal: 'lanternPost',
    light: { color: [1.6, 1.0, 0.5], radius: 15 },
    zone: { tint: [0.92, 0.98, 1.08], fog: '#0b1424', fogMix: 0.6, far: 60 },
    particles: [{ kind: 'fireflies', count: 40, color: '#ffe9a0', spread: 0.9, height: [0.3, 2] }],
    gateway: 'reeds',
    mist: 5,
  },
  clearing_10: {
    // Tamarack Fen
    subtitle: 'the needles turn gold, then let go',
    ground: 'fen',
    hollow: 1.2,
    focal: 'lanternPost',
    light: { color: [1.7, 1.15, 0.55], radius: 13 },
    zone: { tint: [1.02, 1.0, 0.86], fog: '#141a12', fogMix: 0.6, far: 54 },
    particles: [{ kind: 'needles', count: 120, color: '#b49734', spread: 1.0, height: [0, 9] }],
    gateway: 'tamarack',
    mist: 5,
  },
  clearing_11: {
    // The Drowned Wood
    subtitle: 'the trees stand in the water that drowned them',
    ground: 'mud',
    hollow: 0.8,
    focal: 'campfire',
    light: { color: [1.8, 1.0, 0.5], radius: 13 },
    zone: { tint: [0.88, 0.94, 1.04], fog: '#0c1320', fogMix: 0.7, far: 50 },
    particles: [{ kind: 'motes', count: 24, color: '#a8c0e0', spread: 0.35, height: [0.05, 0.6], near: 0.5 }],
    gateway: 'stump',
    mist: 6,
  },
  clearing_12: {
    // The Carried Stone
    subtitle: 'the ice carried it here, and never came back for it',
    ground: 'bracken',
    focal: 'campfire',
    light: { color: [1.7, 1.0, 0.5], radius: 14 },
    zone: { tint: [0.96, 0.96, 1.04], fog: '#10131e', fogMix: 0.35, far: 68 },
    particles: [{ kind: 'fireflies', count: 26, color: '#d8e8c8', spread: 0.3, height: [0.4, 4], near: 0.38 }],
    gateway: 'boulder',
    mist: 2,
  },
  clearing_13: {
    // Ghost Forest
    subtitle: 'the dunes buried these trees, and gave them back',
    ground: 'dune',
    focal: 'campfire',
    light: { color: [1.6, 1.3, 0.85], radius: 15 },
    zone: { tint: [1.04, 1.0, 0.96], fog: '#1a1a24', fogMix: 0.45, far: 64 },
    particles: [{ kind: 'sand', count: 70, color: '#8a7c6a', spread: 1.0, height: [0, 0.7] }],
    gateway: 'snag',
    mist: 1,
  },
  clearing_14: {
    // Cedar Tangle
    subtitle: "the cedars grow crooked, and the smoke can't find its way out",
    ground: 'cedar',
    focal: 'campfire',
    light: { color: [1.5, 0.9, 0.45], radius: 11 },
    zone: { tint: [0.86, 0.98, 0.9], fog: '#0c1612', fogMix: 0.8, far: 40 },
    particles: [{ kind: 'smoke', count: 50, color: '#5a6066', spread: 0.25, height: [0.8, 4.5] }],
    gateway: 'cedar',
    mist: 8,
  },
  clearing_15: {
    // Hemlock Falls
    subtitle: 'water falls where the hemlocks keep it dark',
    ground: 'wetrock',
    hollow: 2.6,
    focal: 'campfire',
    light: { color: [1.7, 1.05, 0.55], radius: 13 },
    zone: { tint: [0.86, 1.0, 1.02], fog: '#0a1618', fogMix: 0.7, far: 48 },
    particles: [{ kind: 'spray', count: 60, color: '#c8dcf0', spread: 0.18, height: [0, 3.5], near: 0.82 }],
    gateway: 'boulder',
    mist: 7,
  },
  clearing_16: {
    // Northlight Heath
    subtitle: 'the north shows its lights here, some nights',
    ground: 'blueberry',
    focal: 'campfire',
    light: { color: [1.6, 1.0, 0.5], radius: 14 },
    zone: { tint: [0.96, 1.02, 1.04], fog: '#0e1422', fogMix: 0.25, far: 76 },
    particles: [{ kind: 'leaves', count: 24, color: '#752624', spread: 1.0, height: [0, 2.5] }],
    gateway: 'jackpine',
    mist: 1,
    aurora: true,
  },
  clearing_17: {
    // Seedsilk Meadow
    subtitle: 'the milkweed is letting go of its seeds',
    ground: 'meadow',
    focal: 'lanternPost',
    light: { color: [1.7, 1.2, 0.65], radius: 14 },
    zone: { tint: [1.04, 1.02, 0.96], fog: '#161624', fogMix: 0.35, far: 66 },
    particles: [{ kind: 'silk', count: 150, color: '#f2eee2', spread: 1.0, height: [0.3, 4.5] }],
    gateway: 'goldenrod',
    mist: 2,
  },
  clearing_18: {
    // Whispering Beeches
    subtitle: 'the beeches keep their dead leaves, and whisper',
    ground: 'beech',
    focal: 'lanternHang',
    light: { color: [1.6, 1.15, 0.6], radius: 13 },
    zone: { tint: [1.0, 0.98, 1.02], fog: '#14141e', fogMix: 0.5, far: 58 },
    particles: [{ kind: 'leaves', count: 50, color: '#b8ab82', spread: 1.0, height: [0, 8] }],
    gateway: 'beech',
    mist: 3,
  },
  clearing_19: {
    // Coldbreath Sink
    subtitle: 'the ground fell in here, and a cold wind comes up',
    ground: 'limestone',
    hollow: 4.4,
    focal: 'campfire',
    light: { color: [1.7, 0.95, 0.45], radius: 12 },
    zone: { tint: [0.86, 0.94, 1.06], fog: '#0c1220', fogMix: 0.65, far: 48 },
    particles: [{ kind: 'motes', count: 40, color: '#b8c8e8', spread: 0.3, height: [0, 1.6], near: 0.8 }],
    gateway: 'ledge',
    mist: 5,
  },
  clearing_20: {
    // The Old Burn
    subtitle: 'it burned here once, and something is still smouldering',
    ground: 'ash',
    focal: 'stumpfire',
    light: { color: [1.9, 0.55, 0.28], radius: 12 },
    zone: { tint: [1.04, 0.92, 0.92], fog: '#1a1012', fogMix: 0.5, far: 56 },
    particles: [
      { kind: 'embers', count: 24, color: '#ff7c3c', spread: 0.12, height: [0.5, 4] },
      { kind: 'ash', count: 40, color: '#6a6266', spread: 0.3, height: [0.6, 5] },
    ],
    gateway: 'burnt',
    mist: 2,
  },
  clearing_21: {
    // Foxfire Clearing
    subtitle: 'the fallen logs glow green in the dark',
    ground: 'rotwood',
    focal: 'foxfire',
    light: { color: [0.45, 1.4, 0.65], radius: 12 },
    zone: { tint: [0.86, 1.0, 0.92], fog: '#08120c', fogMix: 0.75, far: 46 },
    particles: [{ kind: 'motes', count: 50, color: '#86f2a8', spread: 0.9, height: [0.1, 2.5] }],
    gateway: 'logs',
    mist: 4,
  },
  clearing_22: {
    // Howling Ridge
    subtitle: 'something answers from the next ridge over',
    ground: 'rock',
    hollow: -2.2, // raised: a ridge above the woods
    focal: 'campfire',
    light: { color: [1.7, 1.0, 0.5], radius: 14 },
    zone: { tint: [0.94, 0.98, 1.04], fog: '#10141e', fogMix: 0.3, far: 74 },
    particles: [{ kind: 'leaves', count: 30, color: '#6e3424', spread: 1.0, height: [0, 3] }],
    gateway: 'cairn',
    mist: 1,
  },
}

export const themeOf = (clearingId) => CLEARING_THEMES[clearingId] || CLEARING_THEMES.clearing_4
