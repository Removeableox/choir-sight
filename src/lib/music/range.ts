import { getPart } from './parts'
import type { PartId } from './types'

/** Inclusive MIDI bounds after intersecting part range with an optional user range. */
export function effectiveMidiRange(
  partId: PartId,
  userMin: number | null | undefined,
  userMax: number | null | undefined,
): { minMidi: number; maxMidi: number } {
  const part = getPart(partId)
  let min = part.minMidi
  let max = part.maxMidi
  if (typeof userMin === 'number' && Number.isFinite(userMin)) {
    min = Math.max(min, Math.round(userMin))
  }
  if (typeof userMax === 'number' && Number.isFinite(userMax)) {
    max = Math.min(max, Math.round(userMax))
  }
  if (min > max) {
    // Degenerate overlap — fall back to full part range so generation never stalls.
    return { minMidi: part.minMidi, maxMidi: part.maxMidi }
  }
  return { minMidi: min, maxMidi: max }
}

export function midiInEffectiveRange(
  midi: number,
  partId: PartId,
  userMin: number | null | undefined,
  userMax: number | null | undefined,
): boolean {
  const { minMidi, maxMidi } = effectiveMidiRange(partId, userMin, userMax)
  return midi >= minMidi && midi <= maxMidi
}
