import { describe, expect, it } from 'vitest'
import { progressToRow, rowToProgress } from '../supabase/progressApi'
import { defaultProgress } from '../game/progress'
import {
  emptyMastery,
  stripPracticeSync,
  topWeakSpots,
} from './engine'
import type { MasteryState, PracticeSyncBlob } from './types'

function pollutedMastery(): MasteryState {
  const practiceSync: PracticeSyncBlob = {
    dailyGoalMinutes: 15,
    practiceByDay: { '2026-11-30': 120_000 },
    practiceMsAllTime: 120_000,
    lastSessionPracticeMs: 30_000,
    goalStreakNoticeSeen: true,
    bestCombo: 2,
    partsPlayed: ['alto'],
    cleanRuns: 1,
    octaveCleanRuns: 1,
  }
  return {
    ...emptyMastery(),
    byPitch: {
      'alto:60': {
        part: 'alto',
        midi: 60,
        attempts: 4,
        hits: 2,
        slips: 2,
        sumLockMs: 4000,
        lastTs: Date.now(),
        mastery: 0.3,
      },
    },
    practiceSync,
  } as MasteryState
}

describe('practiceSync never pollutes mastery UI', () => {
  it('stripPracticeSync removes practiceSync', () => {
    const dirty = pollutedMastery()
    expect(dirty.practiceSync).toBeTruthy()
    const clean = stripPracticeSync(dirty)
    expect(clean.practiceSync).toBeUndefined()
    expect(Object.keys(clean)).toEqual(['byPitch', 'byKey', 'byZone', 'byInterval'])
  })

  it('topWeakSpots ignores practiceSync and only returns pitch cells', () => {
    const spots = topWeakSpots(pollutedMastery(), 8)
    expect(spots.every((s) => s.kind === 'pitch')).toBe(true)
    expect(spots.some((s) => String(s.id).includes('practice'))).toBe(false)
    expect(spots.some((s) => s.headline?.toLowerCase().includes('practice'))).toBe(false)
  })

  it('heatmap-style pitch iteration never sees practiceSync as a cell', () => {
    const clean = stripPracticeSync(pollutedMastery())
    for (const [key, cell] of Object.entries(clean.byPitch)) {
      expect(key).toMatch(/^(soprano|alto|tenor|bass):\d+$/)
      expect(cell).toHaveProperty('midi')
      expect(cell).toHaveProperty('part')
      expect(key).not.toBe('practiceSync')
    }
    expect(Object.keys(clean.byKey)).not.toContain('practiceSync')
    expect(Object.keys(clean.byZone)).not.toContain('practiceSync')
  })

  it('cloud round-trip packs practiceSync then strips it from mastery on read', () => {
    const progress = {
      ...defaultProgress('alto'),
      dailyGoalMinutes: 15,
      practiceByDay: { '2026-11-30': 180_000 },
      practiceMsAllTime: 180_000,
      lastSessionPracticeMs: 45_000,
      goalStreakNoticeSeen: true,
    }
    const row = progressToRow('user-1', progress, pollutedMastery())
    expect((row.mastery as MasteryState).practiceSync?.dailyGoalMinutes).toBe(15)
    expect((row.mastery as MasteryState).practiceSync?.practiceMsAllTime).toBe(180_000)

    const restored = rowToProgress(row as unknown as Record<string, unknown>)
    expect(restored.progress.dailyGoalMinutes).toBe(15)
    expect(restored.progress.practiceMsAllTime).toBe(180_000)
    expect(restored.mastery.practiceSync).toBeUndefined()
    expect(Object.keys(restored.mastery)).toEqual(['byPitch', 'byKey', 'byZone', 'byInterval'])
  })
})
