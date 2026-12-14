/**
 * Which way you're facing. North is the top of the map (the woods' −z), east its right (+x).
 * Pure, so it can be tested in Node.
 */

/** A direction across the ground to a compass bearing: degrees clockwise from north, 0–360. */
export const bearingOf = (dx, dz) => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** A bearing in words: the nearest of the eight points. */
export const pointName = (bearing) => POINTS[Math.round(bearing / 45) % 8]
