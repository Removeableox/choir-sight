import { describe, expect, it } from 'vitest'
import { effectiveMidiRange } from './range'
import { generateSingleNote } from './generator'
import { KEYS } from './keys'

describe('effectiveMidiRange', () => {
  it('intersects user range with part range', () => {
    const r = effectiveMidiRange('alto', 60, 70)
    expect(r.minMidi).toBe(60)
    expect(r.maxMidi).toBe(70)
  })

  it('falls back when overlap is empty', () => {
    const r = effectiveMidiRange('bass', 80, 90)
    expect(r.minMidi).toBe(41)
    expect(r.maxMidi).toBe(62)
  })
})

describe('generator with range clamp', () => {
  it('keeps notes inside clamp for each part', () => {
    for (const partId of ['soprano', 'alto', 'tenor', 'bass'] as const) {
      for (let i = 0; i < 20; i++) {
        const note = generateSingleNote(partId, KEYS.C, {
          minMidi: 55,
          maxMidi: 67,
          rng: () => Math.random(),
        })
        expect(note.midi).toBeGreaterThanOrEqual(55)
        expect(note.midi).toBeLessThanOrEqual(67)
      }
    }
  })
})
