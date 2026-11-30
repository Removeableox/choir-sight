import type { KeyDefinition, KeyId } from './types'

function majorScale(tonic: number): number[] {
  return [0, 2, 4, 5, 7, 9, 11].map((s) => (tonic + s) % 12)
}

function naturalMinorScale(tonic: number): number[] {
  return [0, 2, 3, 5, 7, 8, 10].map((s) => (tonic + s) % 12)
}

export const KEYS: Record<Exclude<KeyId, 'random'>, KeyDefinition> = {
  C: {
    id: 'C',
    label: 'C Major',
    tonicPc: 0,
    mode: 'major',
    accidentals: [],
    scalePcs: majorScale(0),
  },
  G: {
    id: 'G',
    label: 'G Major',
    tonicPc: 7,
    mode: 'major',
    accidentals: [{ note: 'f', type: '#' }],
    scalePcs: majorScale(7),
  },
  D: {
    id: 'D',
    label: 'D Major',
    tonicPc: 2,
    mode: 'major',
    accidentals: [
      { note: 'f', type: '#' },
      { note: 'c', type: '#' },
    ],
    scalePcs: majorScale(2),
  },
  A: {
    id: 'A',
    label: 'A Major',
    tonicPc: 9,
    mode: 'major',
    accidentals: [
      { note: 'f', type: '#' },
      { note: 'c', type: '#' },
      { note: 'g', type: '#' },
    ],
    scalePcs: majorScale(9),
  },
  F: {
    id: 'F',
    label: 'F Major',
    tonicPc: 5,
    mode: 'major',
    accidentals: [{ note: 'b', type: 'b' }],
    scalePcs: majorScale(5),
  },
  Bb: {
    id: 'Bb',
    label: 'B♭ Major',
    tonicPc: 10,
    mode: 'major',
    accidentals: [
      { note: 'b', type: 'b' },
      { note: 'e', type: 'b' },
    ],
    scalePcs: majorScale(10),
  },
  Eb: {
    id: 'Eb',
    label: 'E♭ Major',
    tonicPc: 3,
    mode: 'major',
    accidentals: [
      { note: 'b', type: 'b' },
      { note: 'e', type: 'b' },
      { note: 'a', type: 'b' },
    ],
    scalePcs: majorScale(3),
  },
  Am: {
    id: 'Am',
    label: 'A Minor',
    tonicPc: 9,
    mode: 'minor',
    accidentals: [],
    scalePcs: naturalMinorScale(9),
  },
  Em: {
    id: 'Em',
    label: 'E Minor',
    tonicPc: 4,
    mode: 'minor',
    accidentals: [{ note: 'f', type: '#' }],
    scalePcs: naturalMinorScale(4),
  },
  Dm: {
    id: 'Dm',
    label: 'D Minor',
    tonicPc: 2,
    mode: 'minor',
    accidentals: [{ note: 'b', type: 'b' }],
    scalePcs: naturalMinorScale(2),
  },
  Gm: {
    id: 'Gm',
    label: 'G Minor',
    tonicPc: 7,
    mode: 'minor',
    accidentals: [
      { note: 'b', type: 'b' },
      { note: 'e', type: 'b' },
    ],
    scalePcs: naturalMinorScale(7),
  },
}

export const SELECTABLE_KEYS: KeyId[] = [
  'C',
  'G',
  'D',
  'A',
  'F',
  'Bb',
  'Eb',
  'Am',
  'Em',
  'Dm',
  'Gm',
  'random',
]

export function resolveKey(keyId: KeyId, rng: () => number = Math.random): KeyDefinition {
  if (keyId !== 'random') {
    return KEYS[keyId]
  }
  const ids = Object.keys(KEYS) as Array<Exclude<KeyId, 'random'>>
  const pick = ids[Math.floor(rng() * ids.length)]!
  return KEYS[pick]
}

export function prefersFlats(key: KeyDefinition): boolean {
  return key.accidentals.some((a) => a.type === 'b')
}

/** Degree 1–7 for a pitch class in key; null if chromatic. */
export function scaleDegree(pc: number, key: KeyDefinition): number | null {
  const idx = key.scalePcs.indexOf(((pc % 12) + 12) % 12)
  return idx === -1 ? null : idx + 1
}

export function isDiatonic(pc: number, key: KeyDefinition): boolean {
  return scaleDegree(pc, key) !== null
}
