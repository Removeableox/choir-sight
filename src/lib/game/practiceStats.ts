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

export type BarBucket = 'day' | 'week' | 'month'

export interface PracticeDayPoint {
  dateKey: string
  ms: number
  /** Axis label; empty string = tick with no text (avoids smear). */
  label: string
  weekday: number
  bucket?: BarBucket
  /** Inclusive end day of an aggregated bar (same as dateKey for daily). */
  endDateKey?: string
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

/** Day-of-month number for dense 30-day charts ("1" … "31"). */
export function formatDayOfMonth(dateKey: string): string {
  return String(Number(dateKey.slice(8, 10)))
}

/**
 * Unambiguous month+year tick for Year/All charts ("Dec '25", "Jan '26").
 * Apostrophe year so it never reads as a calendar day (Dec25 ≠ Dec 25).
 */
export function formatMonthYearLabel(dateKey: string): string {
  const [y, m] = dateKey.split('-').map(Number)
  const mon = new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  })
  return `${mon} '${String(y!).slice(2)}`
}

export function monthKey(dateKey: string): string {
  return dateKey.slice(0, 7)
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

  const barKeys = buildBarSeries(opts.range, rangeKeys, byDay)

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

/**
 * Practice-time chart series:
 * - Week → 7 daily bars, weekday labels (Screen Time style)
 * - Month → 30 daily bars, day numbers + month tick on boundaries (no collisions)
 * - Year / long All → one bar per calendar month (Screen Time / Strava long-range)
 * - Short All (≤45 days) → daily with the same month labeling as Month
 */
export function buildBarSeries(
  range: StatsRange,
  rangeKeys: string[],
  byDay: Record<string, number>,
): PracticeDayPoint[] {
  if (range === 'week') {
    return rangeKeys.map((dateKey) => ({
      dateKey,
      endDateKey: dateKey,
      ms: byDay[dateKey] ?? 0,
      label: WEEKDAY_SHORT[dateKeyWeekday(dateKey)]!,
      weekday: dateKeyWeekday(dateKey),
      bucket: 'day' as const,
    }))
  }

  if (range === 'month' || (range === 'all' && rangeKeys.length <= 45)) {
    return rangeKeys.map((dateKey, i) => {
      const prev = rangeKeys[i - 1]
      const next = rangeKeys[i + 1]
      const monthStart = !prev || monthKey(prev) !== monthKey(dateKey)
      const nextIsMonthStart = Boolean(next && monthKey(next) !== monthKey(dateKey))
      const dayNum = Number(dateKey.slice(8, 10))
      // Sparse labels: month tick on first of each month; every 5th day otherwise.
      // Drop the day-of-month tick when the next bar is a month boundary (avoids "30De").
      // Month-boundary ticks use "Dec" (not "Dec 1") so the last column isn't clipped on phones.
      let label = ''
      if (monthStart) {
        label = i === 0 ? `${formatMonthLabel(dateKey)} ${dayNum}` : formatMonthLabel(dateKey)
      } else if (i === rangeKeys.length - 1) {
        label = formatDayOfMonth(dateKey)
      } else if (dayNum % 5 === 0 && !nextIsMonthStart) {
        label = formatDayOfMonth(dateKey)
      }
      return {
        dateKey,
        endDateKey: dateKey,
        ms: byDay[dateKey] ?? 0,
        label,
        weekday: dateKeyWeekday(dateKey),
        bucket: 'day' as const,
      }
    })
  }

  // Year, and All with a longer history → monthly bars.
  // Mobile CSS hides every other label so ticks don't collide; desktop shows all.
  return bucketByMonth(rangeKeys, byDay)
}

/** Sum practice into calendar months; one short label per bar. */
export function bucketByMonth(
  rangeKeys: string[],
  byDay: Record<string, number>,
): PracticeDayPoint[] {
  if (!rangeKeys.length) return []
  // Always use Dec '25 style so a lone “Dec” never reads as incomplete on phone.
  const months: PracticeDayPoint[] = []
  let keys: string[] = []
  let cur = monthKey(rangeKeys[0]!)

  const flush = () => {
    if (!keys.length) return
    const start = keys[0]!
    const end = keys[keys.length - 1]!
    months.push({
      dateKey: start,
      endDateKey: end,
      ms: sumPracticeMs(byDay, keys),
      label: formatMonthYearLabel(start),
      weekday: dateKeyWeekday(start),
      bucket: 'month',
    })
    keys = []
  }

  for (const key of rangeKeys) {
    const mk = monthKey(key)
    if (mk !== cur) {
      flush()
      cur = mk
    }
    keys.push(key)
  }
  flush()
  return months
}

/** @deprecated kept for tests that still import weekly bucketing helpers */
export function bucketByWeek(
  rangeKeys: string[],
  byDay: Record<string, number>,
): PracticeDayPoint[] {
  const weeks: PracticeDayPoint[] = []
  for (let i = 0; i < rangeKeys.length; i += 7) {
    const slice = rangeKeys.slice(i, i + 7)
    const ms = sumPracticeMs(byDay, slice)
    const start = slice[0]!
    const end = slice[slice.length - 1]!
    weeks.push({
      dateKey: start,
      endDateKey: end,
      ms,
      label: formatDayLabel(start),
      weekday: dateKeyWeekday(start),
      bucket: 'week',
    })
  }
  return weeks
}

export function calendarRangeHint(range: StatsRange): string {
  if (range === 'week') return 'Last 7 days — brighter green means more minutes.'
  if (range === 'month') return 'Last 30 days — brighter green means more minutes.'
  if (range === 'year') return 'Last 365 days — scroll sideways if needed. Brighter green means more minutes.'
  return 'Every day with history — brighter green means more minutes.'
}

/**
 * GitHub-style month labels above heatmap week columns.
 * Label the week that contains the 1st; skip if previous label was under 2 weeks away.
 * If the range starts mid-week / mid-month, still label the first in-range column.
 */
export function heatmapMonthLabels(weeks: HeatmapCell[][]): string[] {
  const labels = weeks.map(() => '')
  if (!weeks.length) return labels

  let lastLabeled = -99
  weeks.forEach((week, wi) => {
    // Only the 1st that is actually in the selected range (ignore Sunday pad cells).
    const day1 = week.find((c) => c.inRange && Number(c.dateKey.slice(8, 10)) === 1)
    if (!day1) return
    if (wi - lastLabeled < 2) return
    labels[wi] = formatMonthLabel(day1.dateKey)
    lastLabeled = wi
  })

  const firstWeekIdx = weeks.findIndex((w) => w.some((c) => c.inRange))
  if (firstWeekIdx >= 0 && !labels[firstWeekIdx]) {
    const cell = weeks[firstWeekIdx]!.find((c) => c.inRange)!
    labels[firstWeekIdx] = formatMonthLabel(cell.dateKey)
    // Avoid back-to-back duplicate month names when the 1st falls in the next column.
    if (labels[firstWeekIdx + 1] === labels[firstWeekIdx]) {
      labels[firstWeekIdx + 1] = ''
      lastLabeled = firstWeekIdx
    }
  }

  return labels
}
