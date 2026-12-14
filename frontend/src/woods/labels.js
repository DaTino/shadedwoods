/**
 * Names and words over people's heads, kept from covering each other. Each label is {x, y, w, h},
 * standing on its bottom middle (x, y). The lowest on screen (the nearest) stay where they are; any
 * that would overlap one already placed moves up until it's clear. Changes y in place.
 */
export function makeRoom(labels, gap = 2) {
  const placed = []
  for (const l of [...labels].sort((a, b) => b.y - a.y)) {
    for (const p of placed) {
      // (placed is kept lowest first, so one pass upward is enough)
      if (Math.abs(l.x - p.x) < (l.w + p.w) / 2 && l.y > p.y - p.h - gap && l.y - l.h < p.y + gap) l.y = p.y - p.h - gap
    }
    placed.push(l)
    placed.sort((a, b) => b.y - a.y)
  }
  return labels
}
