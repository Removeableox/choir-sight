import type { PartId } from '../music/types'
import { levelFromXp, rankFromXp } from './ranks'
import {
  emptyPracticeByCategory,
  normalizePracticeByCategory,
  reconcileUncategorized,
} from './practiceCategories'
import {
  DEFAULT_GOAL_MINUTES,
  localDateKey,
  reconcileGoalStreak,
} from './practiceTime'
import type { CardResult, PlayerProgress } from './types'

export const STORAGE_KEY = 'choir-sight-progress-v1'

export function defaultProgress(preferredPart: PartId = 'soprano'): PlayerProgress {
  return {
    xp: 0,
    level: 1,
    rankId: 'warmup',
    unlockedLevels: [1],
    levelStars: {},
    achievements: {},
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 0,
    lastDailyDate: null,
    todayBestScore: 0,
    todayBestStars: 0,
    totalLocks: 0,
    cleanLocks: 0,
    fastestLockMs: null,
    distractorThreeStars: false,
    phraseCompletes: 0,
    keysPlayed: [],
    dailyCompletes: 0,
    unlockAll: false,
    preferredPart,
    onboardingComplete: false,
    userRangeMinMidi: null,
    userRangeMaxMidi: null,
    dailyGoalMinutes: DEFAULT_GOAL_MINUTES,
    practiceByDay: {},
    practiceMsAllTime: 0,
    lastSessionPracticeMs: 0,
    goalStreakNoticeSeen: false,
    longestGoalStreak: 0,
    practiceByCategory: emptyPracticeByCategory(),
    practiceCategoryByDay: {},
    bestCombo: 0,
    partsPlayed: [],
    cleanRuns: 0,
    octaveCleanRuns: 0,
  }
}

/** True when localStorage already holds singer progress (guest or seeded). */
export function hasStoredProgress(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return false
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>
    return (
      typeof parsed === 'object' &&
      parsed != null &&
      (parsed.onboardingComplete === true ||
        (typeof parsed.xp === 'number' && parsed.xp > 0) ||
        (typeof parsed.totalLocks === 'number' && parsed.totalLocks > 0) ||
        (Array.isArray(parsed.unlockedLevels) && parsed.unlockedLevels.length > 1))
    )
  } catch {
    return false
  }
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultProgress()
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>
    const base = defaultProgress()
    const merged: PlayerProgress = {
      ...base,
      ...parsed,
      achievements: { ...(parsed.achievements ?? {}) },
      achievementUnlockedAt: { ...(parsed.achievementUnlockedAt ?? {}) },
      achievementProgress: { ...(parsed.achievementProgress ?? {}) },
      unlockedLevels: parsed.unlockedLevels?.length ? parsed.unlockedLevels : [1],
      levelStars: { ...(parsed.levelStars ?? {}) },
      keysPlayed: [...(parsed.keysPlayed ?? [])],
      practiceByDay: { ...(parsed.practiceByDay ?? {}) },
      partsPlayed: [...(parsed.partsPlayed ?? [])],
      dailyGoalMinutes:
        typeof parsed.dailyGoalMinutes === 'number' && parsed.dailyGoalMinutes > 0
          ? parsed.dailyGoalMinutes
          : DEFAULT_GOAL_MINUTES,
      practiceMsAllTime:
        typeof parsed.practiceMsAllTime === 'number' ? parsed.practiceMsAllTime : 0,
      lastSessionPracticeMs:
        typeof parsed.lastSessionPracticeMs === 'number'
          ? parsed.lastSessionPracticeMs
          : 0,
      goalStreakNoticeSeen: Boolean(parsed.goalStreakNoticeSeen),
      longestGoalStreak:
        typeof parsed.longestGoalStreak === 'number'
          ? parsed.longestGoalStreak
          : typeof parsed.dailyStreak === 'number'
            ? parsed.dailyStreak
            : 0,
      practiceByCategory: reconcileUncategorized(
        normalizePracticeByCategory(parsed.practiceByCategory),
        typeof parsed.practiceMsAllTime === 'number' ? parsed.practiceMsAllTime : 0,
      ),
      practiceCategoryByDay: { ...(parsed.practiceCategoryByDay ?? {}) },
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
      cleanRuns: typeof parsed.cleanRuns === 'number' ? parsed.cleanRuns : 0,
      octaveCleanRuns:
        typeof parsed.octaveCleanRuns === 'number' ? parsed.octaveCleanRuns : 0,
      // Pre-Round-9 saves omit this flag — don't force welcome again.
      // Never silently re-onboard when localStorage already has practice progress
      // (offline / partial shell must not send a guest or seeded singer to Welcome).
      onboardingComplete: (() => {
        if (typeof parsed.onboardingComplete !== 'boolean') return true
        if (parsed.onboardingComplete) return true
        const practiced =
          (typeof parsed.totalLocks === 'number' && parsed.totalLocks > 0) ||
          (typeof parsed.xp === 'number' && parsed.xp > 0)
        return practiced ? true : false
      })(),
      userRangeMinMidi:
        typeof parsed.userRangeMinMidi === 'number' ? parsed.userRangeMinMidi : null,
      userRangeMaxMidi:
        typeof parsed.userRangeMaxMidi === 'number' ? parsed.userRangeMaxMidi : null,
    }
    const today = localDateKey()
    merged.dailyStreak = reconcileGoalStreak(
      merged.dailyStreak,
      merged.lastDailyDate,
      today,
    )
    return merged
  } catch {
    return defaultProgress()
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    /* ignore quota */
  }
}

