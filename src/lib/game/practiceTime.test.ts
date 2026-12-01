import { describe, expect, it } from 'vitest'
import {
  addLocalDays,
  applyPracticeChunk,
  goalMs,
  localDateKey,
  reconcileGoalStreak,
  todayGoalProgress,
  updateGoalStreak,
} from './practiceTime'
import { defaultProgress } from './progress'
import { evaluateAchievements } from './achievements'

describe('practice time & goal streak', () => {
  it('localDateKey returns YYYY-MM-DD', () => {
    const key = localDateKey(new Date('2026-03-15T15:00:00Z'), 'America/Toronto')
    expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('does not count zero/negative chunks', () => {
    const base = {
      practiceByDay: {},
      practiceMsAllTime: 0,
      lastSessionPracticeMs: 0,
      dailyGoalMinutes: 10,
      dailyStreak: 0,
      lastDailyDate: null as string | null,
    }
    const out = applyPracticeChunk(base, 0, '2026-11-30')
    expect(out.todayMs).toBe(0)
    expect(out.goalJustReached).toBe(false)
  })

  it('accumulates today and all-time; reaches goal once', () => {
    const today = '2026-11-30'
    const goal = 5
    let state = {
      practiceByDay: {} as Record<string, number>,
      practiceMsAllTime: 0,
      lastSessionPracticeMs: 0,
      dailyGoalMinutes: goal,
      dailyStreak: 0,
      lastDailyDate: null as string | null,
    }
    const half = goalMs(goal) / 2
    let out = applyPracticeChunk(state, half, today)
    expect(out.goalJustReached).toBe(false)
    expect(out.todayMs).toBe(half)
    state = { ...state, ...out, goalJustReached: undefined } as typeof state

    out = applyPracticeChunk(state, half, today)
    expect(out.goalJustReached).toBe(true)
    expect(out.lastDailyDate).toBe(today)
    expect(out.dailyStreak).toBe(1)

    // Second crossing same day does not re-fire
    state = {
      practiceByDay: out.practiceByDay,
      practiceMsAllTime: out.practiceMsAllTime,
      lastSessionPracticeMs: out.lastSessionPracticeMs,
      dailyGoalMinutes: goal,
      dailyStreak: out.dailyStreak,
      lastDailyDate: out.lastDailyDate,
    }
    out = applyPracticeChunk(state, 60_000, today)
    expect(out.goalJustReached).toBe(false)
    expect(out.dailyStreak).toBe(1)
  })

  it('changing goal mid-day does not break an already-reached day', () => {
    const today = '2026-11-30'
    const state = {
      practiceByDay: { [today]: goalMs(10) },
      practiceMsAllTime: goalMs(10),
      lastSessionPracticeMs: goalMs(10),
      dailyGoalMinutes: 20, // raised after already hitting 10
      dailyStreak: 4,
      lastDailyDate: today,
    }
    const prog = todayGoalProgress(state.practiceByDay, 10, today)
    expect(prog.reached).toBe(true)
    // lastDailyDate already today — streak stays
    expect(updateGoalStreak(today, today, 4)).toBe(4)
    const out = applyPracticeChunk(state, 1000, today)
    expect(out.goalJustReached).toBe(false)
    expect(out.dailyStreak).toBe(4)
  })

  it('preserves migrated streak on first goal hit with null lastDailyDate', () => {
    expect(updateGoalStreak(null, '2026-11-30', 5)).toBe(5)
    expect(updateGoalStreak('2026-11-29', '2026-11-30', 5)).toBe(6)
    expect(updateGoalStreak('2026-11-28', '2026-11-30', 5)).toBe(1)
  })

  it('reconcile zeros streak when last goal day is older than yesterday', () => {
    expect(reconcileGoalStreak(7, '2026-11-30', '2026-11-30')).toBe(7)
    expect(reconcileGoalStreak(7, '2026-11-29', '2026-11-30')).toBe(7)
    expect(reconcileGoalStreak(7, '2026-11-27', '2026-11-30')).toBe(0)
    expect(reconcileGoalStreak(7, null, '2026-11-30')).toBe(7)
  })

  it('midnight boundary: consecutive local days continue the streak', () => {
    const d0 = '2026-11-29'
    const d1 = addLocalDays(d0, 1)
    expect(d1).toBe('2026-11-30')
    expect(updateGoalStreak(d0, d1, 3)).toBe(4)
  })
})

describe('trophy unlocks from practice / streak', () => {
  it('unlocks practice and streak trophies from real progress, not seed data', () => {
    let p = defaultProgress()
    p = {
      ...p,
      practiceMsAllTime: 30 * 60_000,
      dailyStreak: 3,
      totalLocks: 1,
      cleanLocks: 10,
    }
    const { unlocked, progress } = evaluateAchievements(p)
    expect(unlocked).toContain('first-lock')
    expect(unlocked).toContain('octave-ironclad')
    expect(unlocked).toContain('practice-30')
    expect(unlocked).toContain('streak-3')
    expect(progress.achievements['practice-30']).toBe(true)
    expect(progress.achievementProgress['streak-3']).toBe(3)
  })

  it('unlocks part trophies from partsPlayed', () => {
    let p = defaultProgress()
    p = { ...p, partsPlayed: ['soprano', 'alto', 'tenor', 'bass'] }
    const { unlocked } = evaluateAchievements(p)
    expect(unlocked).toContain('part-soprano')
    expect(unlocked).toContain('all-parts')
  })
})
