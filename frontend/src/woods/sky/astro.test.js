import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as A from 'astronomy-engine'
import { lightingFor, MIDWEST, momentsOf, PLACES, raDecToVector, skyAt, toWorld } from './astro.js'

const altitude = (dir) => (Math.asin(dir[1]) * 180) / Math.PI

describe('the sky over the Midwest', () => {
  it('holds Polaris at the latitude, all night and all year', () => {
    const polaris = raDecToVector(37.95, 89.264)
    for (const place of PLACES) {
      for (const iso of ['2026-01-10T04:00:00Z', '2026-06-21T06:00:00Z', '2026-12-03T23:30:00Z']) {
        const alt = altitude(toWorld(skyAt(new Date(iso), place).eqjToWorld, polaris))
        assert.ok(Math.abs(alt - place.lat) < 1.2, `${place.name} ${iso}: Polaris at ${alt.toFixed(2)}°`)
      }
    }
  })

  it('puts Polaris due north', () => {
    const dir = toWorld(skyAt(new Date('2026-12-03T23:30:00Z')).eqjToWorld, raDecToVector(37.95, 89.264))
    assert.ok(dir[2] < -0.7 && Math.abs(dir[0]) < 0.03, `north is -z; got ${dir.map((v) => v.toFixed(3))}`)
  })

  it('stands the midsummer noon Sun high in the south', () => {
    const sky = skyAt(new Date('2026-06-21T18:15:00Z')) // ~solar noon in Iowa
    assert.ok(sky.sun.alt > 70 && sky.sun.alt < 73, `sun at ${sky.sun.alt.toFixed(1)}°`)
    assert.ok(sky.sun.dir[2] > 0, 'noon sun should be to the south (+z)')
  })

  it('keeps the Sun down at midwinter midnight', () => {
    assert.ok(skyAt(new Date('2026-12-21T06:00:00Z')).sun.alt < -60)
  })

  it('shows a full Moon full and a new Moon dark', () => {
    const full = A.SearchMoonPhase(180, new Date('2026-12-01T00:00:00Z'), 40).date
    const nu = A.SearchMoonPhase(0, new Date('2026-12-01T00:00:00Z'), 40).date
    assert.ok(skyAt(full).moon.fraction > 0.98)
    assert.ok(skyAt(nu).moon.fraction < 0.02)
  })

  it('lights the woods by the sky: bright noon, dark moonless midnight', () => {
    const noon = lightingFor(skyAt(new Date('2026-06-21T18:15:00Z')))
    const night = lightingFor(skyAt(A.SearchMoonPhase(0, new Date('2026-12-01T00:00:00Z'), 40).date))
    assert.ok(noon.ambient[0] > 1.3 && noon.starVisibility === 0)
    assert.ok(night.ambient[0] < 0.8)
    assert.ok(noon.far > night.far)
  })

  it('finds dawn before noon before dusk', () => {
    const m = momentsOf(new Date('2026-12-03T18:00:00Z'), MIDWEST)
    assert.ok(m.dawn < m.noon && m.noon < m.dusk && m.dusk < m.midnight)
    assert.ok(skyAt(m.dusk).sun.alt < -3 && skyAt(m.dusk).sun.alt > -12, 'dusk should be twilight')
  })
})