export function applyXp(progress: PlayerProgress, xpGain: number): PlayerProgress {
  const xp = progress.xp + Math.max(0, xpGain)
  const level = levelFromXp(xp)
  const rank = rankFromXp(xp)
  return { ...progress, xp, level, rankId: rank.id }
}

export function recordLevelStars(
  progress: PlayerProgress,
  levelId: number,
  stars: 0 | 1 | 2 | 3,
): PlayerProgress {
  const key = String(levelId)
  const prev = progress.levelStars[key] ?? 0
  const best = Math.max(prev, stars) as 0 | 1 | 2 | 3
  const unlockedLevels = new Set(progress.unlockedLevels)
  unlockedLevels.add(1)
  unlockedLevels.add(levelId)
  if (stars >= 1 && levelId < 10) unlockedLevels.add(levelId + 1)
  return {
    ...progress,
    levelStars: { ...progress.levelStars, [key]: best },
    unlockedLevels: [...unlockedLevels].sort((a, b) => a - b),
  }
}

export function trackKeyPlayed(progress: PlayerProgress, keyId: string): PlayerProgress {
  if (keyId === 'random') return progress
  if (progress.keysPlayed.includes(keyId)) return progress
  return { ...progress, keysPlayed: [...progress.keysPlayed, keyId] }
}

export function trackPartPlayed(progress: PlayerProgress, part: PartId): PlayerProgress {
  if (progress.partsPlayed.includes(part)) return progress
  return { ...progress, partsPlayed: [...progress.partsPlayed, part] }
}

/** Fold a finished run's card results into lifetime lock counters (for demos / catch-up). */
export function ingestCardResults(
  progress: PlayerProgress,
  results: CardResult[],
): PlayerProgress {
  let next = { ...progress }
  for (const r of results) {
    if (r.outcome === 'skipped') continue
    next = {
      ...next,
      totalLocks: next.totalLocks + 1,
      cleanLocks:
        !r.octaveSlip && !r.assisted ? next.cleanLocks + 1 : next.cleanLocks,
      fastestLockMs:
        r.lockMs === null
          ? next.fastestLockMs
          : next.fastestLockMs === null
            ? r.lockMs
            : Math.min(next.fastestLockMs, r.lockMs),
      bestCombo: Math.max(next.bestCombo, r.comboAfter),
    }
  }
  return next
}
