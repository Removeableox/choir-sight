import { describe, expect, it } from 'vitest'
import { MidiMedianSmoother, median, RMS_NOISE_FLOOR } from './smoothing'

describe('pitch smoothing', () => {
  it('computes median of odd and even windows', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBe(2.5)
    expect(median([])).toBeNull()
  })

  it('rejects noise spikes via short median window', () => {
    const s = new MidiMedianSmoother(5)
    // Stable around MIDI 41 (F2)
    expect(s.push(41)).toBe(41)
    expect(s.push(41.1)).toBeCloseTo(41.05, 1)
    expect(s.push(41.0)).toBeCloseTo(41.0, 1)
    // Spike an octave high
    const spiked = s.push(53)
    expect(spiked).not.toBeNull()
    expect(Math.abs(spiked! - 41)).toBeLessThan(2)
    // Another stable frame pulls back
    expect(s.push(41.05)).toBeLessThan(42)
  })

  it('resets on null / silence', () => {
    const s = new MidiMedianSmoother(3)
    s.push(60)
    s.push(60.2)
    expect(s.push(null)).toBeNull()
    expect(s.push(72)).toBe(72)
  })

  it('exposes a sensible RMS noise floor', () => {
    expect(RMS_NOISE_FLOOR).toBeGreaterThan(0.005)
    expect(RMS_NOISE_FLOOR).toBeLessThan(0.05)
  })
})
