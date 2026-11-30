import { describe, expect, it } from 'vitest'
import {
  adaptiveWeights,
  emptyMastery,
  recordAttempt,
  topWeakSpots,
  weakSpotDrillMidis,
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
})
