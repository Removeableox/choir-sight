import type { KeyId, ModeId, PartId } from '../music/types'

export type PlayMode = 'campaign' | 'daily' | 'free' | 'weakspots'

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
  dailyStreak: number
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
}
