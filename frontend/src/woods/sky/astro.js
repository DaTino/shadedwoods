/**
 * The real sky over a place at a moment: Sun, Moon (with its true phase and which way its lit
 * edge faces), the bright planets, and the rotation that carries catalogue star positions
 * (J2000) into the local sky. Plus how bright and what colour the woods' light and air are.
 * Pure JS on astronomy-engine (no Three.js).
 *
 * World axes: x east, y up, z south.
 */
import * as A from 'astronomy-engine'

export const PLACES = [
  { id: 'des-moines', name: 'Des Moines, Iowa', lat: 41.59, lon: -93.62, elevation: 270 },
  { id: 'chicago', name: 'Chicago, Illinois', lat: 41.88, lon: -87.63, elevation: 180 },
  { id: 'minneapolis', name: 'Minneapolis, Minnesota', lat: 44.98, lon: -93.27, elevation: 260 },
  { id: 'st-louis', name: 'St. Louis, Missouri', lat: 38.63, lon: -90.2, elevation: 140 },
  { id: 'kansas-city', name: 'Kansas City, Missouri', lat: 39.1, lon: -94.58, elevation: 270 },
  { id: 'detroit', name: 'Detroit, Michigan', lat: 42.33, lon: -83.05, elevation: 190 },
]
export const MIDWEST = PLACES[0]

const PLANETS = ['Venus', 'Mars', 'Jupiter', 'Saturn']
const RAD = Math.PI / 180

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => {
  const l = Math.hypot(...a) || 1
  return a.map((v) => v / l)
}
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** Altitude/azimuth (degrees; azimuth from north through east) to a world direction. */
export function altAzToWorld(alt, az) {
  const a = alt * RAD
  const z = az * RAD
  return [Math.cos(a) * Math.sin(z), Math.sin(a), -Math.cos(a) * Math.cos(z)]
}

// astronomy-engine's horizontal frame: x north, y west, z zenith
const horToWorld = (v) => [-v.y, v.z, -v.x]

export function skyAt(date, place = MIDWEST) {
  const observer = new A.Observer(place.lat, place.lon, place.elevation)
  const locate = (body) => {
    const eq = A.Equator(body, date, observer, true, true)
    const hor = A.Horizon(date, observer, eq.ra, eq.dec, 'normal')
    return { alt: hor.altitude, az: hor.azimuth, dir: altAzToWorld(hor.altitude, hor.azimuth) }
  }
  const sun = locate(A.Body.Sun)
  const moon = locate(A.Body.Moon)
  const lit = A.Illumination(A.Body.Moon, date)
  moon.phaseAngle = lit.phase_angle // 0 = full, 180 = new
  moon.fraction = lit.phase_fraction
  moon.waxing = A.MoonPhase(date) < 180
  moon.limb = brightLimbAngle(moon.dir, sun.dir)
  const planets = PLANETS.map((name) => ({ name, ...locate(A.Body[name]), mag: A.Illumination(A.Body[name], date).mag }))
  const rot = A.Rotation_EQJ_HOR(date, observer)
  const eqjToWorld = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ].map(([x, y, z]) => horToWorld(A.RotateVector(rot, new A.Vector(x, y, z, date))))
  return { date, place, sun, moon, planets, eqjToWorld }
}

/**
 * Which way the Moon's lit edge faces as you look at it: radians, 0 = straight up (towards the
 * zenith), positive = towards your right. Points at the Sun along the sky.
 */
export function brightLimbAngle(moonDir, sunDir) {
  let right = cross(moonDir, [0, 1, 0])
  if (Math.hypot(...right) < 1e-6) right = [1, 0, 0]
  right = norm(right)
  const up = cross(right, moonDir)
  const k = dot(sunDir, moonDir)
  const toward = sunDir.map((v, i) => v - moonDir[i] * k)
  return Math.atan2(dot(toward, right), dot(toward, up))
}

export function moonPhaseName(moon) {
  const f = moon.fraction
  if (f < 0.03) return 'new moon'
  if (f > 0.97) return 'full moon'
  const half = Math.abs(f - 0.5) < 0.06
  if (half) return moon.waxing ? 'first quarter' : 'last quarter'
  return `${moon.waxing ? 'waxing' : 'waning'} ${f < 0.5 ? 'crescent' : 'gibbous'}`
}

