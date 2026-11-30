import { describe, expect, it } from 'vitest'
import { matchPitch } from './matching'
import { pitchFromName } from './pitch'

describe('octave-strict matching', () => {
  it('matches exact pitch within cents tolerance', () => {
    const target = pitchFromName('G2')
    const result = matchPitch(target.midi + 0.2, target) // +20 cents
    expect(result.matched).toBe(true)
    expect(result.octaveSlip).toBe(false)
    expect(result.coaching).toBeNull()
  })

  it('rejects wrong pitch class', () => {
    const target = pitchFromName('G2')
    const result = matchPitch(pitchFromName('A2').midi, target)
    expect(result.matched).toBe(false)
    expect(result.octaveSlip).toBe(false)
  })

  it('flags octave-high slips with coaching (bass jumping up)', () => {
    const target = pitchFromName('G2')
    const sung = pitchFromName('G3')
    const result = matchPitch(sung.midi, target)
    expect(result.matched).toBe(false)
    expect(result.octaveSlip).toBe(true)
    expect(result.coaching).toMatch(/too high/i)
    expect(result.coaching).toMatch(/G2/)
    expect(result.coaching).toMatch(/G3/)
  })

  it('flags octave-low slips with coaching', () => {
    const target = pitchFromName('C4')
    const sung = pitchFromName('C3')
    const result = matchPitch(sung.midi, target)
    expect(result.matched).toBe(false)
    expect(result.octaveSlip).toBe(true)
    expect(result.coaching).toMatch(/too low/i)
  })

  it('coaches alto dropping into tenor octave', () => {
    const target = pitchFromName('A4')
    const sung = pitchFromName('A3')
    const result = matchPitch(sung.midi, target)
    expect(result.octaveSlip).toBe(true)
    expect(result.coaching).toMatch(/too low/i)
    expect(result.coaching).toMatch(/A4/)
  })

  it('coaches tenor sung up an octave', () => {
    const target = pitchFromName('E3')
    const sung = pitchFromName('E4')
    const result = matchPitch(sung.midi, target)
    expect(result.octaveSlip).toBe(true)
    expect(result.coaching).toMatch(/too high/i)
  })

  it('does not mark octave slip as correct even if pitch class matches', () => {
    const target = pitchFromName('F2')
    const result = matchPitch(pitchFromName('F3').midi, target)
    expect(result.matched).toBe(false)
  })

  it('handles null detection', () => {
    const target = pitchFromName('A3')
    const result = matchPitch(null, target)
    expect(result.matched).toBe(false)
    expect(result.detectedName).toBeNull()
  })
})
