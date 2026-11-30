import type { PartId } from '../music/types'
import { levelFromXp, rankFromXp } from './ranks'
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
  }
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultProgress()
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>
    return {
      ...defaultProgress(),
      ...parsed,
      achievements: { ...(parsed.achievements ?? {}) },
      achievementUnlockedAt: { ...(parsed.achievementUnlockedAt ?? {}) },
      achievementProgress: { ...(parsed.achievementProgress ?? {}) },
      unlockedLevels: parsed.unlockedLevels?.length ? parsed.unlockedLevels : [1],
      levelStars: { ...(parsed.levelStars ?? {}) },
      keysPlayed: [...(parsed.keysPlayed ?? [])],
      // Pre-Round-9 saves omit this flag — don't force welcome again.
      onboardingComplete:
        typeof parsed.onboardingComplete === 'boolean' ? parsed.onboardingComplete : true,
      userRangeMinMidi:
        typeof parsed.userRangeMinMidi === 'number' ? parsed.userRangeMinMidi : null,
      userRangeMaxMidi:
        typeof parsed.userRangeMaxMidi === 'number' ? parsed.userRangeMaxMidi : null,
    }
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
    }
  }
  return next
}
