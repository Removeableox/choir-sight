import { describe, expect, it } from 'vitest'
import {
  emptyPracticeByCategory,
  playModeToCategory,
  reconcileUncategorized,
} from './practiceCategories'
import { addLocalDays, applyPracticeChunk, localDateKey } from './practiceTime'
import {
  buildBarSeries,
  buildHeatmapWeeks,
  buildPracticeStats,
  bucketByMonth,
  consecutiveStreaksFromDays,
  formatMonthYearLabel,
  heatmapMonthLabels,
  heatLevel,
  rangeDateKeys,
} from './practiceStats'
import { formatPracticeAverage, formatPracticeDuration } from './practiceTime'

describe('practice category attribution', () => {
  it('maps play modes to categories and leaves unknown as other', () => {
    expect(playModeToCategory('daily')).toBe('daily')
    expect(playModeToCategory('campaign')).toBe('campaign')
    expect(playModeToCategory('free')).toBe('free')
    expect(playModeToCategory('weakspots')).toBe('weakspots')
    expect(playModeToCategory('clef')).toBe('other')
    expect(playModeToCategory(null)).toBe('other')
  })

  it('attributes new chunks to the active mode without inventing history splits', () => {
    const today = '2026-11-30'
    let state = {
      practiceByDay: {} as Record<string, number>,
      practiceMsAllTime: 0,
      lastSessionPracticeMs: 0,
      dailyGoalMinutes: 10,
      dailyStreak: 0,
      lastDailyDate: null as string | null,
      practiceByCategory: emptyPracticeByCategory(),
      practiceCategoryByDay: {},
    }

    let out = applyPracticeChunk(state, 120_000, today, 'daily')
    expect(out.practiceByCategory.daily).toBe(120_000)
    expect(out.practiceCategoryByDay[today]?.daily).toBe(120_000)
    expect(out.practiceByDay[today]).toBe(120_000)

    state = {
      ...state,
      practiceByDay: out.practiceByDay,
      practiceMsAllTime: out.practiceMsAllTime,
      lastSessionPracticeMs: out.lastSessionPracticeMs,
      practiceByCategory: out.practiceByCategory,
      practiceCategoryByDay: out.practiceCategoryByDay,
      dailyStreak: out.dailyStreak,
      lastDailyDate: out.lastDailyDate,
    }
    out = applyPracticeChunk(state, 60_000, today, 'free')
    expect(out.practiceByCategory.daily).toBe(120_000)
    expect(out.practiceByCategory.free).toBe(60_000)
    expect(out.practiceByDay[today]).toBe(180_000)
  })

  it('parks pre-category history in Earlier practice only', () => {
    const by = reconcileUncategorized(
      { ...emptyPracticeByCategory(), daily: 50_000 },
      200_000,
    )
    expect(by.daily).toBe(50_000)
    expect(by.other).toBe(150_000)
    expect(by.campaign).toBe(0)
  })
})

describe('local-day bucketing & averages', () => {
  it('uses local calendar day keys for week range', () => {
    const today = '2026-11-30'
    const keys = rangeDateKeys('week', today)
    expect(keys).toHaveLength(7)
    expect(keys[0]).toBe('2026-11-24')
    expect(keys[6]).toBe(today)
    expect(keys.every((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))).toBe(true)
  })

  it('builds averages, best day, and streaks from practiceByDay', () => {
    const today = '2026-11-30'
    const byDay: Record<string, number> = {
      '2026-11-28': 600_000,
      '2026-11-29': 300_000,
      '2026-11-30': 900_000,
    }
    const summary = buildPracticeStats({
      practiceByDay: byDay,
      practiceMsAllTime: 1_800_000,
      practiceByCategory: {
        ...emptyPracticeByCategory(),
        daily: 900_000,
        free: 600_000,
        campaign: 300_000,
      },
      practiceCategoryByDay: {
        '2026-11-28': { free: 600_000 },
        '2026-11-29': { campaign: 300_000 },
        '2026-11-30': { daily: 900_000 },
      },
      dailyGoalMinutes: 10,
      dailyStreak: 3,
      longestGoalStreak: 5,
      range: 'week',
      today,
    })

    expect(summary.rangeTotalMs).toBe(1_800_000)
    expect(summary.daysWithPractice).toBe(3)
    expect(summary.avgPerActiveDayMs).toBe(600_000)
    expect(summary.bestDay?.dateKey).toBe('2026-11-30')
    expect(summary.bestDay?.ms).toBe(900_000)
    expect(summary.currentGoalStreak).toBe(3)
    expect(summary.longestGoalStreak).toBeGreaterThanOrEqual(5)
    expect(summary.barSeries).toHaveLength(7)
    expect(summary.categories.find((c) => c.id === 'daily')?.ms).toBe(900_000)
    expect(summary.topCategory?.id).toBe('daily')
  })

  it('does not invent category splits for days without category maps', () => {
    const today = '2026-11-30'
    const summary = buildPracticeStats({
      practiceByDay: { '2026-11-30': 400_000 },
      practiceMsAllTime: 400_000,
      practiceByCategory: emptyPracticeByCategory(),
      practiceCategoryByDay: {},
      dailyGoalMinutes: 10,
      dailyStreak: 1,
      range: 'week',
      today,
    })
    const other = summary.categories.find((c) => c.id === 'other')
    expect(other?.ms).toBe(400_000)
    expect(summary.categories.filter((c) => c.id !== 'other' && c.ms > 0)).toHaveLength(0)
  })
})

