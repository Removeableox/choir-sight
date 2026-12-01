/** Active practice-time tracking and daily goal / streak helpers. */

import { APP_TIMEZONE, appDateKey } from './appDay'
import {
  addCategoryChunk,
  emptyPracticeByCategory,
  normalizePracticeByCategory,
  type PracticeByCategory,
  type PracticeCategory,
} from './practiceCategories'

export const GOAL_PRESETS_MIN = [5, 10, 15, 20] as const
export const DEFAULT_GOAL_MINUTES = 10
/** Keep ~13 months so year heatmaps stay useful. */
export const PRACTICE_HISTORY_DAYS = 400

export type { PracticeByCategory, PracticeCategory }
export {
  PRACTICE_CATEGORIES,
  PRACTICE_CATEGORY_COLORS,
  PRACTICE_CATEGORY_LABELS,
  emptyPracticeByCategory,
  normalizePracticeByCategory,
  playModeToCategory,
  reconcileUncategorized,
} from './practiceCategories'

/**
 * Calendar day YYYY-MM-DD for streaks / practice buckets.
 * Defaults to America/Toronto (same as Daily Run) so evening Eastern
 * does not flip the day early.
 */
export function localDateKey(d: Date = new Date(), timeZone: string = APP_TIMEZONE): string {
  if (timeZone === APP_TIMEZONE) return appDateKey(d)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

export function addLocalDays(dateKey: string, delta: number): string {
  const [y, m, day] = dateKey.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, m! - 1, day!))
  dt.setUTCDate(dt.getUTCDate() + delta)
  return dt.toISOString().slice(0, 10)
}

export function weekDateKeys(today: string = localDateKey()): string[] {
  // Rolling last 7 local days including today
  return Array.from({ length: 7 }, (_, i) => addLocalDays(today, -i))
}

export function sumPracticeMs(
  byDay: Record<string, number>,
  keys: string[],
): number {
  return keys.reduce((sum, k) => sum + (byDay[k] ?? 0), 0)
}

export function prunePracticeByDay(
  byDay: Record<string, number>,
  keepDays = PRACTICE_HISTORY_DAYS,
  today: string = localDateKey(),
): Record<string, number> {
  const keep = new Set(Array.from({ length: keepDays }, (_, i) => addLocalDays(today, -i)))
  const next: Record<string, number> = {}
  for (const [k, v] of Object.entries(byDay)) {
    if (keep.has(k) && v > 0) next[k] = v
  }
  return next
}

export function pruneCategoryByDay(
  byDay: Record<string, Partial<PracticeByCategory>>,
  keepDays = PRACTICE_HISTORY_DAYS,
  today: string = localDateKey(),
): Record<string, PracticeByCategory> {
  const keep = new Set(Array.from({ length: keepDays }, (_, i) => addLocalDays(today, -i)))
  const next: Record<string, PracticeByCategory> = {}
  for (const [k, v] of Object.entries(byDay)) {
    if (!keep.has(k)) continue
    const norm = normalizePracticeByCategory(v)
    if (Object.values(norm).some((n) => n > 0)) next[k] = norm
  }
  return next
}

export function goalMs(minutes: number): number {
  return Math.max(1, Math.round(minutes)) * 60_000
}

/**
 * Totals / home meta / Daily goal / category minutes.
 * Never shows seconds once past a full minute (`33m`, `6h 13m`, `6m today`).
 * Under a minute stays as seconds (`3s`). Zero is `0m`.
 */
export function formatPracticeDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  if (m > 0) return `${m}m`
  if (totalSec <= 0) return '0m'
  return `${s}s`
}

/**
 * Averages may keep seconds, without zero-padding (`11m 1s`, `9m 15s`).
 */
export function formatPracticeAverage(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  if (m > 0) return s > 0 ? `${m}m ${s}s` : `${m}m`
  if (totalSec <= 0) return '0m'
  return `${s}s`
}

