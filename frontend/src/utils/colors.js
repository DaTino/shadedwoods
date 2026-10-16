const PALETTE = [
  '#c0f0ff', // pale cyan
  '#ffc0f0', // pale magenta
  '#c0ffda', // mint
  '#ffe5c0', // warm
  '#d0c0ff', // lavender
  '#e8ffc0', // lime
  '#ffc8c0', // coral
  '#c0d8ff', // periwinkle
  '#fff3b0', // candle
  '#c8fff4', // seafoam
]

export function shadeColor(id) {
  if (!id) return PALETTE[0]
  return PALETTE[hashString(id) % PALETTE.length]
}

export function hashString(s) {
  let hash = 0
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0
  }
  return hash
}
