import type { PlayerProgress } from '../game/types'
import { levelFromXp, rankFromXp } from '../game/ranks'
import { mergeCategoryByDay, mergePracticeByCategory } from '../game/practiceCategories'
import { DEFAULT_GOAL_MINUTES } from '../game/practiceTime'
import type { MasteryState } from '../mastery/types'
import { emptyMastery, mergeMastery } from '../mastery/engine'
import type { PartId } from '../music/types'

export interface ProgressBundle {
  progress: PlayerProgress
  mastery: MasteryState
}

function mergePracticeByDay(
  a: Record<string, number>,
  b: Record<string, number>,
): Record<string, number> {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) {
    out[k] = Math.max(out[k] ?? 0, v)
  }
  return out
}

/**
 * Merge guest local progress into cloud account progress.
 * - max XP (and derived level/rank)
 * - union of trophies / achievement timestamps / progress counters
 * - best stars per level
 * - longest daily streak
 * - union of unlocked levels and keys played
 * - mastery cells merged by attempt counts
 * - practice time: max per day + max all-time
 */
export function mergeGuestIntoAccount(
  guest: ProgressBundle,
  account: ProgressBundle,
): ProgressBundle {
  const g = guest.progress
  const a = account.progress

  const xp = Math.max(g.xp, a.xp)
  const level = levelFromXp(xp)
  const rank = rankFromXp(xp)

  const levelStars: Record<string, 0 | 1 | 2 | 3> = { ...a.levelStars }
  for (const [k, v] of Object.entries(g.levelStars)) {
    levelStars[k] = Math.max(levelStars[k] ?? 0, v) as 0 | 1 | 2 | 3
  }

  const achievements = { ...a.achievements }
  for (const [k, v] of Object.entries(g.achievements)) {
    if (v) achievements[k] = true
  }

  const achievementUnlockedAt = { ...a.achievementUnlockedAt }
  for (const [k, v] of Object.entries(g.achievementUnlockedAt)) {
    const prev = achievementUnlockedAt[k]
    if (!prev || v < prev) achievementUnlockedAt[k] = v
  }

  const achievementProgress = { ...a.achievementProgress }
  for (const [k, v] of Object.entries(g.achievementProgress)) {
    achievementProgress[k] = Math.max(achievementProgress[k] ?? 0, v)
  }

  const unlockedLevels = [
    ...new Set([...a.unlockedLevels, ...g.unlockedLevels, 1]),
  ].sort((x, y) => x - y)

  const keysPlayed = [...new Set([...a.keysPlayed, ...g.keysPlayed])]
  const partsPlayed = [
    ...new Set([...(a.partsPlayed ?? []), ...(g.partsPlayed ?? [])]),
  ] as PartId[]

  const dailyStreak = Math.max(g.dailyStreak, a.dailyStreak)
  const lastDailyDate =
    !g.lastDailyDate
      ? a.lastDailyDate
      : !a.lastDailyDate
        ? g.lastDailyDate
        : g.lastDailyDate > a.lastDailyDate
          ? g.lastDailyDate
          : a.lastDailyDate

  const todayBestScore = Math.max(g.todayBestScore, a.todayBestScore)
  const todayBestStars = Math.max(g.todayBestStars, a.todayBestStars) as 0 | 1 | 2 | 3

  const fastestLockMs =
    g.fastestLockMs === null
      ? a.fastestLockMs
      : a.fastestLockMs === null
        ? g.fastestLockMs
        : Math.min(g.fastestLockMs, a.fastestLockMs)

  const preferredPart = a.preferredPart || g.preferredPart
  const onboardingComplete = a.onboardingComplete || g.onboardingComplete

  const progress: PlayerProgress = {
    ...a,
    xp,
    level,
    rankId: rank.id,
    unlockedLevels,
    levelStars,
    achievements,
    achievementUnlockedAt,
    achievementProgress,
    dailyStreak,
    lastDailyDate,
    todayBestScore,
    todayBestStars,
    totalLocks: Math.max(g.totalLocks, a.totalLocks),
    cleanLocks: Math.max(g.cleanLocks, a.cleanLocks),
    fastestLockMs,
    distractorThreeStars: g.distractorThreeStars || a.distractorThreeStars,
    phraseCompletes: Math.max(g.phraseCompletes, a.phraseCompletes),
    keysPlayed,
    dailyCompletes: Math.max(g.dailyCompletes, a.dailyCompletes),
    unlockAll: g.unlockAll || a.unlockAll,
    preferredPart,
    onboardingComplete,
    userRangeMinMidi: a.userRangeMinMidi ?? g.userRangeMinMidi ?? null,
    userRangeMaxMidi: a.userRangeMaxMidi ?? g.userRangeMaxMidi ?? null,
    dailyGoalMinutes: a.dailyGoalMinutes || g.dailyGoalMinutes || DEFAULT_GOAL_MINUTES,
    practiceByDay: mergePracticeByDay(a.practiceByDay ?? {}, g.practiceByDay ?? {}),
    practiceMsAllTime: Math.max(g.practiceMsAllTime ?? 0, a.practiceMsAllTime ?? 0),
    lastSessionPracticeMs: Math.max(
      g.lastSessionPracticeMs ?? 0,
      a.lastSessionPracticeMs ?? 0,
    ),
    goalStreakNoticeSeen: g.goalStreakNoticeSeen || a.goalStreakNoticeSeen,
    longestGoalStreak: Math.max(
      g.longestGoalStreak ?? 0,
      a.longestGoalStreak ?? 0,
      dailyStreak,
    ),
    practiceByCategory: mergePracticeByCategory(
      a.practiceByCategory,
      g.practiceByCategory,
    ),
    practiceCategoryByDay: mergeCategoryByDay(
      a.practiceCategoryByDay ?? {},
      g.practiceCategoryByDay ?? {},
    ),
    bestCombo: Math.max(g.bestCombo ?? 0, a.bestCombo ?? 0),
    partsPlayed,
    cleanRuns: Math.max(g.cleanRuns ?? 0, a.cleanRuns ?? 0),
    octaveCleanRuns: Math.max(g.octaveCleanRuns ?? 0, a.octaveCleanRuns ?? 0),
  }

  return {
    progress,
    mastery: mergeMastery(guest.mastery ?? emptyMastery(), account.mastery ?? emptyMastery()),
  }
}
