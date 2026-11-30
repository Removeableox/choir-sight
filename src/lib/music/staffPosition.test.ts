import { describe, expect, it } from 'vitest'
import { describeStaffPosition, stepsFromBottomLine } from './staffPosition'

/** Every boundary / line / space note for bass, treble, and treble-8vb (sounding). */
const BASS_CASES: Array<[number, string, string]> = [
  // midi, name hint, expected label
  [40, 'E2', '1 ledger line below'],
  [41, 'F2', 'just below the staff'],
  [43, 'G2', 'bottom line'],
  [45, 'A2', 'in the 1st space'],
  [47, 'B2', 'on the 2nd line'],
  [48, 'C3', 'in the 2nd space'],
  [50, 'D3', 'on the 3rd line'],
  [52, 'E3', 'in the 3rd space'],
  [53, 'F3', 'on the 4th line'],
  [55, 'G3', 'in the 4th space'],
  [57, 'A3', 'top line'],
  [59, 'B3', 'just above the staff'],
  [60, 'C4', '1 ledger line above'],
  [62, 'D4', '2 ledger lines above'],
  [64, 'E4', '3 ledger lines above'],
]

const TREBLE_CASES: Array<[number, string, string]> = [
  [60, 'C4', '1 ledger line below'],
  [62, 'D4', 'just below the staff'],
  [64, 'E4', 'bottom line'],
  [65, 'F4', 'in the 1st space'],
  [67, 'G4', 'on the 2nd line'],
  [69, 'A4', 'in the 2nd space'],
  [71, 'B4', 'on the 3rd line'],
  [72, 'C5', 'in the 3rd space'],
  [74, 'D5', 'on the 4th line'],
  [76, 'E5', 'in the 4th space'],
  [77, 'F5', 'top line'],
  [79, 'G5', 'just above the staff'],
  [81, 'A5', '1 ledger line above'],
  [83, 'B5', '2 ledger lines above'],
]

describe('staffPosition — bass clef boundaries', () => {
  for (const [midi, name, label] of BASS_CASES) {
    it(`${name} (${midi}) → ${label}`, () => {
      expect(describeStaffPosition('bass', midi).label).toBe(label)
    })
  }

  it('G2 is bottom line (steps 0), not ledger', () => {
    expect(stepsFromBottomLine('bass', 43)).toBe(0)
    expect(describeStaffPosition('bass', 43).kind).toBe('bottom-line')
  })

  it('F2 is just below the staff, not a ledger', () => {
    expect(describeStaffPosition('bass', 41).kind).toBe('just-below')
  })

  it('E2 is the first ledger below', () => {
    expect(describeStaffPosition('bass', 40).kind).toBe('ledger-below')
    expect(describeStaffPosition('bass', 40).index).toBe(1)
  })

  it('C4 is the first ledger above', () => {
    expect(describeStaffPosition('bass', 60).kind).toBe('ledger-above')
    expect(describeStaffPosition('bass', 60).index).toBe(1)
  })
})

describe('staffPosition — treble clef boundaries', () => {
  for (const [midi, name, label] of TREBLE_CASES) {
    it(`${name} (${midi}) → ${label}`, () => {
      expect(describeStaffPosition('treble', midi).label).toBe(label)
    })
  }

  it('C4 is the first ledger below treble', () => {
    expect(describeStaffPosition('treble', 60).kind).toBe('ledger-below')
    expect(describeStaffPosition('treble', 60).index).toBe(1)
  })

  it('A5 is the first ledger above treble', () => {
    expect(describeStaffPosition('treble', 81).kind).toBe('ledger-above')
    expect(describeStaffPosition('treble', 81).index).toBe(1)
  })
})

describe('staffPosition — treble-8vb (sounding an octave below written)', () => {
  // Sounding MIDI; written = sounding + 12, so same labels as treble one octave up.
  const EIGHTVB: Array<[number, string, string]> = [
    [48, 'C3', '1 ledger line below'], // written C4
    [50, 'D3', 'just below the staff'],
    [52, 'E3', 'bottom line'], // written E4
    [53, 'F3', 'in the 1st space'],
    [55, 'G3', 'on the 2nd line'],
    [57, 'A3', 'in the 2nd space'],
    [59, 'B3', 'on the 3rd line'],
    [60, 'C4', 'in the 3rd space'],
    [62, 'D4', 'on the 4th line'],
    [64, 'E4', 'in the 4th space'],
    [65, 'F4', 'top line'],
    [67, 'G4', 'just above the staff'],
    [69, 'A4', '1 ledger line above'], // written A5
    [71, 'B4', '2 ledger lines above'],
  ]

  for (const [midi, name, label] of EIGHTVB) {
    it(`sounding ${name} (${midi}) → ${label}`, () => {
      expect(describeStaffPosition('treble8vb', midi).label).toBe(label)
    })
  }

  it('matches treble labels for the written pitch (+12)', () => {
    for (const [sounding] of EIGHTVB) {
      expect(describeStaffPosition('treble8vb', sounding).label).toBe(
        describeStaffPosition('treble', sounding + 12).label,
      )
    }
  })
})
