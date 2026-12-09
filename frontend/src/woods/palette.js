/**
 * Twilight in the fall: evergreens stay blue-green, the broadleaves have turned (rust, amber,
 * gold, crimson) or stand bare, the floor is leaf litter. Colours are authored for dusk light;
 * the sky's ambient light (moonlit blue at night, brighter by day) multiplies them.
 */
export const PALETTE = {
  hills: '#151838',
  treeline: '#0b0e25',
  far: '#0a0d20', // where the light runs out (night; the live sky overrides it)
  moon: ['#f2f0ff', '#d4d1ee', '#a9a6cf', '#7d7aa8'],
  sun: ['#fffbe8', '#ffe8a8', '#ffcf73'],

  // forest floor
  litter: ['#17131a', '#1e171d', '#251c20', '#2d2124', '#352726'], // fallen leaves, dark to light
  fallen: ['#5a2b22', '#6e3a22', '#7c5226', '#6a5a2a', '#4f2226'], // scattered bright leaves
  moss: ['#142026', '#182a2e', '#1d3335', '#233d3b'],
  heath: ['#272421', '#302b25', '#3a332a', '#463d2e'], // dry grass on the hill
  path: ['#2f2c3c', '#383446', '#433d50'],
  trail: ['#29263a', '#322e43'],
  streambed: '#07101c',
  water: '#0f2742',
  lake: '#0c2036', // deeper and colder than the stream
  sand: ['#2a2528', '#332d2f', '#3d3635', '#49403c', '#564b44'],
  wetSand: ['#1b1920', '#211e26', '#28242b'],
  foam: '#7a84a8',
  waterHi: '#7fa9d6',

  // glade floors (see clearings.js)
  glade: {
    moss: ['#1b3a36', '#22463f', '#2b5448', '#356150'], // lush moss
    fern: ['#14302d', '#1a3a35', '#21443c'],
    violet: ['#231d3a', '#2c2448', '#362c55', '#43356a'],
    earth: ['#26201f', '#2f2826', '#3a312d'],
    dark: ['#0b0c10', '#101217', '#15171d'],
    pale: ['#2c3438', '#343e42', '#3e494c'],
    shore: ['#25262c', '#2f3036', '#3b3c42', '#4a4b50'],
    thorn: ['#1d161d', '#251c23', '#2e2229'],
    goldleaf: ['#231b12', '#33281a', '#4a3a1e', '#66501f', '#866a28'], // a carpet of fallen gold
  },

  // trees
  pine: ['#0a1420', '#101d2d', '#182b40', '#243e58'],
  rust: ['#2b1416', '#4a2220', '#6e3424', '#93492c', '#b3633a'],
  amber: ['#2d1d15', '#4e331c', '#76501f', '#a06e28', '#c48d38'],
  gold: ['#2e2616', '#4f421c', '#7a6524', '#a68a30', '#c9ab45'],
  crimson: ['#26101a', '#431724', '#65202d', '#872d34', '#a64038'],
  leaf: ['#0d1826', '#142336', '#1e334b', '#2d4866'], // evergreen undergrowth
  fernGreen: ['#10261f', '#173328', '#204233', '#2c5340'],
  bracken: ['#2a1916', '#43261c', '#5f3822', '#7d4c2a'],
  yew: ['#060b14', '#0b1320', '#131e30', '#1d2c44'],
  rim: '#7b7fbd',
  bark: ['#120e17', '#1d1722', '#2a2230', '#3a3042'],
  birch: ['#b6bbd3', '#8188a6', '#3a3d52', '#23243a'],
  stone: ['#232839', '#323951', '#474f6d', '#6a7397', '#9aa3c6'],
  moss2: ['#1f3d3b', '#2c5550'],
  wood: ['#271c2a', '#382936', '#4d3a47', '#66505d'],
  bramble: ['#1c0f22', '#2c1734', '#43234a', '#5a2f5c'],
  reed: ['#1c2c30', '#2a4044', '#3d5a58'],
  robe: ['#07060c', '#0e0c18', '#171426', '#231e38'],

  // light
  fire: ['#fff3c4', '#ffcf73', '#ff9447', '#d6542e', '#7a2a22'],
  whitefire: ['#ffffff', '#fff6d8', '#ffe4a0', '#f0b860', '#a06a3a'],
  bluefire: ['#e8f6ff', '#9fd4ff', '#5f9cf0', '#3a5cc0', '#22306e'],
  lantern: '#ffd99a',
  glowCap: ['#a8fff2', '#5fd6d0'],
  bloom: ['#bfe6ff', '#7dbcff'],
  violetGlow: ['#f0d8ff', '#c9a0ff', '#9a6ae0'],
  veil: '#9fa6d6',
  mist: '#8f98c4',
  spirit: ['#c8f0ff', '#e2d4ff', '#c8ffe4', '#ffe0c8', '#d0dcff', '#f4ffd0'],
  wisp: '#dfe8ff',
  firefly: '#e6ff9e',
}

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const rgb01 = (hex) => rgb(hex).map((v) => v / 255)
