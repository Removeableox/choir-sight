import { prefersFlats, scaleDegree } from './keys'
import { getPart } from './parts'
import { pitchFromMidi } from './pitch'
import type { KeyDefinition, PartId, PhraseNote, Pitch, VoicePart } from './types'

export interface GenerateOptions {
  chromatic?: boolean
  avoidMidi?: number | null
  rng?: () => number
  length?: 4 | 6
  /** Optional inclusive MIDI clamp (e.g. user range ∩ part range). */
  minMidi?: number
  maxMidi?: number
  /** Optional pick weights aligned to candidate midis (adaptive). */
  weightForMidi?: (midi: number) => number
  /** Force pick from this pool (weak-spot drill). */
  forcePool?: number[]
}

function midisInRange(
  part: VoicePart,
  key: KeyDefinition,
  chromatic: boolean,
  minMidi?: number,
  maxMidi?: number,
): number[] {
  const lo = Math.max(part.minMidi, minMidi ?? part.minMidi)
  const hi = Math.min(part.maxMidi, maxMidi ?? part.maxMidi)
  const out: number[] = []
  for (let m = lo; m <= hi; m++) {
    const pc = ((m % 12) + 12) % 12
    if (chromatic || key.scalePcs.includes(pc)) {
      out.push(m)
    }
  }
  return out
}

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)]!
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j]!, arr[i]!]
  }
  return arr
}

export function generateSingleNote(
  partId: PartId,
  key: KeyDefinition,
  options: GenerateOptions = {},
): Pitch {
  const {
    chromatic = false,
    avoidMidi = null,
    rng = Math.random,
    minMidi,
    maxMidi,
    weightForMidi,
    forcePool,
  } = options
  const part = getPart(partId)
  const flats = prefersFlats(key)
  let candidates = forcePool?.length
    ? forcePool.filter((m) => m >= (minMidi ?? part.minMidi) && m <= (maxMidi ?? part.maxMidi))
    : midisInRange(part, key, chromatic, minMidi, maxMidi)
  if (candidates.length === 0) {
    candidates = midisInRange(part, key, chromatic, minMidi, maxMidi)
  }
  // When a caller forced an exact pool (sheet practice), never avoid it —
  // falling back to the open range would hand the singer the wrong written note.
  if (avoidMidi !== null && !(forcePool?.length === 1 && forcePool[0] === avoidMidi)) {
    const filtered = candidates.filter((m) => m !== avoidMidi)
    if (filtered.length > 0) candidates = filtered
  }
  if (candidates.length === 0) {
    throw new Error('No candidate notes in range')
  }
  if (weightForMidi) {
    const weights = candidates.map((m) => Math.max(0.01, weightForMidi(m)))
    const sum = weights.reduce((a, b) => a + b, 0)
    let r = rng() * sum
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i]!
      if (r <= 0) return pitchFromMidi(candidates[i]!, flats)
    }
  }
  return pitchFromMidi(pick(candidates, rng), flats)
}

const ALLOWED_INTERVALS = new Set([1, 2, 3, 4, 5, 7]) // semitones of melodic motion
const BASS_PREFERRED_INTERVALS = new Set([1, 2, 3, 4, 5, 7])

function isStableDegree(degree: number): boolean {
  return degree === 1 || degree === 3 || degree === 5
}

function intervalOk(from: number, to: number, partId: PartId): boolean {
  const dist = Math.abs(to - from)
  if (dist === 0) return false
  if (partId === 'bass') {
    // Bass: allow octave leaps rarely handled separately; prefer small leaps
    return BASS_PREFERRED_INTERVALS.has(dist) || dist === 12
  }
  return ALLOWED_INTERVALS.has(dist) || dist === 8 // major 6th occasional
}

function scoreNext(
  from: number,
  to: number,
  key: KeyDefinition,
  partId: PartId,
  isLast: boolean,
): number {
  const dist = Math.abs(to - from)
  const deg = scaleDegree(((to % 12) + 12) % 12, key) ?? 0
  let score = 0

  // Prefer stepwise
  if (dist === 1 || dist === 2) score += 5
  else if (dist === 3 || dist === 4) score += 3
  else if (dist === 5 || dist === 7) score += 2
  else if (dist === 12 && partId === 'bass') score += 1
  else score -= 2

  // Prefer staying mid-range
  const part = getPart(partId)
  const mid = (part.minMidi + part.maxMidi) / 2
  score -= Math.abs(to - mid) / 8

  if (partId === 'bass') {
    // Prefer root / fifth
    if (deg === 1) score += 3
    if (deg === 5) score += 2
    if (deg === 3) score += 1
  }

  if (isLast && isStableDegree(deg)) score += 4
  if (isLast && deg === 1) score += 2

  return score
}

