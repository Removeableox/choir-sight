import { describe, expect, it } from 'vitest'
import { generatePhrase, generateSingleNote, randomSeeded, validatePhrase } from './generator'
import { KEYS } from './keys'
import { VOICE_PARTS } from './parts'
import type { PartId } from './types'

describe('note & phrase generation', () => {
  it('generates diatonic notes inside each part range', () => {
    const rng = randomSeeded(42)
    for (const partId of Object.keys(VOICE_PARTS) as PartId[]) {
      const part = VOICE_PARTS[partId]
      for (let i = 0; i < 40; i++) {
        const note = generateSingleNote(partId, KEYS.C, { rng })
        expect(note.midi).toBeGreaterThanOrEqual(part.minMidi)
        expect(note.midi).toBeLessThanOrEqual(part.maxMidi)
        expect(KEYS.C.scalePcs).toContain(note.pitchClass)
      }
    }
  })

  it('never repeats the exact same note back-to-back when avoidMidi is set', () => {
    const rng = randomSeeded(7)
    let prev = generateSingleNote('bass', KEYS.G, { rng })
    for (let i = 0; i < 30; i++) {
      const next = generateSingleNote('bass', KEYS.G, { rng, avoidMidi: prev.midi })
      expect(next.midi).not.toBe(prev.midi)
      prev = next
    }
  })

  it('keeps a singleton forcePool even when avoidMidi matches it', () => {
    const note = generateSingleNote('bass', KEYS.C, {
      forcePool: [43],
      avoidMidi: 43,
      chromatic: true,
    })
    expect(note.midi).toBe(43)
  })

  it('supports chromatic generation', () => {
    const rng = randomSeeded(3)
    const notes = Array.from({ length: 50 }, () =>
      generateSingleNote('alto', KEYS.C, { chromatic: true, rng }),
    )
    const hasChromatic = notes.some((n) => !KEYS.C.scalePcs.includes(n.pitchClass))
    // With 50 draws in alto range, chromatic should appear
    expect(hasChromatic).toBe(true)
  })

  it('generates musical phrases within interval/range constraints', () => {
    const rng = randomSeeded(99)
    for (const partId of ['bass', 'tenor', 'alto', 'soprano'] as PartId[]) {
      for (const key of [KEYS.C, KEYS.F, KEYS.Am, KEYS.Eb]) {
        for (const length of [4, 6] as const) {
          const phrase = generatePhrase(partId, key, { length, rng })
          expect(phrase).toHaveLength(length)
          const v = validatePhrase(phrase, partId, key)
          expect(v.ok, `${partId} ${key.id} ${length}: ${v.reasons.join(', ')}`).toBe(true)
        }
      }
    }
  })

  it('bass phrases prefer stable endings', () => {
    const rng = randomSeeded(123)
    for (let i = 0; i < 20; i++) {
      const phrase = generatePhrase('bass', KEYS.D, { length: 4, rng })
      const last = phrase[phrase.length - 1]!
      expect([1, 3, 5]).toContain(last.degree)
    }
  })
})
