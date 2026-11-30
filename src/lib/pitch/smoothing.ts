/**
 * Short median window over recent MIDI frames to reject noise spikes
 * while still locking within ~500 ms.
 */
export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2
  }
  return sorted[mid]!
}

export class MidiMedianSmoother {
  private readonly window: number[] = []
  private readonly size: number

  constructor(size = 5) {
    this.size = Math.max(1, size)
  }

  push(midi: number | null): number | null {
    if (midi === null || !Number.isFinite(midi)) {
      this.window.length = 0
      return null
    }
    this.window.push(midi)
    if (this.window.length > this.size) this.window.shift()
    return median(this.window)
  }

  reset(): void {
    this.window.length = 0
  }
}

/** Default RMS gate — ignore room noise below this level. */
export const RMS_NOISE_FLOOR = 0.012
