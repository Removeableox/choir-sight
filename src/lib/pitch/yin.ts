/**
 * YIN pitch detection tuned for human voice (≈65 Hz–1200 Hz).
 * Based on Alain de Cheveigné & Hideki Kawahara (2002).
 *
 * Octave-error handling is conservative: trust YIN's first threshold
 * crossing (shortest period), and only drop an octave when the half-
 * period dip looks like a harmonic lock (common on rich bass tones).
 */

export interface YinResult {
  frequency: number | null
  probability: number
  midi: number | null
}

export interface YinOptions {
  sampleRate: number
  /** Absolute threshold on CMND (lower = stricter). Default 0.15 */
  threshold?: number
  /** Lowest frequency to detect (Hz). Default 65 */
  minFreq?: number
  /** Highest frequency to detect (Hz). Default 1200 */
  maxFreq?: number
}

function parabolicInterpolation(array: ArrayLike<number>, x: number): number {
  const x0 = x <= 0 ? x : x - 1
  const x2 = x + 1 < array.length ? x + 1 : x
  if (x0 === x) return x
  const s0 = array[x0]!
  const s1 = array[x]!
  const s2 = array[x2]!
  const denom = 2 * (2 * s1 - s2 - s0)
  if (denom === 0) return x
  return x + (s2 - s0) / denom
}

function localMin(yinBuffer: Float32Array, center: number, tauMin: number, tauMax: number): {
  tau: number
  value: number
} {
  let bestTau = center
  let bestVal = yinBuffer[center] ?? 1
  for (let t = Math.max(tauMin, center - 2); t <= Math.min(tauMax, center + 2); t++) {
    if (yinBuffer[t]! < bestVal) {
      bestVal = yinBuffer[t]!
      bestTau = t
    }
  }
  return { tau: bestTau, value: bestVal }
}

/**
 * Run YIN on a mono float buffer. Returns frequency in Hz or null.
 */
export function detectPitchYin(buffer: ArrayLike<number>, options: YinOptions): YinResult {
  const {
    sampleRate,
    threshold = 0.15,
    minFreq = 65,
    maxFreq = 1200,
  } = options

  const half = Math.floor(buffer.length / 2)
  if (half < 2) {
    return { frequency: null, probability: 0, midi: null }
  }

  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq))
  const tauMax = Math.min(half - 1, Math.floor(sampleRate / minFreq))
  if (tauMax <= tauMin) {
    return { frequency: null, probability: 0, midi: null }
  }

  // Difference function
  const yinBuffer = new Float32Array(tauMax + 1)
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0
    for (let i = 0; i < half; i++) {
      const delta = buffer[i]! - buffer[i + tau]!
      sum += delta * delta
    }
    yinBuffer[tau] = sum
  }

  // Cumulative mean normalized difference
  yinBuffer[0] = 1
  let runningSum = 0
  for (let tau = 1; tau <= tauMax; tau++) {
    runningSum += yinBuffer[tau]!
    yinBuffer[tau] = runningSum === 0 ? 1 : (yinBuffer[tau]! * tau) / runningSum
  }

  // Absolute threshold: first dip below threshold, then local min
  let tauEstimate = -1
  for (let tau = tauMin; tau < tauMax; tau++) {
    if (yinBuffer[tau]! < threshold) {
      while (tau + 1 < tauMax && yinBuffer[tau + 1]! < yinBuffer[tau]!) {
        tau++
      }
      tauEstimate = tau
      break
    }
  }

  // Fallback: deepest dip in range
  if (tauEstimate === -1) {
    let minVal = Infinity
    let minTau = -1
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (yinBuffer[tau]! < minVal) {
        minVal = yinBuffer[tau]!
        minTau = tau
      }
    }
    if (minTau !== -1 && minVal < 0.3) {
      tauEstimate = minTau
    }
  }

  if (tauEstimate === -1) {
    return { frequency: null, probability: 0, midi: null }
  }

  tauEstimate = correctOctaveError(yinBuffer, tauEstimate, tauMin, tauMax, threshold, sampleRate)

  const betterTau = parabolicInterpolation(yinBuffer, tauEstimate)
  if (betterTau <= 0) {
    return { frequency: null, probability: 0, midi: null }
  }

  const frequency = sampleRate / betterTau
  if (frequency < minFreq || frequency > maxFreq) {
    return { frequency: null, probability: 0, midi: null }
  }

  const probability = 1 - yinBuffer[tauEstimate]!
  const midi = 69 + 12 * Math.log2(frequency / 440)

  return { frequency, probability, midi }
}

/**
 * Drop an octave only when the first dip looks like a 2nd-harmonic lock:
 * CMND at 2τ is clearly better than at τ (typical of rich bass waveforms).
 * Do NOT prefer subharmonics merely because 2τ is also a valid period —
 * that would collapse every pure tone toward the lowest octave.
 */
function correctOctaveError(
  yinBuffer: Float32Array,
  tau: number,
  tauMin: number,
  tauMax: number,
  threshold: number,
  sampleRate: number,
): number {
  const current = yinBuffer[tau]!
  const freq = sampleRate / tau

  // Only consider harmonic-lock correction when the detected pitch is
  // high enough that an octave-down still sits in the vocal range.
  if (freq < 130) return tau

  const double = tau * 2
  if (double > tauMax) return tau

  const at2 = localMin(yinBuffer, double, tauMin, tauMax)

  // Harmonic-lock signature: half-period dip exists, but true period is clearer.
  // Require the double-period dip to be meaningfully stronger — not merely equal
  // (equal dips at τ and 2τ are normal for any periodic signal).
  const clearlyBetter = at2.value < current * 0.65 && at2.value < threshold
  const weakHalfPeriod = current > 0.02

  if (clearlyBetter && (weakHalfPeriod || at2.value < current - 0.03)) {
    return at2.tau
  }

  return tau
}

/**
 * Synthesize a test waveform: fundamental + optional harmonics.
 * Useful for unit tests verifying octave accuracy on bass tones.
 */
export function synthesizeWave(
  frequency: number,
  sampleRate: number,
  durationSec: number,
  harmonics: Array<{ ratio: number; amp: number }> = [
    { ratio: 1, amp: 1 },
    { ratio: 2, amp: 0.45 },
    { ratio: 3, amp: 0.25 },
  ],
): Float32Array {
  const n = Math.floor(sampleRate * durationSec)
  const buf = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate
    let sample = 0
    let norm = 0
    for (const h of harmonics) {
      sample += h.amp * Math.sin(2 * Math.PI * frequency * h.ratio * t)
      norm += h.amp
    }
    buf[i] = sample / (norm || 1)
  }
  return buf
}
