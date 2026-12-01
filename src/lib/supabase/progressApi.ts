import type { PlayerProgress } from '../game/types'
import {
  emptyPracticeByCategory,
  normalizePracticeByCategory,
  reconcileUncategorized,
} from '../game/practiceCategories'
import { DEFAULT_GOAL_MINUTES } from '../game/practiceTime'
import type { MasteryState, PracticeSyncBlob } from '../mastery/types'
import { emptyMastery } from '../mastery/engine'
import type { QueuedAttempt } from '../sync/queue'
import { getSupabase } from './client'

function practiceSyncFromProgress(progress: PlayerProgress): PracticeSyncBlob {
  return {
    dailyGoalMinutes: progress.dailyGoalMinutes,
    practiceByDay: progress.practiceByDay,
    practiceMsAllTime: progress.practiceMsAllTime,
    lastSessionPracticeMs: progress.lastSessionPracticeMs,
    goalStreakNoticeSeen: progress.goalStreakNoticeSeen,
    longestGoalStreak: progress.longestGoalStreak,
    practiceByCategory: progress.practiceByCategory,
    practiceCategoryByDay: progress.practiceCategoryByDay,
    bestCombo: progress.bestCombo,
    partsPlayed: progress.partsPlayed,
    cleanRuns: progress.cleanRuns,
    octaveCleanRuns: progress.octaveCleanRuns,
  }
}

function applyPracticeSync(
  progress: PlayerProgress,
  mastery: MasteryState,
): { progress: PlayerProgress; mastery: MasteryState } {
  const sync = mastery.practiceSync
  if (!sync) {
    return {
      progress,
      mastery: {
        byPitch: mastery.byPitch ?? {},
        byKey: mastery.byKey ?? {},
        byZone: mastery.byZone ?? {},
        byInterval: mastery.byInterval ?? {},
      },
    }
  }
  const { practiceSync: _drop, ...rest } = mastery
  return {
    progress: {
      ...progress,
      dailyGoalMinutes: sync.dailyGoalMinutes || DEFAULT_GOAL_MINUTES,
      practiceByDay: { ...(sync.practiceByDay ?? {}) },
      practiceMsAllTime: sync.practiceMsAllTime ?? 0,
      lastSessionPracticeMs: sync.lastSessionPracticeMs ?? 0,
      goalStreakNoticeSeen: Boolean(sync.goalStreakNoticeSeen),
      longestGoalStreak: Math.max(
        sync.longestGoalStreak ?? 0,
        progress.longestGoalStreak ?? 0,
        progress.dailyStreak ?? 0,
      ),
      practiceByCategory: reconcileUncategorized(
        normalizePracticeByCategory(sync.practiceByCategory),
        sync.practiceMsAllTime ?? 0,
      ),
      practiceCategoryByDay: { ...(sync.practiceCategoryByDay ?? {}) },
      bestCombo: sync.bestCombo ?? progress.bestCombo ?? 0,
      partsPlayed: sync.partsPlayed ?? progress.partsPlayed ?? [],
      cleanRuns: sync.cleanRuns ?? progress.cleanRuns ?? 0,
      octaveCleanRuns: sync.octaveCleanRuns ?? progress.octaveCleanRuns ?? 0,
    },
    mastery: {
      byPitch: rest.byPitch ?? {},
      byKey: rest.byKey ?? {},
      byZone: rest.byZone ?? {},
      byInterval: rest.byInterval ?? {},
    },
  }
}

export function progressToRow(userId: string, progress: PlayerProgress, mastery: MasteryState) {
  return {
    user_id: userId,
    xp: progress.xp,
    level: progress.level,
    rank_id: progress.rankId,
    unlocked_levels: progress.unlockedLevels,
    level_stars: progress.levelStars,
    achievements: progress.achievements,
    achievement_unlocked_at: progress.achievementUnlockedAt,
    achievement_progress: progress.achievementProgress,
    daily_streak: progress.dailyStreak,
    last_daily_date: progress.lastDailyDate,
    today_best_score: progress.todayBestScore,
    today_best_stars: progress.todayBestStars,
    total_locks: progress.totalLocks,
    clean_locks: progress.cleanLocks,
    fastest_lock_ms: progress.fastestLockMs,
    distractor_three_stars: progress.distractorThreeStars,
    phrase_completes: progress.phraseCompletes,
    keys_played: progress.keysPlayed,
    daily_completes: progress.dailyCompletes,
    unlock_all: progress.unlockAll,
    preferred_part: progress.preferredPart,
    onboarding_complete: progress.onboardingComplete,
    user_range_min_midi: progress.userRangeMinMidi,
    user_range_max_midi: progress.userRangeMaxMidi,
    // Practice time + goal ride inside mastery JSONB — no schema change needed.
    mastery: {
      ...mastery,
      practiceSync: practiceSyncFromProgress(progress),
    },
    updated_at: new Date().toISOString(),
  }
}

