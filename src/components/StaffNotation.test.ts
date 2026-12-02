import { describe, expect, it } from 'vitest'
import {
  staffCssWidth,
  staffViewBoxVertical,
  stemDirectionForMidi,
  targetLineSpacing,
  VF_LINE_SPACING,
  VF_LEDGER_ROOM,
  VF_STAFF_SPAN,
} from './StaffNotation'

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

  it('uses a deterministic vertical viewBox so redraws cannot rescale the staff', () => {
    const staveY = Math.ceil(VF_LEDGER_ROOM + VF_LINE_SPACING * 4)
    const a = staffViewBoxVertical(staveY)
    const b = staffViewBoxVertical(staveY)
    expect(a).toEqual(b)
    expect(a.vbH).toBeGreaterThan(VF_STAFF_SPAN + VF_LEDGER_ROOM * 2)
    // Same css width + same vb → identical CSS height every time
    const cssW = 632
    const cssH = Math.round(a.vbH * (cssW / 420))
    expect(Math.round(b.vbH * (cssW / 420))).toBe(cssH)
  })

  it('picks stem up below staff middle and stem down at/above', () => {
    expect(stemDirectionForMidi(43, 'bass')).toBe(1) // G2
    expect(stemDirectionForMidi(50, 'bass')).toBe(-1) // D3 middle
    expect(stemDirectionForMidi(55, 'bass')).toBe(-1) // G3
    expect(stemDirectionForMidi(60, 'treble')).toBe(1) // C4
    expect(stemDirectionForMidi(71, 'treble')).toBe(-1) // B4
  })
})
