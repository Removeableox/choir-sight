import type { ClefId } from './types'

/**
 * Diatonic staff step for a MIDI pitch (accidentals share the natural's line/space).
 * C=0 … B=6 within each octave; absolute index = octave*7 + letter.
 */
const LETTER_FROM_PC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] as const

/** Bass bottom line G2 / treble bottom line E4 as diatonic indices. */
const BASS_BOTTOM_LINE = 2 * 7 + 4 // G2
const TREBLE_BOTTOM_LINE = 4 * 7 + 2 // E4

export function diatonicIndex(midi: number): number {
  const rounded = Math.round(midi)
  const pc = ((rounded % 12) + 12) % 12
  const octave = Math.floor(rounded / 12) - 1
  return octave * 7 + LETTER_FROM_PC[pc]!
}

/** Steps above the bottom staff line (0 = bottom line, 8 = top line). */
export function stepsFromBottomLine(clef: ClefId, soundingMidi: number): number {
  const written = clef === 'treble8vb' ? soundingMidi + 12 : soundingMidi
  const bottom = clef === 'bass' ? BASS_BOTTOM_LINE : TREBLE_BOTTOM_LINE
  return diatonicIndex(written) - bottom
}

export type StaffPositionKind =
  | 'bottom-line'
  | 'top-line'
  | 'line'
  | 'space'
  | 'just-below'
  | 'just-above'
  | 'ledger-below'
  | 'ledger-above'

export interface StaffPosition {
  kind: StaffPositionKind
  /** 1-based line/space index when kind is line/space; ledger count when ledger-* */
  index?: number
  /** Steps from bottom line (negative = below staff). */
  stepsFromBottom: number
  label: string
}

function pluralLedger(n: number, side: 'below' | 'above'): string {
  return n === 1 ? `1 ledger line ${side}` : `${n} ledger lines ${side}`
}

/**
 * Precise clef-relative position for weak-spot / coaching copy.
 * Bass lines G2 B2 D3 F3 A3; treble (and treble-8vb written) E4 G4 B4 D5 F5.
 */
export function describeStaffPosition(clef: ClefId, soundingMidi: number): StaffPosition {
  const steps = stepsFromBottomLine(clef, soundingMidi)

  if (steps === -1) {
    return { kind: 'just-below', stepsFromBottom: steps, label: 'just below the staff' }
  }
  if (steps < -1) {
    const ledgers = -steps - 1
    return {
      kind: 'ledger-below',
      index: ledgers,
      stepsFromBottom: steps,
      label: pluralLedger(ledgers, 'below'),
    }
  }
  if (steps === 9) {
    return { kind: 'just-above', stepsFromBottom: steps, label: 'just above the staff' }
  }
  if (steps > 9) {
    const ledgers = steps - 9
    return {
      kind: 'ledger-above',
      index: ledgers,
      stepsFromBottom: steps,
      label: pluralLedger(ledgers, 'above'),
    }
  }
  if (steps === 0) {
    return { kind: 'bottom-line', stepsFromBottom: steps, label: 'bottom line' }
  }
  if (steps === 8) {
    return { kind: 'top-line', stepsFromBottom: steps, label: 'top line' }
  }
  if (steps % 2 === 0) {
    const line = steps / 2 + 1 // 2→2nd, 4→3rd, 6→4th
    return {
      kind: 'line',
      index: line,
      stepsFromBottom: steps,
      label: `on the ${ordinal(line)} line`,
    }
  }
  const space = (steps + 1) / 2 // 1→1st, 3→2nd, 5→3rd, 7→4th
  return {
    kind: 'space',
    index: space,
    stepsFromBottom: steps,
    label: `in the ${ordinal(space)} space`,
  }
}

function ordinal(n: number): string {
  if (n === 1) return '1st'
  if (n === 2) return '2nd'
  if (n === 3) return '3rd'
  return `${n}th`
}

/** Coarse zone for mastery bucketing (real ledger boundaries, not range %). */
export function staffZoneFromPosition(pos: StaffPosition): 'ledger-below' | 'staff' | 'ledger-above' {
  if (pos.kind === 'just-below' || pos.kind === 'ledger-below') return 'ledger-below'
  if (pos.kind === 'just-above' || pos.kind === 'ledger-above') return 'ledger-above'
  return 'staff'
}
