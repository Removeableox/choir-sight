import { describe, expect, it } from 'vitest'
import { generatePhrase, generateSingleNote, randomSeeded } from './generator'
import { harmonizeNote, harmonizePhrase, validateHarmony, voicesCross } from './harmony'
import { KEYS, isDiatonic } from './keys'
import { PART_ORDER, VOICE_PARTS } from './parts'
import type { PartId } from './types'

describe('SATB harmonization', () => {
  it('keeps all voices in range without crossing, including user pitch', () => {
    const rng = randomSeeded(55)
    for (const userPart of PART_ORDER) {
      for (const key of [KEYS.C, KEYS.G, KEYS.Bb, KEYS.Em]) {
        for (let i = 0; i < 15; i++) {
          const target = generateSingleNote(userPart, key, { rng })
          const chord = harmonizeNote(target, userPart, key, rng)
          const v = validateHarmony(chord, userPart, target)
          expect(v.ok, `${userPart} ${key.id}: ${v.reasons.join(', ')}`).toBe(true)

          for (const p of PART_ORDER) {
            const part = VOICE_PARTS[p]
            const midi = chord.voices[p].midi
            expect(midi).toBeGreaterThanOrEqual(part.minMidi)
            expect(midi).toBeLessThanOrEqual(part.maxMidi)
            expect(isDiatonic(chord.voices[p].pitchClass, key)).toBe(true)
          }

          expect(
            voicesCross({
              soprano: chord.voices.soprano.midi,
              alto: chord.voices.alto.midi,
              tenor: chord.voices.tenor.midi,
              bass: chord.voices.bass.midi,
            }),
          ).toBe(false)
        }
      }
    }
  })

  it('produces consonant diatonic chords containing the target note', () => {
    const rng = randomSeeded(8)
    const target = generateSingleNote('bass', KEYS.F, { rng })
    const chord = harmonizeNote(target, 'bass', KEYS.F, rng)
    expect(chord.voices.bass.midi).toBe(target.midi)
    const pcs = PART_ORDER.map((p) => chord.voices[p].pitchClass)
    expect(pcs).toContain(target.pitchClass)
    // At most a triad (+ octave doubles)
    expect(new Set(pcs).size).toBeLessThanOrEqual(3)
  })

  it('harmonizes full phrases note-by-note', () => {
    const rng = randomSeeded(21)
    for (const partId of ['bass', 'soprano'] as PartId[]) {
      const phrase = generatePhrase(partId, KEYS.C, { length: 4, rng })
      const chords = harmonizePhrase(
        phrase.map((n) => n.pitch),
        partId,
        KEYS.C,
        rng,
      )
      expect(chords).toHaveLength(4)
      chords.forEach((c, i) => {
        const v = validateHarmony(c, partId, phrase[i]!.pitch)
        expect(v.ok, v.reasons.join(', ')).toBe(true)
      })
    }
  })
})
