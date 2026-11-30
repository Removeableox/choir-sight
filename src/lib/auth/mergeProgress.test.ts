import { describe, expect, it } from 'vitest'
import { defaultProgress } from '../game/progress'
import { emptyMastery, recordAttempt } from '../mastery/engine'
import { mergeGuestIntoAccount } from './mergeProgress'

describe('mergeGuestIntoAccount', () => {
  it('takes max XP, best stars, longest streak, and unions trophies', () => {
    const guest = {
      progress: {
        ...defaultProgress('alto'),
        xp: 900,
        level: 5,
        dailyStreak: 4,
        levelStars: { '1': 3 as const, '2': 1 as const },
        achievements: { firstLock: true },
        achievementUnlockedAt: { firstLock: '2026-01-01' },
        unlockedLevels: [1, 2, 3],
        keysPlayed: ['C', 'G'],
        onboardingComplete: true,
      },
      mastery: emptyMastery(),
    }
    const account = {
      progress: {
        ...defaultProgress('bass'),
        xp: 400,
        level: 3,
        dailyStreak: 2,
        levelStars: { '1': 2 as const, '3': 3 as const },
        achievements: { daily: true },
        achievementUnlockedAt: { daily: '2026-02-01' },
        unlockedLevels: [1, 2],
        keysPlayed: ['F'],
        onboardingComplete: false,
      },
      mastery: emptyMastery(),
    }

    const merged = mergeGuestIntoAccount(guest, account)
    expect(merged.progress.xp).toBe(900)
    expect(merged.progress.dailyStreak).toBe(4)
    expect(merged.progress.levelStars['1']).toBe(3)
    expect(merged.progress.levelStars['2']).toBe(1)
    expect(merged.progress.levelStars['3']).toBe(3)
    expect(merged.progress.achievements.firstLock).toBe(true)
    expect(merged.progress.achievements.daily).toBe(true)
    expect(merged.progress.unlockedLevels).toEqual([1, 2, 3])
    expect(merged.progress.keysPlayed.sort()).toEqual(['C', 'F', 'G'])
    expect(merged.progress.onboardingComplete).toBe(true)
    expect(merged.progress.preferredPart).toBe('bass')
  })

  it('merges mastery attempt counts', () => {
    let g = emptyMastery()
    g = recordAttempt(g, {
      part: 'soprano',
      clef: 'treble',
      keyId: 'C',
      midiTarget: 60,
      midiSung: 60,
      octaveError: false,
      centsError: 5,
      timeToLockMs: 900,
      result: 'locked',
      mode: 'free',
      choirOn: false,
      phrasePosition: null,
    })
    let a = emptyMastery()
    a = recordAttempt(a, {
      part: 'soprano',
      clef: 'treble',
      keyId: 'C',
      midiTarget: 60,
      midiSung: 72,
      octaveError: true,
      centsError: 1200,
      timeToLockMs: null,
      result: 'slip',
      mode: 'free',
      choirOn: false,
      phrasePosition: null,
    })
    const merged = mergeGuestIntoAccount(
      { progress: defaultProgress(), mastery: g },
      { progress: defaultProgress(), mastery: a },
    )
    expect(merged.mastery.byPitch['soprano:60']?.attempts).toBe(2)
  })
})
