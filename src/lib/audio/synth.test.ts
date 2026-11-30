import { describe, expect, it } from 'vitest'
import { partGainWeight, tonicMidiForPart } from './synth'

describe('choir synth helpers', () => {
  it('balances voicing so soprano is quieter than lower parts', () => {
    expect(partGainWeight('soprano')).toBeLessThan(partGainWeight('alto'))
    expect(partGainWeight('alto')).toBeLessThanOrEqual(partGainWeight('tenor'))
    expect(partGainWeight('bass')).toBeGreaterThanOrEqual(partGainWeight('tenor'))
  })

  it('picks a mid-range tonic for each voice part', () => {
    // C major tonic = pitch class 0
    const bassTonic = tonicMidiForPart(0, 41, 62)
    expect(bassTonic).toBeGreaterThanOrEqual(41)
    expect(bassTonic).toBeLessThanOrEqual(62)
    expect(bassTonic % 12).toBe(0)

    const sopTonic = tonicMidiForPart(0, 60, 79)
    expect(sopTonic).toBeGreaterThanOrEqual(60)
    expect(sopTonic % 12).toBe(0)
  })
})
