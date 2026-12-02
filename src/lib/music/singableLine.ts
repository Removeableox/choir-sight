/**
 * Short, singable flash-card lines for Steps & jumps practice.
 * Coherent melody: chord-tone starts/ends, mostly steps, leaps that resolve.
 */
import { prefersFlats, scaleDegree } from './keys'
import { getPart } from './parts'
import { pitchFromMidi } from './pitch'
import type { KeyDefinition, PartId, PhraseNote } from './types'

export type MotionLean = 'steps' | 'mixed' | 'jumps'

export type MotionKind = 'step' | 'jump'

export interface SingableLineOptions {
  length?: 3 | 4 | 5
  lean?: MotionLean
  rng?: () => number
  minMidi?: number
  maxMidi?: number
  /** Prefer these interval sizes (semitones) when the singer is weak on them. */
  preferIntervals?: number[]
}

export interface LineMotion {
  /** Interval into this note from the previous (null on first). */
  kind: MotionKind | null
  semis: number
  dir: 'up' | 'down' | 'same'
}

function midisInRange(
  partId: PartId,
  key: KeyDefinition,
  minMidi?: number,
  maxMidi?: number,
): number[] {
  const part = getPart(partId)
  const lo = Math.max(part.minMidi, minMidi ?? part.minMidi)
  const hi = Math.min(part.maxMidi, maxMidi ?? part.maxMidi)
  const out: number[] = []
  for (let m = lo; m <= hi; m++) {
    const pc = ((m % 12) + 12) % 12
    if (key.scalePcs.includes(pc)) out.push(m)
  }
  return out
}

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)]!
}

function isStable(degree: number): boolean {
  return degree === 1 || degree === 3 || degree === 5
}

function isStep(semis: number): boolean {
  return semis === 1 || semis === 2
}

function allowedSemis(lean: MotionLean, partId: PartId): number[] {
  const steps = [1, 2]
  const small = [3, 4]
  const leaps = partId === 'bass' ? [5, 7, 12] : [5, 7, 8]
  if (lean === 'steps') return [...steps, ...small]
  if (lean === 'jumps') return [...leaps, ...small, ...steps]
  return [...steps, ...small, ...leaps]
}

function leanWeight(semis: number, lean: MotionLean, prefer: Set<number>): number {
  let w = 1
  if (lean === 'steps') {
    if (isStep(semis)) w += 8
    else if (semis <= 4) w += 2
    else w -= 4
  } else if (lean === 'jumps') {
    if (semis >= 5) w += 7
    else if (semis >= 3) w += 3
    else w += 1
  } else {
    // Mixed: mostly steps, occasional small leap — not a line of only jumps.
    if (isStep(semis)) w += 7
    else if (semis <= 4) w += 2
    else w -= 1
  }
  if (prefer.has(semis)) w += 4
  return Math.max(0.05, w)
}

function scoreCandidate(
  from: number,
  to: number,
  key: KeyDefinition,
  partId: PartId,
  lean: MotionLean,
  isLast: boolean,
  afterLeap: boolean,
  leapDir: number,
  prefer: Set<number>,
  jitter = 0,
): number {
  const semis = Math.abs(to - from)
  const dir = Math.sign(to - from)
  const deg = scaleDegree(((to % 12) + 12) % 12, key) ?? 0
  let score = leanWeight(semis, lean, prefer) + jitter

  // After a leap, strongly prefer a step the other way (resolve).
  if (afterLeap) {
    if (isStep(semis) && dir === -leapDir) score += 10
    else if (isStep(semis)) score += 4
    else score -= 6
  }

  // Chord tones feel like places to land.
  if (isStable(deg)) score += 2
  if (partId === 'bass' && deg === 1) score += 2
  if (partId === 'bass' && deg === 5) score += 1

  if (isLast && isStable(deg)) score += 5
  if (isLast && deg === 1) score += 2

  const part = getPart(partId)
  const mid = (part.minMidi + part.maxMidi) / 2
  score -= Math.abs(to - mid) / 10

  return score
}

/**
 * Build a short line that a singer would actually want to sing.
 * Starts and ends on chord tones; leaps resolve by step when possible.
 */
