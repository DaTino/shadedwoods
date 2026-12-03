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
}

export const themeOf = (clearingId) => CLEARING_THEMES[clearingId] || CLEARING_THEMES.clearing_4
