import { describe, expect, it } from 'vitest'

/** Pure helper mirroring PitchMeter reveal rules. */
export function shouldRevealTargetName(opts: {
  showNoteName: boolean
  locked: boolean
  assisted: boolean
}): boolean {
  return opts.showNoteName || opts.locked || opts.assisted
}

export function formatTargetLabel(name: string, reveal: boolean): string {
  return reveal ? name : '•••'
}

describe('target note name spoiler guard', () => {
  it('hides the name while listening by default', () => {
    expect(
      shouldRevealTargetName({ showNoteName: false, locked: false, assisted: false }),
    ).toBe(false)
    expect(formatTargetLabel('C3', false)).toBe('•••')
  })

  it('reveals after lock-in, hint assistance, or beginner toggle', () => {
    expect(
      shouldRevealTargetName({ showNoteName: false, locked: true, assisted: false }),
    ).toBe(true)
    expect(
      shouldRevealTargetName({ showNoteName: false, locked: false, assisted: true }),
    ).toBe(true)
    expect(
      shouldRevealTargetName({ showNoteName: true, locked: false, assisted: false }),
    ).toBe(true)
    expect(formatTargetLabel('G2', true)).toBe('G2')
  })
})