/**
 * Light and air for the woods: day is bright, civil twilight purple and warm, night blue, and a
 * moon high and full lifts the night. Colours are display-space RGB (0–1, may exceed 1 for light).
 */
export function lightingFor(sky) {
  const s = sky.sun.alt
  const day = smoothstep(-4, 10, s)
  const twilight = Math.max(0, 1 - Math.abs(s + 5) / 11) * (1 - day)
  const moonUp = smoothstep(-1, 12, sky.moon.alt) * sky.moon.fraction
  const nightAmbient = mix([0.54, 0.6, 0.88], [0.76, 0.82, 1.0], moonUp)
  const nightFog = mix([0.032, 0.042, 0.105], [0.05, 0.065, 0.14], moonUp)
  const nightZenith = mix([0.01, 0.015, 0.06], [0.02, 0.035, 0.11], moonUp)
  const nightHorizon = mix([0.045, 0.055, 0.14], [0.08, 0.1, 0.2], moonUp)

  const blend = (night, twi, dayC) => mix(mix(night, twi, twilight), dayC, day)
  const starVisibility = smoothstep(-4, -14, s)
  const glowWarmth = smoothstep(-8, 4, s) // orange near the horizon, paler as the Sun climbs
  return {
    day,
    twilight,
    moonUp,
    ambient: blend(nightAmbient, [0.9, 0.84, 1.0], [1.5, 1.46, 1.38]),
    fog: blend(nightFog, [0.11, 0.085, 0.19], [0.47, 0.55, 0.67]),
    far: 60 + 16 * moonUp + (72 - 60 - 16 * moonUp) * twilight + (150 - 72) * day,
    zenith: blend(nightZenith, [0.05, 0.065, 0.2], [0.2, 0.4, 0.75]),
    horizon: blend(nightHorizon, [0.3, 0.19, 0.36], [0.62, 0.74, 0.88]),
    sunGlow: mix([0.9, 0.38, 0.22], [1.0, 0.9, 0.75], smoothstep(4, 20, s)).map((v) => v * (0.25 + 0.75 * glowWarmth)),
    sunGlowStrength: s > -18 ? Math.min(1, twilight * 1.2 + day * 0.6) : 0,
    starVisibility,
    limitingMag: 6.0 - 2.2 * moonUp - (1 - starVisibility) * 4,
    milkyWay: starVisibility * (1 - moonUp * 0.7),
    keyLight: day > 0.05 ? sky.sun.dir : sky.moon.alt > 0 ? sky.moon.dir : norm([0.35, 0.85, -0.4]),
    keyStrength: Math.max(day, moonUp * 0.6, 0.25),
  }
}

/** Handy moments on the given day at the given place: dawn, noon, dusk, midnight (Date objects). */
export function momentsOf(date, place = MIDWEST) {
  const observer = new A.Observer(place.lat, place.lon, place.elevation)
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  const rise = A.SearchRiseSet(A.Body.Sun, observer, +1, start, 1)?.date
  const set = A.SearchRiseSet(A.Body.Sun, observer, -1, start, 1)?.date
  const minutes = (d, m) => new Date(d.getTime() + m * 60000)
  return {
    dawn: rise ? minutes(rise, -35) : minutes(start, 6 * 60),
    noon: rise && set ? new Date((rise.getTime() + set.getTime()) / 2) : minutes(start, 12 * 60),
    dusk: set ? minutes(set, 35) : minutes(start, 18 * 60),
    midnight: set && rise ? new Date((set.getTime() + rise.getTime() + 24 * 3600000) / 2) : minutes(start, 24 * 60),
  }
}

/** A J2000 RA/Dec (degrees) to a unit vector in the J2000 equatorial frame. */
export function raDecToVector(ra, dec) {
  const a = ra * RAD
  const d = dec * RAD
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
}

/** Apply the eqjToWorld matrix (three column vectors) to a J2000 vector. */
export function toWorld(eqjToWorld, v) {
  const [c0, c1, c2] = eqjToWorld
  return [0, 1, 2].map((i) => c0[i] * v[0] + c1[i] * v[1] + c2[i] * v[2])
}
