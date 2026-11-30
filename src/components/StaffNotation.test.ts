import { describe, expect, it } from 'vitest'
import { staffCssWidth, targetLineSpacing, VF_LINE_SPACING } from './StaffNotation'

describe('staff sizing helpers', () => {
  it('sizes single-note staff to ~60% with a 420px desktop floor', () => {
    expect(staffCssWidth(1070, 'single')).toBeGreaterThanOrEqual(420)
    expect(staffCssWidth(1070, 'single')).toBe(Math.round(1070 * 0.6))
    expect(staffCssWidth(375, 'single')).toBeGreaterThanOrEqual(200)
    expect(staffCssWidth(375, 'single')).toBeLessThan(375)
  })

  it('fills phrase mode nearly full width', () => {
    expect(staffCssWidth(1070, 'phrase')).toBe(1062)
    expect(staffCssWidth(360, 'phrase')).toBe(352)
  })

  it('targets 14–18px desktop / ≥9px mobile line spacing', () => {
    expect(targetLineSpacing(1280)).toBeGreaterThanOrEqual(14)
    expect(targetLineSpacing(1280)).toBeLessThanOrEqual(18)
    expect(targetLineSpacing(375)).toBeGreaterThanOrEqual(9)
    expect(VF_LINE_SPACING).toBe(10)
  })
})