describe('heatmap', () => {
  it('maps intensity levels and pads weeks for calendar layout', () => {
    expect(heatLevel(0, 100)).toBe(0)
    expect(heatLevel(10, 100)).toBe(1)
    expect(heatLevel(90, 100)).toBe(4)

    const today = '2026-11-30'
    const keys = rangeDateKeys('month', today)
    const byDay: Record<string, number> = {}
    for (const k of keys) byDay[k] = k.endsWith('30') ? 600_000 : 0
    const summary = buildPracticeStats({
      practiceByDay: byDay,
      practiceMsAllTime: 600_000,
      dailyGoalMinutes: 10,
      dailyStreak: 1,
      range: 'month',
      today,
    })
    expect(summary.heatmap).toHaveLength(30)
    expect(summary.heatmap.some((c) => c.level > 0)).toBe(true)
    const weeks = buildHeatmapWeeks(summary.heatmap)
    expect(weeks.length).toBeGreaterThan(3)
    expect(weeks.every((w) => w.length === 7)).toBe(true)
  })

  it('computes consecutive practice-day streaks on local days', () => {
    const today = '2026-11-30'
    const set = new Set([
      addLocalDays(today, -2),
      addLocalDays(today, -1),
      today,
    ])
    expect(consecutiveStreaksFromDays(set, today)).toEqual({ current: 3, longest: 3 })
    expect(consecutiveStreaksFromDays(new Set([addLocalDays(today, -3)]), today)).toEqual({
      current: 0,
      longest: 1,
    })
  })
})

describe('localDateKey sanity for stats', () => {
  it('never exposes a timezone string in date keys', () => {
    const key = localDateKey(new Date('2026-11-30T19:20:00-05:00'))
    expect(key).toBe('2026-11-30')
    expect(key).not.toMatch(/America|Toronto|UTC/i)
  })
})

