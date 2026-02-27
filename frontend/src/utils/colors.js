const PALETTE = [
  '#c0f0ff', // pale cyan
  '#ffc0f0', // pale magenta
  '#c0ffda', // mint
  '#ffe5c0', // warm
  '#d0c0ff', // lavender
  '#c0ffd0', // soft green
]

export function shadeColor(id) {
  if (!id) return PALETTE[0]
  let hash = 0
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  }
  const idx = hash % PALETTE.length
  return PALETTE[idx]
}

