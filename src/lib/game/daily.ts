import type { KeyId, ModeId } from '../music/types'
import { appDateKey } from './appDay'

/** UTC date key YYYY-MM-DD (legacy helpers / tests). Prefer appDateKey for product day. */
export function utcDateKey(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10)
}

export { appDateKey } from './appDay'

/** Deterministic 32-bit hash from string (mulberry-ish). */
export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function seededRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 0x100000000
  }
}

export interface DailyCardSpec {
  mode: ModeId
  phraseLength?: 4 | 6
  key: KeyId
  chromatic: boolean
  distractor: boolean
}

const DAILY_KEYS: KeyId[] = ['C', 'G', 'D', 'A', 'F', 'Bb', 'Eb', 'Am', 'Em', 'Dm', 'Gm']

/**
 * Build today's fixed 7-card gauntlet from the UTC date.
 * Same seed → same sequence for every player/reload.
 */
export function buildDailyRun(dateKey: string = appDateKey()): {
  seed: string
  cards: DailyCardSpec[]
} {
  const seed = `choir-daily-${dateKey}`
  const rng = seededRng(hashSeed(seed))
  const cards: DailyCardSpec[] = []

  for (let i = 0; i < 7; i++) {
    const roll = rng()
    const mode: ModeId = roll < 0.45 ? 'single' : 'phrase'
    const phraseLength: 4 | 6 = rng() < 0.55 ? 4 : 6
    const key = DAILY_KEYS[Math.floor(rng() * DAILY_KEYS.length)]!
    // Escalate challenge across the 7 cards
    const distractor = i >= 2 ? rng() < 0.55 + i * 0.05 : false
    const chromatic = i >= 5 && mode === 'single' ? rng() < 0.4 : false
    cards.push({
      mode,
      phraseLength: mode === 'phrase' ? phraseLength : undefined,
      key,
      chromatic,
      distractor,
    })
  }

  return { seed, cards }
}

export function updateDailyStreak(
  lastDailyDate: string | null,
  today: string,
  previousStreak: number,
): number {
  if (lastDailyDate === today) return previousStreak
  if (!lastDailyDate) return 1
  const prev = new Date(lastDailyDate + 'T00:00:00Z')
  const cur = new Date(today + 'T00:00:00Z')
  const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86400000)
  if (diffDays === 1) return previousStreak + 1
  return 1
}
