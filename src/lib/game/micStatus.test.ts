import { describe, expect, it } from 'vitest'
import { resolveMicUiStatus } from './micStatus'

describe('mic UI status machine', () => {
  it('is exclusive — octave slip wins over locked', () => {
    expect(
      resolveMicUiStatus({
        locked: true,
        octaveSlip: true,
        holdProgress: 1,
        centsOff: 0,
      }),
    ).toBe('octaveSlip')
  })

  it('shows locked when locked without slip', () => {
    expect(
      resolveMicUiStatus({
        locked: true,
        octaveSlip: false,
        holdProgress: 1,
        centsOff: 5,
      }),
    ).toBe('locked')
  })

  it('shows holding while in-tune progress builds', () => {
    expect(
      resolveMicUiStatus({
        locked: false,
        octaveSlip: false,
        holdProgress: 0.4,
        centsOff: 10,
      }),
    ).toBe('holding')
  })

  it('shows listening by default', () => {
    expect(
      resolveMicUiStatus({
        locked: false,
        octaveSlip: false,
        holdProgress: 0,
        centsOff: null,
      }),
    ).toBe('listening')
  })
})