export function generateSingableLine(
  partId: PartId,
  key: KeyDefinition,
  options: SingableLineOptions = {},
): PhraseNote[] {
  const length = options.length ?? 4
  const lean = options.lean ?? 'mixed'
  const rng = options.rng ?? Math.random
  const prefer = new Set(
    (options.preferIntervals ?? []).filter((n) => n >= 1 && n <= 12),
  )
  const flats = prefersFlats(key)
  const pool = midisInRange(partId, key, options.minMidi, options.maxMidi)
  if (pool.length < 3) {
    throw new Error('Not enough notes in range for a short line')
  }

  const allowed = new Set(allowedSemis(lean, partId))
  const starts = pool.filter((m) => {
    const d = scaleDegree(((m % 12) + 12) % 12, key)
    return d !== null && isStable(d)
  })
  const phrase: number[] = [pick(starts.length ? starts : pool, rng)]

  let afterLeap = false
  let leapDir = 0
  let jumpsPlaced = 0
  // Mixed: at most one leap, chosen by scoring — never force a jump on beat 1.
  const jumpBudget =
    lean === 'jumps' ? Math.max(1, Math.ceil(length / 2)) : lean === 'steps' ? 0 : 1

  for (let i = 1; i < length; i++) {
    const from = phrase[i - 1]!
    const isLast = i === length - 1
    // After a leap (or once Mixed has used its leap), hard-require a step.
    const mustStep =
      afterLeap ||
      lean === 'steps' ||
      (lean === 'mixed' && jumpsPlaced >= jumpBudget)
    const wantJump =
      lean === 'jumps' && !afterLeap && jumpsPlaced < jumpBudget

    const candidates = pool
      .filter((m) => {
        const semis = Math.abs(m - from)
        if (semis === 0) return false
        if (!allowed.has(semis) && !(partId === 'bass' && semis === 12)) return false
        if (lean === 'steps' && semis > 4) return false
        if (mustStep && !isStep(semis)) return false
        if (wantJump && semis < 3) return false
        // Mixed: allow at most one leap, and keep it small (3–4) unless jumps lean.
        if (lean === 'mixed' && semis >= 5) return false
        if (lean === 'mixed' && jumpsPlaced >= jumpBudget && !isStep(semis)) return false
        return true
      })
      .map((m) => ({
        m,
        score: scoreCandidate(
          from,
          m,
          key,
          partId,
          lean,
          isLast,
          afterLeap,
          leapDir,
          prefer,
          rng() * 0.4,
        ),
      }))
      .sort((a, b) => b.score - a.score)

    // Soft avoid A–B–A ping-pong on steps.
    let chosen: number | null = null
    for (const c of candidates.slice(0, Math.min(8, candidates.length))) {
      if (phrase.length >= 2) {
        const prev = phrase[phrase.length - 2]!
        if (c.m === prev && Math.abs(from - prev) <= 2) continue
      }
      chosen = c.m
      break
    }
    if (chosen == null) {
      const neighbors = pool
        .filter((m) => {
          if (m === from) return false
          if (!mustStep) return true
          return isStep(Math.abs(m - from))
        })
        .sort((a, b) => Math.abs(a - from) - Math.abs(b - from))
      chosen = neighbors[0] ?? pool.find((m) => m !== from) ?? from
    }

    const semis = Math.abs(chosen - from)
    if (semis >= 3) {
      afterLeap = true
      leapDir = Math.sign(chosen - from)
      jumpsPlaced += 1
    } else {
      afterLeap = false
      leapDir = 0
    }
    phrase.push(chosen)
  }

  // Prefer a stable ending. Prefer steps; allow a small 3–4 leap only if needed.
  const last = phrase[phrase.length - 1]!
  const lastDeg = scaleDegree(((last % 12) + 12) % 12, key)
  if (lastDeg == null || !isStable(lastDeg)) {
    const prev = phrase[phrase.length - 2]!
    const rankEnd = (m: number) => {
      const semis = Math.abs(m - prev)
      let s = scoreCandidate(prev, m, key, partId, lean, true, afterLeap, leapDir, prefer, 0)
      if (isStep(semis)) s += 8
      else if (semis <= 4) s += 1
      else s -= 6
      return s
    }
    const stableEnds = pool
      .filter((m) => {
        const d = scaleDegree(((m % 12) + 12) % 12, key)
        const semis = Math.abs(m - prev)
        if (d == null || !isStable(d) || semis === 0) return false
        if (!(allowed.has(semis) || (partId === 'bass' && semis === 12))) return false
        if (lean === 'mixed' && semis >= 5) return false
        if (lean === 'steps' && semis > 4) return false
        return true
      })
      .sort((a, b) => rankEnd(b) - rankEnd(a))
    if (stableEnds.length) phrase[phrase.length - 1] = stableEnds[0]!
  }

  return phrase.map((midi) => {
    const pitch = pitchFromMidi(midi, flats)
    const degree = scaleDegree(pitch.pitchClass, key) ?? 1
    return { pitch, degree }
  })
}

/** Describe motions between notes for a quiet on-card label. */
export function describeLineMotions(notes: PhraseNote[]): LineMotion[] {
  return notes.map((n, i) => {
    if (i === 0) return { kind: null, semis: 0, dir: 'same' as const }
    const prev = notes[i - 1]!.pitch.midi
    const semis = Math.abs(n.pitch.midi - prev)
    const dir = n.pitch.midi > prev ? 'up' : n.pitch.midi < prev ? 'down' : 'same'
    return {
      kind: isStep(semis) ? 'step' : 'jump',
      semis,
      dir,
    }
  })
}

/** Friend-facing motion strip, e.g. "Step · Jump · Step". */
export function motionLabel(notes: PhraseNote[]): string {
  const parts = describeLineMotions(notes)
    .filter((m) => m.kind != null)
    .map((m) => {
      const word = m.kind === 'step' ? 'Step' : 'Jump'
      if (m.dir === 'up') return `${word} up`
      if (m.dir === 'down') return `${word} down`
      return word
    })
  return parts.join(' · ')
}

export function leanLabel(lean: MotionLean): string {
  if (lean === 'steps') return 'Mostly steps'
  if (lean === 'jumps') return 'Mostly jumps'
  return 'Mixed'
}
