import type { PartId, VoicePart } from './types'

export const VOICE_PARTS: Record<PartId, VoicePart> = {
  bass: {
    id: 'bass',
    label: 'Bass',
    shortLabel: 'B',
    clef: 'bass',
    minMidi: 41, // F2
    maxMidi: 62, // D4
  },
  tenor: {
    id: 'tenor',
    label: 'Tenor',
    shortLabel: 'T',
    clef: 'treble8vb',
    minMidi: 48, // C3
    maxMidi: 67, // G4
  },
  alto: {
    id: 'alto',
    label: 'Alto',
    shortLabel: 'A',
    clef: 'treble',
    minMidi: 55, // G3
    maxMidi: 74, // D5
  },
  soprano: {
    id: 'soprano',
    label: 'Soprano',
    shortLabel: 'S',
    clef: 'treble',
    minMidi: 60, // C4
    maxMidi: 79, // G5
  },
}

export const PART_ORDER: PartId[] = ['soprano', 'alto', 'tenor', 'bass']

export function getPart(id: PartId): VoicePart {
  return VOICE_PARTS[id]
}

export function otherParts(userPart: PartId): PartId[] {
  return PART_ORDER.filter((p) => p !== userPart)
}

/** Prefer flats for flat keys when naming notes in a part's range. */
export function partPrefersFlats(keyTonicPreferFlats: boolean): boolean {
  return keyTonicPreferFlats
}