/**
 * Generate a musically singable diatonic phrase for the selected part.
 * Bass lines favor root/fifth/stepwise motion and end on a stable degree.
 */
export function generatePhrase(
  partId: PartId,
  key: KeyDefinition,
  options: GenerateOptions = {},
): PhraseNote[] {
  const { length = 4, rng = Math.random, minMidi, maxMidi } = options
  const part = getPart(partId)
  const flats = prefersFlats(key)
  const pool = midisInRange(part, key, false, minMidi, maxMidi)
  if (pool.length < 3) {
    throw new Error('Insufficient diatonic notes in range for phrase')
  }

  // Start: prefer scale degrees 1, 3, 5 for bass; any diatonic for others
  const starts = pool.filter((m) => {
    const deg = scaleDegree(((m % 12) + 12) % 12, key)
    if (partId === 'bass') return deg === 1 || deg === 5 || deg === 3
    return deg !== null
  })
  const startMidi = pick(starts.length > 0 ? starts : pool, rng)

  const phrase: number[] = [startMidi]

  for (let i = 1; i < length; i++) {
    const from = phrase[i - 1]!
    const isLast = i === length - 1
    const candidates = pool
      .filter((m) => intervalOk(from, m, partId))
      .map((m) => ({ m, score: scoreNext(from, m, key, partId, isLast) + rng() * 0.5 }))
      .sort((a, b) => b.score - a.score)

    // Soft avoid immediate reverse of previous leap creating oscillation
    let chosen: number | null = null
    for (const c of candidates.slice(0, Math.min(6, candidates.length))) {
      if (phrase.length >= 2) {
        const prev = phrase[phrase.length - 2]!
        // Discourage A-B-A ping-pong
        if (c.m === prev && Math.abs(from - prev) <= 2) continue
      }
      chosen = c.m
      break
    }
    if (chosen === null) {
      // Fallback: nearest diatonic neighbor
      const neighbors = pool
        .filter((m) => m !== from)
        .sort((a, b) => Math.abs(a - from) - Math.abs(b - from))
      chosen = neighbors[0] ?? from
    }
    phrase.push(chosen)
  }

  // Ensure last note is stable if possible
  const last = phrase[phrase.length - 1]!
  const lastDeg = scaleDegree(((last % 12) + 12) % 12, key)
  if (lastDeg !== null && !isStableDegree(lastDeg)) {
    const prev = phrase[phrase.length - 2]!
    const stableEnds = pool
      .filter((m) => {
        const d = scaleDegree(((m % 12) + 12) % 12, key)
        return d !== null && isStableDegree(d) && intervalOk(prev, m, partId)
      })
      .sort((a, b) => scoreNext(prev, b, key, partId, true) - scoreNext(prev, a, key, partId, true))
    if (stableEnds.length > 0) {
      phrase[phrase.length - 1] = stableEnds[0]!
    }
  }

  return phrase.map((midi) => {
    const pitch = pitchFromMidi(midi, flats)
    const degree = scaleDegree(pitch.pitchClass, key) ?? 1
    return { pitch, degree }
  })
}

/** Validate phrase constraints for tests. */
export function validatePhrase(
  phrase: PhraseNote[],
  partId: PartId,
  key: KeyDefinition,
): { ok: boolean; reasons: string[] } {
  const part = getPart(partId)
  const reasons: string[] = []
  for (let i = 0; i < phrase.length; i++) {
    const n = phrase[i]!
    if (n.pitch.midi < part.minMidi || n.pitch.midi > part.maxMidi) {
      reasons.push(`Note ${i} out of range`)
    }
    if (!key.scalePcs.includes(n.pitch.pitchClass)) {
      reasons.push(`Note ${i} not diatonic`)
    }
    if (i > 0) {
      const dist = Math.abs(n.pitch.midi - phrase[i - 1]!.pitch.midi)
      if (dist === 0 || (!ALLOWED_INTERVALS.has(dist) && dist !== 8 && !(partId === 'bass' && dist === 12))) {
        reasons.push(`Interval ${i - 1}→${i} too large or unison (${dist})`)
      }
    }
  }
  const lastDeg = phrase[phrase.length - 1]?.degree
  if (lastDeg !== undefined && !isStableDegree(lastDeg)) {
    reasons.push('Phrase does not end on stable degree')
  }
  return { ok: reasons.length === 0, reasons }
}

export function randomSeeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 0x100000000
  }
}

export { shuffleInPlace }
