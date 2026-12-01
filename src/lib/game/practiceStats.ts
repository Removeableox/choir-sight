import {
  PRACTICE_CATEGORIES,
  emptyPracticeByCategory,
  normalizePracticeByCategory,
  reconcileUncategorized,
  sumPracticeByCategory,
  type PracticeByCategory,
  type PracticeCategory,
} from './practiceCategories'
import {
  addLocalDays,
  goalMs,
  localDateKey,
  sumPracticeMs,
} from './practiceTime'

export type StatsRange = 'week' | 'month' | 'year' | 'all'

export interface PracticeDayPoint {
  dateKey: string
  ms: number
  label: string
  weekday: number
}

export interface HeatmapCell {
  dateKey: string
  ms: number
  level: 0 | 1 | 2 | 3 | 4
  inRange: boolean
}

export interface CategoryShare {
  id: PracticeCategory
  ms: number
  ratio: number
}

export interface PracticeStatsSummary {
  range: StatsRange
  today: string
  rangeKeys: string[]
  rangeTotalMs: number
  daysWithPractice: number
  avgPerActiveDayMs: number
  avgPerDayInRangeMs: number
  todayMs: number
  weekMs: number
  monthMs: number
  allTimeMs: number
  bestDay: { dateKey: string; ms: number } | null
  currentGoalStreak: number
  longestGoalStreak: number
  practiceDayStreak: number
  longestPracticeDayStreak: number
  barSeries: PracticeDayPoint[]
  heatmap: HeatmapCell[]
  heatmapWeeks: HeatmapCell[][]
  categories: CategoryShare[]
  topCategory: CategoryShare | null
  intensityMaxMs: number
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function dateKeyWeekday(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()
}

export function formatDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatMonthLabel(dateKey: string): string {
  const [y, m] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  })
}

/** Inclusive range of local date keys for the switcher. */
export function rangeDateKeys(
  range: StatsRange,
  today: string = localDateKey(),
  practiceByDay: Record<string, number> = {},
): string[] {
  if (range === 'week') {
    return Array.from({ length: 7 }, (_, i) => addLocalDays(today, -(6 - i)))
  }
  if (range === 'month') {
    return Array.from({ length: 30 }, (_, i) => addLocalDays(today, -(29 - i)))
  }
  if (range === 'year') {
    return Array.from({ length: 365 }, (_, i) => addLocalDays(today, -(364 - i)))
  }
  const keys = Object.keys(practiceByDay).filter((k) => (practiceByDay[k] ?? 0) > 0)
  if (!keys.length) {
    return Array.from({ length: 14 }, (_, i) => addLocalDays(today, -(13 - i)))
  }
  keys.sort()
  const first = keys[0]!
  const out: string[] = []
  let cur = first
  while (cur <= today) {
    out.push(cur)
    cur = addLocalDays(cur, 1)
    if (out.length > 800) break
  }
  return out
}

export function heatLevel(ms: number, maxMs: number): 0 | 1 | 2 | 3 | 4 {
  if (ms <= 0) return 0
  if (maxMs <= 0) return 1
  const r = ms / maxMs
  if (r < 0.2) return 1
  if (r < 0.4) return 2
  if (r < 0.7) return 3
  return 4
}

/** GitHub-style weeks: columns Mon→Sun or Sun→Sat; we use Sun→Sat to match JS. */
export function buildHeatmapWeeks(
  cells: HeatmapCell[],
): HeatmapCell[][] {
  if (!cells.length) return []
  const byKey = new Map(cells.map((c) => [c.dateKey, c]))
  const first = cells[0]!.dateKey
  const last = cells[cells.length - 1]!.dateKey
  // Pad start to Sunday
  let start = first
  while (dateKeyWeekday(start) !== 0) start = addLocalDays(start, -1)
  let end = last
  while (dateKeyWeekday(end) !== 6) end = addLocalDays(end, 1)

  const weeks: HeatmapCell[][] = []
  let week: HeatmapCell[] = []
  let cur = start
  while (cur <= end) {
    const existing = byKey.get(cur)
    week.push(
      existing ?? {
        dateKey: cur,
        ms: 0,
        level: 0,
        inRange: false,
      },
    )
    if (week.length === 7) {
      weeks.push(week)
      week = []
    }
    cur = addLocalDays(cur, 1)
  }
  if (week.length) weeks.push(week)
  return weeks
}

