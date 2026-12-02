import type { PracticeByCategory } from './practiceCategories'
import type { KeyId, ModeId, PartId } from '../music/types'

export type PlayMode = 'campaign' | 'daily' | 'free' | 'weakspots' | 'sheet' | 'lines'

export type RatingTier = 'virtuoso' | 'lockedIn' | 'steady' | 'assisted'

export type CardOutcome = 'virtuoso' | 'lockedIn' | 'steady' | 'assisted' | 'slip' | 'skipped'

export interface LevelConfig {
  id: number
  slug: string
  title: string
  blurb: string
  difficulty: 1 | 2 | 3 | 4 | 5
  cards: 5 | 7
  mode: ModeId
  phraseLength?: 4 | 6
  keys: KeyId[]
  chromatic?: boolean
  distractor: boolean
  /** Prefer mid-range notes for early levels */
  comfortableRange?: boolean
}

export interface CardResult {
  outcome: CardOutcome
  tier: RatingTier | null
  xp: number
  lockMs: number | null
  octaveSlip: boolean
  assisted: boolean
  comboAfter: number
}

export interface RunState {
  mode: PlayMode
  levelId: number | null
  seed: string
  cardCount: number
  cardIndex: number
  results: CardResult[]
  combo: number
  bestCombo: number
  score: number
  xpEarned: number
  octaveSlips: number
  startedAt: number
}

export interface RunSummary {
  mode: PlayMode
  levelId: number | null
  seed: string
  stars: 0 | 1 | 2 | 3
  score: number
  xpEarned: number
  avgLockSec: number | null
  bestCombo: number
  octaveSlips: number
  results: CardResult[]
  rankTitle: string
  bearing: string
  completedAt: number
  /**
   * Results heading for non-campaign modes (e.g. piece title).
   * When set, the results screen prefers this over the XP rank title.
   */
  headline?: string | null
  /** Supporting line under the results headline. */
  subline?: string | null
}

export interface PlayerProgress {
  xp: number
  level: number
  rankId: string
  unlockedLevels: number[]
  levelStars: Record<string, 0 | 1 | 2 | 3>
  achievements: Record<string, boolean>
  /** ISO timestamps for when each achievement was first unlocked */
  achievementUnlockedAt: Record<string, string>
  achievementProgress: Record<string, number>
  /**
   * Consecutive local days the daily practice-time goal was reached.
   * Pre-goal saves kept an activity streak here — that count is preserved
   * as the starting value; from the upgrade on, only the time goal counts.
   */
  dailyStreak: number
  /** Local YYYY-MM-DD of the last day the time goal was reached. */
  lastDailyDate: string | null
  todayBestScore: number
  todayBestStars: 0 | 1 | 2 | 3
  totalLocks: number
  cleanLocks: number
  fastestLockMs: number | null
  distractorThreeStars: boolean
  phraseCompletes: number
  keysPlayed: string[]
  dailyCompletes: number
  unlockAll: boolean
  preferredPart: PartId
  /** First-run welcome finished (Help can reopen it). */
  onboardingComplete: boolean
  /** Optional sung range (MIDI) used to narrow the note pool. */
  userRangeMinMidi: number | null
  userRangeMaxMidi: number | null
  /** Daily practice goal in minutes. */
  dailyGoalMinutes: number
  /** Active practice ms by local date key. */
  practiceByDay: Record<string, number>
  practiceMsAllTime: number
  /** Ms practiced in the current / most recent active session. */
  lastSessionPracticeMs: number
  /** True after the one-time goal-streak migration notice was dismissed. */
  goalStreakNoticeSeen: boolean
  /** Longest recorded daily time-goal streak. */
  longestGoalStreak: number
  /**
   * Lifetime practice ms by mode (Daily / Campaign / Free / Weak Spots).
   * `other` holds time that predates category tracking.
   */
  practiceByCategory: PracticeByCategory
  /** Per-day category splits (local date keys). */
  practiceCategoryByDay: Record<string, Partial<PracticeByCategory>>
  /** Lifetime best combo reached in a run. */
  bestCombo: number
  /** Voice parts practiced at least once. */
  partsPlayed: PartId[]
  /** Clean full runs (no skips, no octave slips). */
  cleanRuns: number
  /** Full runs with zero octave slips (skips allowed). */
  octaveCleanRuns: number
}

export interface ChoirRank {
  id: string
  title: string
  bearing: string
  minLevel: number
  minXp: number
}

export interface AchievementDef {
  id: string
  title: string
  description: string
  icon: string
  /** Flavour line shown under the title in the collection. */
  flavour: string
  /** Progress target (0 = binary unlock). */
  target: number
}
