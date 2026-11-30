import { centsFromMidi, formatPitchName, pitchFromMidi } from './pitch'
import type { MatchResult, Pitch } from './types'

export const LOCK_CENTS_TOLERANCE = 35
export const LOCK_HOLD_MS = 500

/**
 * Octave-strict pitch matching with coaching for octave slips.
 * Correct only when pitch class AND octave match within ±tolerance cents.
 */
export function matchPitch(
  detectedMidi: number | null,
  target: Pitch,
  options: { centsTolerance?: number; preferFlats?: boolean } = {},
): MatchResult {
  const centsTolerance = options.centsTolerance ?? LOCK_CENTS_TOLERANCE
  const preferFlats = options.preferFlats ?? false

  if (detectedMidi === null || !Number.isFinite(detectedMidi)) {
    return {
      matched: false,
      centsOff: 0,
      octaveSlip: false,
      coaching: null,
      detectedName: null,
    }
  }

  const detected = pitchFromMidi(Math.round(detectedMidi), preferFlats)
  const centsOff = centsFromMidi(detectedMidi, target.midi)
  const detectedName = formatPitchName(Math.round(detectedMidi), preferFlats)

  const sameClass = detected.pitchClass === target.pitchClass
  const exactMatch = Math.abs(centsOff) <= centsTolerance

  if (exactMatch) {
    return {
      matched: true,
      centsOff,
      octaveSlip: false,
      coaching: null,
      detectedName,
    }
  }

  if (sameClass && Math.abs(detected.midi - target.midi) >= 12 - 1) {
    const direction = detected.midi > target.midi ? 'high' : 'low'
    const verb = direction === 'high' ? 'Drop' : 'Raise'
    const coaching =
      direction === 'high'
        ? `Right note, too high! ${verb} an octave (sing ${target.name}, not ${detectedName})`
        : `Right note, too low! ${verb} an octave (sing ${target.name}, not ${detectedName})`

    return {
      matched: false,
      centsOff,
      octaveSlip: true,
      coaching,
      detectedName,
    }
  }

  // Same pitch class but within an octave (shouldn't happen for discrete MIDI,
  // but handle continuous midi near octave boundaries).
  if (sameClass && Math.abs(Math.round(detectedMidi) - target.midi) >= 11) {
    const direction = detectedMidi > target.midi ? 'high' : 'low'
    return {
      matched: false,
      centsOff,
      octaveSlip: true,
      coaching:
        direction === 'high'
          ? `Right note, too high! Drop an octave (sing ${target.name}, not ${detectedName})`
          : `Right note, too low! Raise an octave (sing ${target.name}, not ${detectedName})`,
      detectedName,
    }
  }

  return {
    matched: false,
    centsOff,
    octaveSlip: false,
    coaching: null,
    detectedName,
  }
}

export function holdProgress(holdMs: number, requiredMs = LOCK_HOLD_MS): number {
  return Math.min(1, Math.max(0, holdMs / requiredMs))
}
