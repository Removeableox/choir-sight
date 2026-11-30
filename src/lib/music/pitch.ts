import type { Pitch } from './types'

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

const NAME_TO_PC: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
}

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

export function frequencyToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440)
}

export function pitchFromMidi(midi: number, preferFlats = false): Pitch {
  const rounded = Math.round(midi)
  const pitchClass = ((rounded % 12) + 12) % 12
  const octave = Math.floor(rounded / 12) - 1
  const names = preferFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP
  return {
    midi: rounded,
    pitchClass,
    octave,
    name: `${names[pitchClass]}${octave}`,
  }
}

export function pitchFromName(name: string): Pitch {
  const match = name.match(/^([A-Ga-g])([#b]?)(-?\d+)$/)
  if (!match) {
    throw new Error(`Invalid pitch name: ${name}`)
  }
  const letter = match[1].toUpperCase()
  const accidental = match[2] ?? ''
  const octave = Number(match[3])
  const key = `${letter}${accidental}`
  const pc = NAME_TO_PC[key]
  if (pc === undefined) {
    throw new Error(`Unknown pitch class: ${key}`)
  }
  const midi = (octave + 1) * 12 + pc
  return pitchFromMidi(midi, accidental === 'b')
}

export function formatPitchName(midi: number, preferFlats = false): string {
  return pitchFromMidi(midi, preferFlats).name
}

export function centsBetween(freqA: number, freqB: number): number {
  return 1200 * Math.log2(freqA / freqB)
}

export function centsFromMidi(detectedMidi: number, targetMidi: number): number {
  return (detectedMidi - targetMidi) * 100
}

export function pitchClassName(pc: number, preferFlats = false): string {
  const names = preferFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP
  return names[((pc % 12) + 12) % 12]
}

export function samePitchClass(a: number, b: number): boolean {
  return ((a % 12) + 12) % 12 === ((b % 12) + 12) % 12
}

export function octaveOfMidi(midi: number): number {
  return Math.floor(Math.round(midi) / 12) - 1
}
