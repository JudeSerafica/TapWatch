import { describe, it, expect } from 'vitest'
import { isInsideEastTapinac, EAST_TAPINAC_RING } from '../geofence'

describe('isInsideEastTapinac', () => {
  it('builds a closed-ish ring from the boundary segments', () => {
    expect(EAST_TAPINAC_RING.length).toBeGreaterThan(10)
  })

  it('accepts points inside the barangay', () => {
    expect(isInsideEastTapinac(14.8335, 120.283)).toBe(true)
    expect(isInsideEastTapinac(14.837, 120.283)).toBe(true)
    expect(isInsideEastTapinac(14.834, 120.286)).toBe(true)
  })

  it('rejects points outside the barangay', () => {
    expect(isInsideEastTapinac(14.8395, 120.283)).toBe(false) // just north
    expect(isInsideEastTapinac(14.834, 120.289)).toBe(false)  // just east
    expect(isInsideEastTapinac(14.5995, 120.9842)).toBe(false) // Manila
  })

  it('rejects missing or invalid coordinates', () => {
    expect(isInsideEastTapinac(null, null)).toBe(false)
    expect(isInsideEastTapinac(undefined, 120.283)).toBe(false)
    expect(isInsideEastTapinac(NaN, NaN)).toBe(false)
  })
})
