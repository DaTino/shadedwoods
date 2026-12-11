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
    // the pool's clearings (clearing_10 on)
    fen: ['#161a12', '#1e2517', '#28311b', '#33401f'], // peat and sphagnum
    mud: ['#14110e', '#1c1712', '#241e17', '#2d251b'], // the beavers' mud and sticks
    bracken: ['#26161a', '#36201a', '#482b1c', '#5a3620'], // rust-brown bracken
    dune: ['#3a3430', '#4a423a', '#5a5046', '#6b5f52'], // pale sand
    cedar: ['#0e1915', '#13221c', '#192c24'], // dark moss under cedars
    wetrock: ['#182024', '#202a2f', '#2a363b', '#344248'], // wet rock and needles
    blueberry: ['#341215', '#47171a', '#5e1d1f', '#752624'], // lowbush blueberry gone scarlet
    meadow: ['#2b2716', '#3a341e', '#4a4225', '#594f2b'], // dry gold grass
    beech: ['#2a241d', '#383024', '#473d2d', '#574b37'], // beechnut husks, pale leaves
    limestone: ['#282a2e', '#32353a', '#3e4247', '#4b5056'],
    ash: ['#110f11', '#191617', '#221e1f', '#2c2727'],
    rotwood: ['#0e1511', '#131c16', '#19241b'], // moss and rotting wood
    rock: ['#22242a', '#2c2e35', '#373a42', '#43474f'],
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
  tamarack: ['#2c2312', '#463815', '#6a541c', '#917526', '#b49734'], // gold needles
  cedar: ['#07120e', '#0c1b15', '#13271e', '#1c3529'],
  hemlock: ['#061117', '#0b1a21', '#12262e', '#1b343f'],
  beechLeaf: ['#3a3022', '#58492f', '#786743', '#988a5f', '#b8ab82'], // pale, papery, kept all winter
  beechBark: ['#363a44', '#4f5460', '#6c7280', '#8a909e'],
  silver: ['#38383e', '#5a5a62', '#82828a', '#a6a6ae'], // bleached wood
  charred: ['#070609', '#100e12', '#1a161a', '#272126'],
  heron: ['#363c44', '#565e6a', '#848c98', '#b2bac4'],
  juniper: ['#091317', '#0f1f25', '#162b31', '#20393e'],
  fireweed: ['#561c38', '#842c56', '#b04678', '#cf6694'],
  goldenrod: ['#56461a', '#846c20', '#b0902c', '#d0b03c'],
  aster: ['#38285a', '#563d84', '#7656a6'],
  milkweed: ['#383826', '#525238', '#6a6a4c'],
  silk: '#f2eee2',
  marram: ['#3e3a2c', '#5a543e', '#76704f'],
  falls: ['#eaf4ff', '#aacae8', '#6c8eb2', '#3c5272'],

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
  foxfire: ['#d2ffda', '#86f2a8', '#40b470'], // a fungus on rotting wood that glows
  ember: ['#ffb46e', '#ff7c3c', '#c8421e', '#6a1c12'],
}

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const rgb01 = (hex) => rgb(hex).map((v) => v / 255)
