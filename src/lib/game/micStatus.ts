export type MicUiStatus = 'listening' | 'holding' | 'octaveSlip' | 'locked'

/**
 * Exclusive mic status — only one of listening / holding / octaveSlip / locked.
 * Octave slip always wins over a stale locked flag; locked wins over holding.
 */
export function resolveMicUiStatus(opts: {
  locked: boolean
  octaveSlip: boolean
  holdProgress: number
  centsOff: number | null
}): MicUiStatus {
  if (opts.octaveSlip) return 'octaveSlip'
  if (opts.locked) return 'locked'
  if (
    opts.holdProgress > 0.02 &&
    opts.centsOff !== null &&
    Math.abs(opts.centsOff) <= 35
  ) {
    return 'holding'
  }
  return 'listening'
}
