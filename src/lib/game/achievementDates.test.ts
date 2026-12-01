import { describe, expect, it } from 'vitest'
import {
  ACHIEVEMENTS,
  evaluateAchievements,
  everyUnlockedHasDate,
} from './achievements'
import { defaultProgress } from './progress'

describe('trophy unlock dates', () => {
  it('backfills missing unlock dates for already-unlocked trophies', () => {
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

    const { progress } = evaluateAchievements(p, { now: '2026-11-30T18:00:00.000Z' })

    for (const id of [
      'octave-ironclad',
      'octave-free-run',
      'phrase-singer',
      'key-hopper',
      'daily-diver',
    ]) {
      expect(progress.achievements[id]).toBe(true)
      expect(progress.achievementUnlockedAt[id]).toBe('2026-11-30T18:00:00.000Z')
    }
    expect(everyUnlockedHasDate(progress)).toBe(true)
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
