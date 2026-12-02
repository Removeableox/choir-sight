export type PartId = 'bass' | 'tenor' | 'alto' | 'soprano'

export type ClefId = 'bass' | 'treble' | 'treble8vb'

export type ModeId = 'single' | 'phrase' | 'line'

export type KeyId =
  | 'C'
  | 'G'
  | 'D'
  | 'A'
  | 'F'
  | 'Bb'
  | 'Eb'
  | 'Am'
  | 'Em'
  | 'Dm'
  | 'Gm'
  | 'random'

export interface Pitch {
  /** MIDI note number (C4 = 60) */
  midi: number
  /** Pitch class 0–11 (C=0) */
  pitchClass: number
  /** Scientific octave (C4 = middle C) */
  octave: number
  /** Display name without accidental preference, e.g. "G#4" or "Bb3" */
  name: string
}

export interface VoicePart {
  id: PartId
  label: string
  clef: ClefId
  /** Inclusive MIDI range */
  minMidi: number
  maxMidi: number
  shortLabel: string
}

export interface KeyDefinition {
  id: Exclude<KeyId, 'random'>
  label: string
  tonicPc: number
  mode: 'major' | 'minor'
  /** Accidentals in order of appearance for key signature */
  accidentals: Array<{ note: string; type: '#' | 'b' }>
  /** Scale degrees as pitch classes from tonic */
  scalePcs: number[]
}

export interface PhraseNote {
  pitch: Pitch
  /** Scale degree 1–7 within current key */
  degree: number
}

export interface HarmonizedChord {
  /** All four SATB pitches for this chord */
  voices: Record<PartId, Pitch>
  /** Roman numeral / chord label, e.g. "I", "ii", "V" */
  label: string
  /** Chord root pitch class */
  rootPc: number
}

export interface MatchResult {
  matched: boolean
  centsOff: number
  octaveSlip: boolean
  coaching: string | null
  detectedName: string | null
}
