import { describe, expect, it } from 'vitest'
import { midiToFrequency, pitchFromName } from '../music/pitch'
import { VOICE_PARTS } from '../music/parts'
import { detectPitchYin, synthesizeWave } from './yin'

const SAMPLE_RATE = 44100
const DURATION = 0.5

function detectNote(name: string, harmonics?: Array<{ ratio: number; amp: number }>) {
  const pitch = pitchFromName(name)
  const freq = midiToFrequency(pitch.midi)
  const wave = synthesizeWave(freq, SAMPLE_RATE, DURATION, harmonics)
  return detectPitchYin(wave, {
    sampleRate: SAMPLE_RATE,
    minFreq: 65,
    maxFreq: 1200,
    threshold: 0.15,
  })
}

function expectNearMidi(actual: number | null, expected: number, centsTol = 40) {
  expect(actual).not.toBeNull()
  const cents = Math.abs((actual! - expected) * 100)
  expect(cents).toBeLessThan(centsTol)
}

describe('YIN pitch detection', () => {
  it('detects pure sine tones across SATB ranges without octave errors', () => {
    const samples = [
      'F2',
      'A2',
      'C3',
      'E3',
      'G3',
      'C4',
      'E4',
      'G4',
      'C5',
      'E5',
      'G5',
    ]
    for (const name of samples) {
      const pitch = pitchFromName(name)
      const result = detectNote(name, [{ ratio: 1, amp: 1 }])
      expectNearMidi(result.midi, pitch.midi, 35)
    }
  })

  it('tracks bass notes with strong 2nd/3rd harmonics (no octave doubling)', () => {
    const bassNotes = ['F2', 'G2', 'A2', 'Bb2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4']
    const rich = [
      { ratio: 1, amp: 1 },
      { ratio: 2, amp: 0.7 },
      { ratio: 3, amp: 0.4 },
    ]
    for (const name of bassNotes) {
      const pitch = pitchFromName(name)
      // Ensure within bass range
      expect(pitch.midi).toBeGreaterThanOrEqual(VOICE_PARTS.bass.minMidi)
      expect(pitch.midi).toBeLessThanOrEqual(VOICE_PARTS.bass.maxMidi)

      const result = detectNote(name, rich)
      expectNearMidi(result.midi, pitch.midi, 45)
      // Must not lock an octave high
      expect(Math.abs(Math.round(result.midi!) - pitch.midi)).toBeLessThan(2)
    }
  })

  it('tracks soprano range with harmonics', () => {
    const notes = ['C4', 'E4', 'G4', 'A4', 'C5', 'E5', 'G5']
    const rich = [
      { ratio: 1, amp: 1 },
      { ratio: 2, amp: 0.35 },
      { ratio: 3, amp: 0.2 },
    ]
    for (const name of notes) {
      const pitch = pitchFromName(name)
      expect(pitch.midi).toBeGreaterThanOrEqual(VOICE_PARTS.soprano.minMidi)
      expect(pitch.midi).toBeLessThanOrEqual(VOICE_PARTS.soprano.maxMidi)
      const result = detectNote(name, rich)
      expectNearMidi(result.midi, pitch.midi, 40)
    }
  })

  it('returns null for silence', () => {
    const silence = new Float32Array(4096)
    const result = detectPitchYin(silence, { sampleRate: SAMPLE_RATE })
    expect(result.frequency).toBeNull()
    expect(result.midi).toBeNull()
  })
})