export function formatPracticeMinutes(ms: number): string {
  const m = Math.floor(ms / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  if (m >= 60) {
    const h = Math.floor(m / 60)
    const rem = m % 60
    return rem ? `${h}h ${rem}m` : `${h}h`
  }
  if (m > 0) return `${m} min`
  return s > 0 ? `${s}s` : '0 min'
}

/**
 * Apply a chunk of active practice ms. Returns whether the daily goal was
 * newly reached on this tick (for celebration).
 * When `category` is set, minutes are attributed to that mode; otherwise they
 * land in “Earlier practice” only if we must (prefer passing a real mode).
 */
export function applyPracticeChunk(
  state: {
    practiceByDay: Record<string, number>
    practiceMsAllTime: number
    lastSessionPracticeMs: number
    dailyGoalMinutes: number
    dailyStreak: number
    lastDailyDate: string | null
    longestGoalStreak?: number
    practiceByCategory?: PracticeByCategory
    practiceCategoryByDay?: Record<string, Partial<PracticeByCategory>>
  },
  chunkMs: number,
  today: string = localDateKey(),
  category: PracticeCategory = 'other',
): {
  practiceByDay: Record<string, number>
  practiceMsAllTime: number
  lastSessionPracticeMs: number
  dailyStreak: number
  lastDailyDate: string | null
  longestGoalStreak: number
  practiceByCategory: PracticeByCategory
  practiceCategoryByDay: Record<string, PracticeByCategory>
  goalJustReached: boolean
  todayMs: number
} {
  const add = Math.max(0, Math.floor(chunkMs))
  const before = state.practiceByDay[today] ?? 0
  const after = before + add
  const byDay = prunePracticeByDay(
    { ...state.practiceByDay, [today]: after },
    PRACTICE_HISTORY_DAYS,
    today,
  )
  const target = goalMs(state.dailyGoalMinutes)
  const already = state.lastDailyDate === today
  const crossed = !already && before < target && after >= target

  let dailyStreak = state.dailyStreak
  let lastDailyDate = state.lastDailyDate
  let longestGoalStreak = Math.max(0, state.longestGoalStreak ?? state.dailyStreak ?? 0)
  if (crossed) {
    dailyStreak = updateGoalStreak(state.lastDailyDate, today, state.dailyStreak)
    lastDailyDate = today
    longestGoalStreak = Math.max(longestGoalStreak, dailyStreak)
  }

  const attributed = addCategoryChunk(
    state.practiceByCategory ?? emptyPracticeByCategory(),
    state.practiceCategoryByDay ?? {},
    category,
    add,
    today,
  )

  return {
    practiceByDay: byDay,
    practiceMsAllTime: state.practiceMsAllTime + add,
    lastSessionPracticeMs: state.lastSessionPracticeMs + add,
    dailyStreak,
    lastDailyDate,
    longestGoalStreak,
    practiceByCategory: attributed.practiceByCategory,
    practiceCategoryByDay: pruneCategoryByDay(
      attributed.practiceCategoryByDay,
      PRACTICE_HISTORY_DAYS,
      today,
    ),
    goalJustReached: crossed,
    todayMs: after,
  }
}

/** Consecutive local days on which the daily time goal was reached. */
export function updateGoalStreak(
  lastGoalDate: string | null,
  today: string,
  previousStreak: number,
): number {
  if (lastGoalDate === today) return previousStreak
  // Migrated activity streak with no goal-day yet: first goal keeps the count.
  if (!lastGoalDate) return Math.max(1, previousStreak)
  const prev = new Date(lastGoalDate + 'T12:00:00')
  const cur = new Date(today + 'T12:00:00')
  const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86400000)
  if (diffDays === 1) return previousStreak + 1
  if (diffDays <= 0) return previousStreak
  return 1
}

/** Zero a broken streak when the last goal day is older than yesterday. */
export function reconcileGoalStreak(
  streak: number,
  lastGoalDate: string | null,
  today: string = localDateKey(),
): number {
  if (streak <= 0) return 0
  if (!lastGoalDate) return streak // preserved migrated value until first miss/hit
  const prev = new Date(lastGoalDate + 'T12:00:00')
  const cur = new Date(today + 'T12:00:00')
  const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86400000)
  if (diffDays <= 1) return streak
  return 0
}

export function todayGoalProgress(
  practiceByDay: Record<string, number>,
  dailyGoalMinutes: number,
  today: string = localDateKey(),
): { todayMs: number; goalMs: number; ratio: number; reached: boolean } {
  const todayMs = practiceByDay[today] ?? 0
  const target = goalMs(dailyGoalMinutes)
  return {
    todayMs,
    goalMs: target,
    ratio: Math.min(1, todayMs / target),
    reached: todayMs >= target,
  }
}