describe('practice bar aggregation', () => {
  it('keeps week as 7 daily weekday bars', () => {
    const today = '2026-11-30'
    const keys = rangeDateKeys('week', today)
    const series = buildBarSeries('week', keys, { [today]: 120_000 })
    expect(series).toHaveLength(7)
    expect(series.every((b) => b.bucket === 'day')).toBe(true)
    expect(series.map((b) => b.label)).toEqual(['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'])
  })

  it('uses sparse day labels for month so text does not smear', () => {
    const today = '2026-12-01'
    const keys = rangeDateKeys('month', today)
    const series = buildBarSeries('month', keys, {})
    expect(series).toHaveLength(30)
    const labeled = series.filter((b) => b.label)
    expect(labeled.length).toBeGreaterThan(4)
    expect(labeled.length).toBeLessThan(20)
    expect(labeled.some((b) => /[A-Za-z]/.test(b.label))).toBe(true)
    // "30" must not sit beside "Dec 1" (was reading as "30De" on phone)
    const dec1 = series.findIndex((b) => b.dateKey === '2026-12-01')
    expect(dec1).toBeGreaterThan(0)
    expect(series[dec1]!.label).toBe('Dec')
    expect(series[dec1 - 1]!.label).toBe('')
    expect(series.reduce((s, b) => s + b.ms, 0)).toBe(0)
  })

  it('aggregates year to one bar per calendar month with Dec \'25 style labels', () => {
    expect(formatMonthYearLabel('2025-12-01')).toBe("Dec '25")
    expect(formatMonthYearLabel('2026-01-15')).toBe("Jan '26")
    const today = '2026-12-01'
    const keys = rangeDateKeys('year', today)
    const byDay: Record<string, number> = {}
    for (const k of keys) {
      if (k.endsWith('-15')) byDay[k] = 600_000
    }
    const series = buildBarSeries('year', keys, byDay)
    expect(series.length).toBeGreaterThanOrEqual(12)
    expect(series.length).toBeLessThanOrEqual(13)
    expect(series.every((b) => b.bucket === 'month')).toBe(true)
    expect(series.every((b) => /^[A-Z][a-z]{2} '\d{2}$/.test(b.label))).toBe(true)
    expect(new Set(series.map((b) => b.label)).size).toBe(series.length)
    expect(series.reduce((s, b) => s + b.ms, 0)).toBe(Object.values(byDay).reduce((a, b) => a + b, 0))
  })

  it('adds non-colliding month names above year heatmap columns', () => {
    const today = '2026-12-01'
    const keys = rangeDateKeys('year', today)
    const summary = buildPracticeStats({
      practiceByDay: { [today]: 60_000 },
      practiceMsAllTime: 60_000,
      dailyGoalMinutes: 10,
      dailyStreak: 1,
      range: 'year',
      today,
    })
    const labels = heatmapMonthLabels(summary.heatmapWeeks)
    expect(labels).toHaveLength(summary.heatmapWeeks.length)
    const named = labels.filter(Boolean)
    expect(named.length).toBeGreaterThan(8)
    expect(named.every((l) => /^[A-Z][a-z]{2}$/.test(l))).toBe(true)
    // No two labels on adjacent weeks
    for (let i = 1; i < labels.length; i++) {
      if (labels[i] && labels[i - 1]) expect.fail(`adjacent month labels at ${i - 1}/${i}`)
    }
    void keys
  })

  it('labels the first in-range All column when history starts mid-week', () => {
    const today = '2026-12-01'
    // Wednesday start → Sunday pad before it
    const first = '2026-01-07'
    const byDay: Record<string, number> = { [first]: 120_000, [today]: 60_000 }
    const summary = buildPracticeStats({
      practiceByDay: byDay,
      practiceMsAllTime: 180_000,
      dailyGoalMinutes: 10,
      dailyStreak: 1,
      range: 'all',
      today,
    })
    const labels = heatmapMonthLabels(summary.heatmapWeeks)
    const firstWeekIdx = summary.heatmapWeeks.findIndex((w) => w.some((c) => c.inRange))
    expect(firstWeekIdx).toBeGreaterThanOrEqual(0)
    expect(labels[firstWeekIdx]).toBe('Jan')
  })

  it('formats totals without seconds; averages keep unpadded seconds', () => {
    expect(formatPracticeDuration(37 * 60_000)).toBe('37m')
    expect(formatPracticeDuration(46 * 60_000)).toBe('46m')
    expect(formatPracticeDuration(5 * 3600_000 + 31 * 60_000)).toBe('5h 31m')
    expect(formatPracticeDuration(90_000)).toBe('1m')
    expect(formatPracticeDuration(33 * 60_000 + 3_000)).toBe('33m')
    expect(formatPracticeDuration(0)).toBe('0m')
    expect(formatPracticeDuration(3_000)).toBe('3s')
    expect(formatPracticeAverage(11 * 60_000 + 1_000)).toBe('11m 1s')
    expect(formatPracticeAverage(9 * 60_000 + 15_000)).toBe('9m 15s')
    expect(formatPracticeAverage(10 * 60_000 + 4_000)).toBe('10m 4s')
    expect(formatPracticeAverage(37 * 60_000)).toBe('37m')
  })

  it('All with long history buckets by month and preserves totals', () => {
    const today = '2026-11-30'
    const keys = rangeDateKeys('year', today) // 365 keys stands in for a long All
    const byDay: Record<string, number> = { [today]: 900_000, '2026-06-01': 300_000 }
    const months = bucketByMonth(keys, byDay)
    expect(months.some((m) => m.label === "Nov '26")).toBe(true)
    expect(months.some((m) => m.label === "Jun '26")).toBe(true)
    expect(months.reduce((s, b) => s + b.ms, 0)).toBe(1_200_000)
  })

  it('year category totals still sum to the range total', () => {
    const today = '2026-11-30'
    const keys = rangeDateKeys('year', today)
    const byDay: Record<string, number> = {}
    const catByDay: Record<string, Partial<ReturnType<typeof emptyPracticeByCategory>>> = {}
    let total = 0
    for (let i = 0; i < keys.length; i += 30) {
      const k = keys[i]!
      byDay[k] = 600_000
      catByDay[k] = { daily: 600_000 }
      total += 600_000
    }
    const summary = buildPracticeStats({
      practiceByDay: byDay,
      practiceMsAllTime: total,
      practiceByCategory: { ...emptyPracticeByCategory(), daily: total },
      practiceCategoryByDay: catByDay,
      dailyGoalMinutes: 10,
      dailyStreak: 1,
      range: 'year',
      today,
    })
    expect(summary.barSeries[0]?.bucket).toBe('month')
    expect(summary.rangeTotalMs).toBe(total)
    expect(summary.categories.reduce((s, c) => s + c.ms, 0)).toBe(total)
  })
})
