import { describe, expect, it } from 'vitest'
import {
  ACHIEVEMENTS,
  evaluateAchievements,
  everyUnlockedHasDate,
} from './achievements'
import { formatUnlockDate, unlockIsoFromAppDay } from './appDay'
import { defaultProgress } from './progress'

describe('trophy unlock dates', () => {
  it('backfills missing unlock dates on the America/Toronto calendar day', () => {
    let p = defaultProgress()
    p = {
      ...p,
      cleanLocks: 10,
      phraseCompletes: 5,
      keysPlayed: ['C', 'G', 'D', 'F', 'Am', 'Em'],
      dailyCompletes: 3,
      octaveCleanRuns: 1,
      achievements: {
        'octave-ironclad': true,
        'true-pitch': true, // wrong id on purpose — real id is octave-free-run
        'phrase-singer': true,
        'key-hopper': true,
        'daily-diver': true,
        'octave-free-run': true,
      },
      achievementUnlockedAt: {
        // Intentionally omit dates for the gold-styled trophies that looked broken
      },
    }

    // 1:00 PM Eastern on Nov 30 — Toronto day, not UTC-only stamp
    const { progress } = evaluateAchievements(p, { now: '2026-11-30T18:00:00.000Z' })

    for (const id of [
      'octave-ironclad',
      'octave-free-run',
      'phrase-singer',
      'key-hopper',
      'daily-diver',
    ]) {
      expect(progress.achievements[id]).toBe(true)
      expect(progress.achievementUnlockedAt[id]).toBe(unlockIsoFromAppDay('2026-11-30'))
    }
    expect(everyUnlockedHasDate(progress)).toBe(true)
  })

  it('rewrites UTC-evening backfills onto Toronto day without touching same-day history', () => {
    let p = defaultProgress()
    p = {
      ...p,
      totalLocks: 1,
      cleanLocks: 10,
      phraseCompletes: 5,
      keysPlayed: ['C', 'G', 'D', 'F', 'Am', 'Em'],
      dailyCompletes: 3,
      octaveCleanRuns: 1,
      achievements: {
        'first-lock': true,
        'clean-debut': true,
        'octave-ironclad': true,
        'octave-free-run': true,
        'lightning-ear': true,
        'virtuoso-spark': true,
        'phrase-singer': true,
        'key-hopper': true,
        'daily-diver': true,
      },
      achievementUnlockedAt: {
        // Real unlock earlier in the day — UTC date matches Toronto
        'first-lock': '2026-11-20T16:00:00.000Z',
        // Backfilled ~7:18 PM Toronto Nov 30 → ISO date rolled to Dec 1 UTC
        'clean-debut': '2026-12-01T00:18:00.000Z',
        'octave-ironclad': '2026-12-01T00:18:00.000Z',
        'octave-free-run': '2026-12-01T00:18:00.000Z',
        'lightning-ear': '2026-12-01T00:18:00.000Z',
        'virtuoso-spark': '2026-12-01T00:18:00.000Z',
        'phrase-singer': '2026-12-01T00:18:00.000Z',
        'key-hopper': '2026-12-01T00:18:00.000Z',
        'daily-diver': '2026-12-01T00:18:00.000Z',
      },
    }

    const { progress } = evaluateAchievements(p, {
      now: '2026-11-30T19:20:00-05:00',
    })

    expect(progress.achievementUnlockedAt['first-lock']).toBe('2026-11-20T16:00:00.000Z')
    expect(formatUnlockDate(progress.achievementUnlockedAt['first-lock'])).toBe(
      'Nov 20, 2026',
    )
    for (const id of [
      'clean-debut',
      'octave-ironclad',
      'octave-free-run',
      'lightning-ear',
      'virtuoso-spark',
      'phrase-singer',
      'key-hopper',
      'daily-diver',
    ]) {
      expect(progress.achievementUnlockedAt[id]).toBe(unlockIsoFromAppDay('2026-11-30'))
      expect(formatUnlockDate(progress.achievementUnlockedAt[id])).toBe('Nov 30, 2026')
    }
  })

  it("frozen 2026-11-30T19:20-05:00 newly unlocked trophy displays 'Unlocked Nov 30, 2026'", () => {
    let p = defaultProgress()
    p = { ...p, totalLocks: 0, achievements: {}, achievementUnlockedAt: {} }

    const frozen = '2026-11-30T19:20:00-05:00'
    const { progress, unlocked } = evaluateAchievements(
      { ...p, totalLocks: 1 },
      { now: frozen },
    )

    expect(unlocked).toContain('first-lock')
    expect(progress.achievementUnlockedAt['first-lock']).toBe(
      unlockIsoFromAppDay('2026-11-30'),
    )
    expect(formatUnlockDate(progress.achievementUnlockedAt['first-lock'])).toBe(
      'Nov 30, 2026',
    )
    expect(
      `Unlocked ${formatUnlockDate(progress.achievementUnlockedAt['first-lock'])}`,
    ).toBe('Unlocked Nov 30, 2026')
  })

  it('every defined trophy is either locked or has a date after evaluate', () => {
    let p = defaultProgress()
    p = {
      ...p,
      totalLocks: 50,
      cleanLocks: 12,
      phraseCompletes: 6,
      keysPlayed: ['C', 'G', 'D', 'F', 'Am', 'Em'],
      dailyCompletes: 4,
      bestCombo: 8,
      cleanRuns: 1,
      octaveCleanRuns: 1,
      partsPlayed: ['soprano', 'alto', 'tenor', 'bass'],
      practiceMsAllTime: 30 * 60_000,
      dailyStreak: 3,
      levelStars: { '1': 1, '5': 1 },
      achievements: { 'first-lock': true },
      achievementUnlockedAt: {},
    }
    const { progress } = evaluateAchievements(p, { now: '2026-11-30T12:00:00.000Z' })
    expect(everyUnlockedHasDate(progress)).toBe(true)
    for (const a of ACHIEVEMENTS) {
      if (progress.achievements[a.id]) {
        expect(progress.achievementUnlockedAt[a.id]).toBeTruthy()
      }
    }
  })
})