export function consecutiveStreaksFromDays(
  activeDays: Set<string>,
  today: string,
): { current: number; longest: number } {
  if (!activeDays.size) return { current: 0, longest: 0 }
  const sorted = [...activeDays].sort()
  let longest = 1
  let run = 1
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!
    const cur = sorted[i]!
    if (addLocalDays(prev, 1) === cur) {
      run += 1
      longest = Math.max(longest, run)
    } else {
      run = 1
    }
  }
  let current = 0
  let cursor = today
  if (!activeDays.has(today)) {
    const yesterday = addLocalDays(today, -1)
    if (!activeDays.has(yesterday)) return { current: 0, longest }
    cursor = yesterday
  }
  while (activeDays.has(cursor)) {
    current += 1
    cursor = addLocalDays(cursor, -1)
  }
  return { current, longest: Math.max(longest, current) }
}

export function goalHitDays(
  practiceByDay: Record<string, number>,
  dailyGoalMinutes: number,
): Set<string> {
  const target = goalMs(dailyGoalMinutes)
  const out = new Set<string>()
  for (const [k, v] of Object.entries(practiceByDay)) {
    if (v >= target) out.add(k)
  }
  return out
}

/**
 * Category totals for a range. Days with only daily totals (no category map)
 * contribute to “Earlier practice” for that day’s leftover after known splits.
 */
export function categorySharesForRange(
  rangeKeys: string[],
  practiceByDay: Record<string, number>,
  practiceCategoryByDay: Record<string, Partial<PracticeByCategory>>,
  practiceByCategory: PracticeByCategory,
  practiceMsAllTime: number,
  range: StatsRange,
): CategoryShare[] {
  const totals = emptyPracticeByCategory()

  if (range === 'all') {
    const reconciled = reconcileUncategorized(practiceByCategory, practiceMsAllTime)
    for (const id of PRACTICE_CATEGORIES) totals[id] = reconciled[id]
  } else {
    for (const key of rangeKeys) {
      const dayTotal = practiceByDay[key] ?? 0
      if (dayTotal <= 0) continue
      const dayCats = normalizePracticeByCategory(practiceCategoryByDay[key])
      const attributed = sumPracticeByCategory({ ...dayCats, other: 0 })
      for (const id of PRACTICE_CATEGORIES) {
        if (id === 'other') continue
        totals[id] += dayCats[id]
      }
      const leftover = Math.max(0, dayTotal - attributed)
      totals.other += leftover + dayCats.other
    }
  }

  const sum = sumPracticeByCategory(totals)
  return PRACTICE_CATEGORIES.map((id) => ({
    id,
    ms: totals[id],
    ratio: sum > 0 ? totals[id] / sum : 0,
  })).filter((c) => c.ms > 0 || c.id !== 'other')
}

