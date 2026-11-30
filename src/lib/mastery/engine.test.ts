import { describe, expect, it } from 'vitest'
import {
  adaptiveWeights,
  emptyMastery,
  formatWeakSpotLabel,
  recordAttempt,
  staffPositionLabel,
  staffZoneFor,
  topWeakSpots,
  weakSpotDrillMidis,
  weakSpotTraits,
} from './engine'

describe('mastery engine', () => {
  it('lowers mastery after slips and raises after clean locks', () => {
    let state = emptyMastery()
    for (let i = 0; i < 4; i++) {
      state = recordAttempt(state, {
        part: 'bass',
        clef: 'bass',
        keyId: 'C',
        midiTarget: 41,
        midiSung: 53,
        octaveError: true,
        centsError: 1200,
        timeToLockMs: null,
        result: 'slip',
        mode: 'free',
        choirOn: false,
        phrasePosition: null,
      })
    }
    const weak = state.byPitch['bass:41']!.mastery
    for (let i = 0; i < 6; i++) {
      state = recordAttempt(state, {
        part: 'bass',
        clef: 'bass',
        keyId: 'C',
        midiTarget: 48,
        midiSung: 48,
        octaveError: false,
        centsError: 5,
        timeToLockMs: 700,
        result: 'locked',
        mode: 'free',
        choirOn: false,
        phrasePosition: null,
      })
    }
    expect(state.byPitch['bass:48']!.mastery).toBeGreaterThan(weak)
    const spots = topWeakSpots(state, 3)
    expect(spots[0]?.midi).toBe(41)
  })

  it('adaptive weights favor weaker pitches with exploration share', () => {
    let state = emptyMastery()
    state = recordAttempt(state, {
      part: 'alto',
      clef: 'treble',
      keyId: 'C',
      midiTarget: 55,
      midiSung: 67,
      octaveError: true,
      centsError: 1200,
      timeToLockMs: null,
      result: 'slip',
      mode: 'free',
      choirOn: false,
      phrasePosition: null,
    })
    state = recordAttempt(state, {
      part: 'alto',
      clef: 'treble',
      keyId: 'C',
      midiTarget: 55,
      midiSung: 67,
      octaveError: true,
      centsError: 1200,
      timeToLockMs: null,
      result: 'slip',
      mode: 'free',
      choirOn: false,
      phrasePosition: null,
    })
    const midis = [55, 60, 64]
    const weights = adaptiveWeights(midis, 'alto', state, { exploration: 0.18 })
    expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5)
    expect(weights[0]!).toBeGreaterThan(weights[1]!)
  })

  it('builds a weak-spot drill pool', () => {
    let state = emptyMastery()
    for (const midi of [41, 43, 45]) {
      for (let i = 0; i < 3; i++) {
        state = recordAttempt(state, {
          part: 'bass',
          clef: 'bass',
          keyId: 'C',
          midiTarget: midi,
          midiSung: midi + 12,
          octaveError: true,
          centsError: 1200,
          timeToLockMs: null,
          result: 'slip',
          mode: 'free',
          choirOn: false,
          phrasePosition: null,
        })
      }
    }
    const pool = weakSpotDrillMidis(state, 'bass', 5)
    expect(pool.length).toBe(5)
    expect(pool).toEqual(expect.arrayContaining([41, 43, 45]))
  })

  it('labels G2 as bottom line and F2 as just below (not ledger)', () => {
    expect(staffPositionLabel('bass', 43)).toBe('bottom line')
    expect(staffPositionLabel('bass', 41)).toBe('just below the staff')
    expect(staffZoneFor('bass', 43)).toBe('staff')
    expect(staffZoneFor('bass', 41)).toBe('ledger-below')
    expect(staffZoneFor('bass', 40)).toBe('ledger-below')
  })

  it('formats weak-spot copy without part suffix and only real traits', () => {
    const traits = weakSpotTraits({
      attempts: 4,
      hits: 0,
      slipRate: 1,
      avgLockMs: null,
    })
    expect(traits).toEqual(['slips up an octave 100% of the time'])
    expect(formatWeakSpotLabel('G2, bottom line', traits)).toBe(
      'G2, bottom line — slips up an octave 100% of the time',
    )
    expect(formatWeakSpotLabel('D4, 2 ledger lines above', ['slow (avg 3.8s)'])).toBe(
      'D4, 2 ledger lines above — slow (avg 3.8s)',
    )
  })

  it('topWeakSpots labels omit voice-part suffix', () => {
    let state = emptyMastery()
    for (let i = 0; i < 4; i++) {
      state = recordAttempt(state, {
        part: 'bass',
        clef: 'bass',
        keyId: 'C',
        midiTarget: 43,
        midiSung: 55,
        octaveError: true,
        centsError: 1200,
        timeToLockMs: null,
        result: 'slip',
        mode: 'free',
        choirOn: false,
        phrasePosition: null,
      })
    }
    const spot = topWeakSpots(state, 1)[0]!
    expect(spot.headline).toBe('G2, bottom line')
    expect(spot.label).toMatch(/G2, bottom line/)
    expect(spot.label).not.toMatch(/\(Bass\)/i)
    expect(spot.traits).toMatch(/slips up an octave/)
  })
})
