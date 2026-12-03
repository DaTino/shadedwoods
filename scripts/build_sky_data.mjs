// Extract compact sky data for the twilight woods from the d3-celestial package's data folder.
//
// Usage (from the repo root):
//   npm pack d3-celestial@0.7.35 && tar -xzf d3-celestial-0.7.35.tgz
//   node scripts/build_sky_data.mjs package/data
//
// Writes frontend/src/woods/sky/{stars.json,milkyway.json}. Positions are J2000.
import fs from 'node:fs'
import path from 'node:path'

const [dataDir] = process.argv.slice(2)
if (!dataDir) {
  console.error('usage: node scripts/build_sky_data.mjs <d3-celestial data dir>')
  process.exit(1)
}
const outDir = path.resolve('frontend/src/woods/sky')
fs.mkdirSync(outDir, { recursive: true })
const read = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'))
const r = (v, d) => Math.round(v * 10 ** d) / 10 ** d

// Stars to magnitude 6: [ra°, dec°, mag, b-v]. GeoJSON longitude is RA wrapped to -180..180.
const stars = read('stars.6.json')
  .features.map((f) => {
    const [lon, lat] = f.geometry.coordinates
    const bv = parseFloat(f.properties.bv)
    return [r((lon + 360) % 360, 3), r(lat, 3), r(f.properties.mag, 2), Number.isFinite(bv) ? r(bv, 2) : 0.6]
  })
  .filter((s) => s[2] <= 6.05)
  .sort((a, b) => a[2] - b[2])
fs.writeFileSync(path.join(outDir, 'stars.json'), JSON.stringify({ fields: ['ra', 'dec', 'mag', 'bv'], epoch: 'J2000', stars }))

// Milky Way: five nested brightness levels (ol1 faint halo … ol5 bright core), thinned to ~0.6°.
const levels = read('milkyway.json').features.map((f) => {
  const rings = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.flat() : f.geometry.coordinates
  return rings.map((ring) => {
    const kept = []
    for (const [lon, lat] of ring) {
      const last = kept[kept.length - 1]
      if (!last || Math.hypot(lon - last[0], lat - last[1]) >= 0.6) kept.push([r(lon, 1), r(lat, 1)])
    }
    return kept
  })
})
fs.writeFileSync(path.join(outDir, 'milkyway.json'), JSON.stringify({ levels }))

console.log(`stars: ${stars.length}, milky way points: ${levels.flat(2).length / 2}`)