export function buildPracticeStats(opts: {
  practiceByDay: Record<string, number>
  practiceMsAllTime: number
  practiceByCategory?: PracticeByCategory
  practiceCategoryByDay?: Record<string, Partial<PracticeByCategory>>
  dailyGoalMinutes: number
  dailyStreak: number
  longestGoalStreak?: number
  range: StatsRange
  today?: string
}): PracticeStatsSummary {
  const today = opts.today ?? localDateKey()
  const byDay = opts.practiceByDay ?? {}
  const rangeKeys = rangeDateKeys(opts.range, today, byDay)
  const rangeTotalMs = sumPracticeMs(byDay, rangeKeys)
  const daysWithPractice = rangeKeys.filter((k) => (byDay[k] ?? 0) > 0).length
  const avgPerActiveDayMs =
    daysWithPractice > 0 ? Math.round(rangeTotalMs / daysWithPractice) : 0
  const avgPerDayInRangeMs =
    rangeKeys.length > 0 ? Math.round(rangeTotalMs / rangeKeys.length) : 0

  const weekKeys = Array.from({ length: 7 }, (_, i) => addLocalDays(today, -i))
  const monthKeys = Array.from({ length: 30 }, (_, i) => addLocalDays(today, -i))

  let bestDay: { dateKey: string; ms: number } | null = null
  for (const [k, v] of Object.entries(byDay)) {
    if (v <= 0) continue
    if (!bestDay || v > bestDay.ms) bestDay = { dateKey: k, ms: v }
  }

  const activeDays = new Set(
    Object.entries(byDay)
      .filter(([, v]) => v > 0)
      .map(([k]) => k),
  )
  const practiceStreaks = consecutiveStreaksFromDays(activeDays, today)
  const goalDays = goalHitDays(byDay, opts.dailyGoalMinutes)
  const goalFromDays = consecutiveStreaksFromDays(goalDays, today)
  const longestGoalStreak = Math.max(
    opts.longestGoalStreak ?? 0,
    opts.dailyStreak,
    goalFromDays.longest,
  )

  const barKeys =
    opts.range === 'year' || (opts.range === 'all' && rangeKeys.length > 60)
      ? bucketByWeek(rangeKeys, byDay)
      : rangeKeys.map((dateKey) => ({
          dateKey,
          ms: byDay[dateKey] ?? 0,
          label:
            opts.range === 'week'
              ? WEEKDAY_SHORT[dateKeyWeekday(dateKey)]!
              : formatDayLabel(dateKey),
          weekday: dateKeyWeekday(dateKey),
        }))

  const intensityMaxMs = Math.max(1, ...rangeKeys.map((k) => byDay[k] ?? 0), goalMs(opts.dailyGoalMinutes))
  const heatmap: HeatmapCell[] = rangeKeys.map((dateKey) => {
    const ms = byDay[dateKey] ?? 0
    return {
      dateKey,
      ms,
      level: heatLevel(ms, intensityMaxMs),
      inRange: true,
    }
  })

  const categories = categorySharesForRange(
    rangeKeys,
    byDay,
    opts.practiceCategoryByDay ?? {},
    normalizePracticeByCategory(opts.practiceByCategory),
    opts.practiceMsAllTime,
    opts.range,
  )
  const topCategory =
    categories.filter((c) => c.id !== 'other' && c.ms > 0).sort((a, b) => b.ms - a.ms)[0] ??
    categories.find((c) => c.ms > 0) ??
    null

  return {
    range: opts.range,
    today,
    rangeKeys,
    rangeTotalMs,
    daysWithPractice,
    avgPerActiveDayMs,
    avgPerDayInRangeMs,
    todayMs: byDay[today] ?? 0,
    weekMs: sumPracticeMs(byDay, weekKeys),
    monthMs: sumPracticeMs(byDay, monthKeys),
    allTimeMs: opts.practiceMsAllTime,
    bestDay,
    currentGoalStreak: opts.dailyStreak,
    longestGoalStreak,
    practiceDayStreak: practiceStreaks.current,
    longestPracticeDayStreak: practiceStreaks.longest,
    barSeries: barKeys,
    heatmap,
    heatmapWeeks: buildHeatmapWeeks(heatmap),
    categories,
    topCategory,
    intensityMaxMs,
  }
}

function bucketByWeek(
  rangeKeys: string[],
  byDay: Record<string, number>,
): PracticeDayPoint[] {
  const weeks: PracticeDayPoint[] = []
  for (let i = 0; i < rangeKeys.length; i += 7) {
    const slice = rangeKeys.slice(i, i + 7)
    const ms = sumPracticeMs(byDay, slice)
    const start = slice[0]!
    weeks.push({
      dateKey: start,
      ms,
      label: formatDayLabel(start),
      weekday: dateKeyWeekday(start),
    })
  }
  return weeks
}