export function rowToProgress(row: Record<string, unknown>): {
  progress: PlayerProgress
  mastery: MasteryState
} {
  const rawMastery = (row.mastery as MasteryState) ?? emptyMastery()
  const baseProgress: PlayerProgress = {
    xp: Number(row.xp ?? 0),
    level: Number(row.level ?? 1),
    rankId: String(row.rank_id ?? 'warmup'),
    unlockedLevels: (row.unlocked_levels as number[]) ?? [1],
    levelStars: (row.level_stars as PlayerProgress['levelStars']) ?? {},
    achievements: (row.achievements as PlayerProgress['achievements']) ?? {},
    achievementUnlockedAt:
      (row.achievement_unlocked_at as PlayerProgress['achievementUnlockedAt']) ?? {},
    achievementProgress:
      (row.achievement_progress as PlayerProgress['achievementProgress']) ?? {},
    dailyStreak: Number(row.daily_streak ?? 0),
    lastDailyDate: (row.last_daily_date as string | null) ?? null,
    todayBestScore: Number(row.today_best_score ?? 0),
    todayBestStars: Number(row.today_best_stars ?? 0) as 0 | 1 | 2 | 3,
    totalLocks: Number(row.total_locks ?? 0),
    cleanLocks: Number(row.clean_locks ?? 0),
    fastestLockMs: (row.fastest_lock_ms as number | null) ?? null,
    distractorThreeStars: Boolean(row.distractor_three_stars),
    phraseCompletes: Number(row.phrase_completes ?? 0),
    keysPlayed: (row.keys_played as string[]) ?? [],
    dailyCompletes: Number(row.daily_completes ?? 0),
    unlockAll: Boolean(row.unlock_all),
    preferredPart: (row.preferred_part as PlayerProgress['preferredPart']) ?? 'soprano',
    onboardingComplete: Boolean(row.onboarding_complete),
    userRangeMinMidi: (row.user_range_min_midi as number | null) ?? null,
    userRangeMaxMidi: (row.user_range_max_midi as number | null) ?? null,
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
  return applyPracticeSync(baseProgress, rawMastery)
}

export async function fetchCloudProgress(userId: string) {
  const sb = getSupabase()
  if (!sb) return null
  const { data, error } = await sb.from('progress').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  if (!data) return null
  return rowToProgress(data as Record<string, unknown>)
}

export async function upsertCloudProgress(
  userId: string,
  progress: PlayerProgress,
  mastery: MasteryState,
) {
  const sb = getSupabase()
  if (!sb) return
  const { error } = await sb.from('progress').upsert(progressToRow(userId, progress, mastery))
  if (error) throw error
}

export async function upsertAttempts(userId: string, items: QueuedAttempt[]) {
  const sb = getSupabase()
  if (!sb || items.length === 0) return []
  const rows = items.map((q) => ({
    client_id: q.clientId,
    user_id: userId,
    ts: new Date(q.sample.ts ?? q.createdAt).toISOString(),
    part: q.sample.part,
    clef: q.sample.clef,
    key: q.sample.keyId,
    midi_target: q.sample.midiTarget,
    midi_sung: q.sample.midiSung,
    octave_error: q.sample.octaveError,
    cents_error: q.sample.centsError,
    time_to_lock_ms: q.sample.timeToLockMs,
    result: q.sample.result,
    mode: q.sample.mode,
    choir_on: q.sample.choirOn,
    phrase_position: q.sample.phrasePosition,
  }))
  const { error } = await sb.from('attempts').upsert(rows, { onConflict: 'user_id,client_id' })
  if (error) throw error
  return items.map((i) => i.clientId)
}

export async function upsertProfile(
  userId: string,
  patch: {
    display_name?: string
    voice_part?: string
    range_low?: number | null
    range_high?: number | null
    settings?: Record<string, unknown>
  },
) {
  const sb = getSupabase()
  if (!sb) return
  const { error } = await sb.from('profiles').upsert({
    id: userId,
    ...patch,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function deleteAllUserData(userId: string) {
  const sb = getSupabase()
  if (!sb) return
  await sb.from('attempts').delete().eq('user_id', userId)
  await sb.from('progress').delete().eq('user_id', userId)
  await sb.from('profiles').delete().eq('id', userId)
}
