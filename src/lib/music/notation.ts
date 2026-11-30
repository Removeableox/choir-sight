import type { ClefId, KeyDefinition, Pitch } from './types'
import { prefersFlats } from './keys'

/** Map internal key id to VexFlow key signature string. */
export function vexKeySignature(key: KeyDefinition): string {
  const map: Record<string, string> = {
    C: 'C',
    G: 'G',
    D: 'D',
    A: 'A',
    F: 'F',
    Bb: 'Bb',
    Eb: 'Eb',
    Am: 'Am',
    Em: 'Em',
    Dm: 'Dm',
    Gm: 'Gm',
  }
  return map[key.id] ?? 'C'
}

export function vexClef(clef: ClefId): { clef: string; annotation?: string; octaveShift: number } {
  if (clef === 'bass') return { clef: 'bass', octaveShift: 0 }
  if (clef === 'treble8vb') return { clef: 'treble', annotation: '8vb', octaveShift: -1 }
  return { clef: 'treble', octaveShift: 0 }
}

/**
 * Convert a sounding pitch to a VexFlow key string like "c/4" or "bb/3".
 * For treble 8vb, notes are written an octave higher than they sound.
 */
export function pitchToVexKey(pitch: Pitch, clef: ClefId, key: KeyDefinition): string {
  const flats = prefersFlats(key)
  const writtenMidi = clef === 'treble8vb' ? pitch.midi + 12 : pitch.midi
  const pc = ((writtenMidi % 12) + 12) % 12
  const octave = Math.floor(writtenMidi / 12) - 1

  const sharpNames = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b']
  const flatNames = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b']
  const names = flats ? flatNames : sharpNames
  return `${names[pc]}/${octave}`
}
