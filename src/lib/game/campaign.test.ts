import { describe, expect, it } from 'vitest'
import {
  CAMPAIGN_LEVELS,
  getLevel,
  isLevelUnlocked,
  nextUnlockAfter,
} from './campaign'
import { levelFromXp, rankFromXp, xpProgressInLevel } from './ranks'
import { applyXp, defaultProgress, recordLevelStars } from './progress'
import { buildDailyRun, hashSeed, updateDailyStreak, utcDateKey } from './daily'
import { evaluateAchievements } from './achievements'

describe('campaign progression', () => {
  it('defines 10 progressive levels', () => {
    expect(CAMPAIGN_LEVELS).toHaveLength(10)
    expect(getLevel(4)?.distractor).toBe(true)
    expect(getLevel(8)?.phraseLength).toBe(6)
    expect(getLevel(9)?.chromatic).toBe(true)
  })

  it('unlocks level 1 by default and next after stars', () => {
    expect(isLevelUnlocked(1, [], false)).toBe(true)
    expect(isLevelUnlocked(2, [1], false)).toBe(false)
    expect(isLevelUnlocked(2, [1, 2], false)).toBe(true)
    expect(isLevelUnlocked(10, [], true)).toBe(true)
    expect(nextUnlockAfter(3, 1)).toBe(4)
    expect(nextUnlockAfter(10, 3)).toBeNull()
  })

  it('records best stars and unlocks the next stage', () => {
    let p = defaultProgress()
    p = recordLevelStars(p, 1, 2)
    expect(p.levelStars['1']).toBe(2)
    expect(p.unlockedLevels).toContain(2)
    p = recordLevelStars(p, 1, 1)
    expect(p.levelStars['1']).toBe(2) // keep best
  })

  it('starts a brand-new player at LVL 1 Warmup Novice with a clean slate', () => {
    const p = defaultProgress()
    expect(p.xp).toBe(0)
    expect(p.level).toBe(1)
    expect(p.rankId).toBe('warmup')
    expect(rankFromXp(p.xp).title).toBe('Warmup Novice')
    expect(p.unlockAll).toBe(false)
    expect(p.unlockedLevels).toEqual([1])
    expect(Object.keys(p.achievements)).toHaveLength(0)
    expect(Object.keys(p.levelStars)).toHaveLength(0)
    expect(p.totalLocks).toBe(0)
  })
})

describe('XP & ranks', () => {
  it('levels and ranks from XP', () => {
    expect(levelFromXp(0)).toBe(1)
    expect(levelFromXp(100)).toBe(2)
    expect(rankFromXp(0).title).toBe('Warmup Novice')
    expect(rankFromXp(2000).title).toMatch(/Pillar|Captain|Anchor|Reader/)
    const prog = xpProgressInLevel(120)
    expect(prog.level).toBe(2)
    expect(prog.ratio).toBeGreaterThan(0)
    expect(applyXp(defaultProgress(), 100).level).toBe(2)
  })
})

describe('daily seed', () => {
  it('is deterministic for a given UTC date', () => {
    const a = buildDailyRun('2026-11-30')
    const b = buildDailyRun('2026-11-30')
    expect(a.seed).toBe(b.seed)
    expect(a.cards).toEqual(b.cards)
    expect(a.cards).toHaveLength(7)
    expect(hashSeed('x')).toBe(hashSeed('x'))
    expect(hashSeed('x')).not.toBe(hashSeed('y'))
  })

  it('tracks daily streaks across consecutive UTC days', () => {
    expect(updateDailyStreak(null, '2026-11-30', 0)).toBe(1)
    expect(updateDailyStreak('2026-11-29', '2026-11-30', 3)).toBe(4)
    expect(updateDailyStreak('2026-11-28', '2026-11-30', 3)).toBe(1)
    expect(updateDailyStreak('2026-11-30', '2026-11-30', 5)).toBe(5)
    expect(utcDateKey(new Date('2026-11-30T12:00:00Z'))).toBe('2026-11-30')
  })
})

describe('achievements', () => {
  it('unlocks first lock and lightning ear', () => {
    let p = defaultProgress()
    p = { ...p, totalLocks: 1, cleanLocks: 1, fastestLockMs: 900 }
    const { unlocked, progress } = evaluateAchievements(p, {
      lastResult: {
        outcome: 'virtuoso',
        tier: 'virtuoso',
        xp: 100,
        lockMs: 900,
        octaveSlip: false,
        assisted: false,
        comboAfter: 1,
      },
      now: '2026-11-30T12:00:00.000Z',
    })
    expect(unlocked).toContain('first-lock')
    expect(unlocked).toContain('lightning-ear')
    expect(unlocked).toContain('virtuoso-spark')
    expect(progress.achievementUnlockedAt['first-lock']).toBe('2026-11-30T12:00:00.000Z')
  })

  it('fresh profile completing a run unlocks First Lock and next level', async () => {
    const { progressAfterFreshRun } = await import('./achievements')
    const { createRun, scoreCard } = await import('./scoring')
    let run = createRun({ mode: 'campaign', levelId: 1, seed: 't', cardCount: 5 })
    for (let i = 0; i < 5; i++) {
      run = scoreCard(run, { lockMs: 1000, assisted: false, octaveSlip: false }).run
    }
    const { progress, unlocked } = progressAfterFreshRun(run.results, { levelId: 1 })
    expect(unlocked).toContain('first-lock')
    expect(progress.achievements['first-lock']).toBe(true)
    expect(progress.totalLocks).toBe(5)
    expect(progress.unlockedLevels).toContain(2)
    expect(progress.levelStars['1']).toBeGreaterThanOrEqual(1)
  })
})
