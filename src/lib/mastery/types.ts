import type { PracticeByCategory } from '../game/practiceCategories'
import type { PartId } from '../music/types'

export type StaffZone = 'ledger-below' | 'staff' | 'ledger-above'

export interface PitchMasteryCell {
  part: PartId
  midi: number
  attempts: number
  hits: number
  slips: number
  sumLockMs: number
  lastTs: number
  /** 0–1 skill estimate after last update */
  mastery: number
}

export interface KeyMasteryCell {
  keyId: string
  attempts: number
  hits: number
  slips: number
  lastTs: number
  mastery: number
}

export interface ZoneMasteryCell {
  part: PartId
  zone: StaffZone
  attempts: number
  hits: number
  slips: number
  lastTs: number
  mastery: number
}

export interface IntervalMasteryCell {
  semis: number
  attempts: number
  hits: number
  slips: number
  lastTs: number
  mastery: number
}

/**
 * Practice-time + daily-goal fields that ride along inside the existing
 * `progress.mastery` JSONB column so they sync without a schema migration.
 */
export interface PracticeSyncBlob {
  dailyGoalMinutes: number
  practiceByDay: Record<string, number>
  practiceMsAllTime: number
  lastSessionPracticeMs: number
  goalStreakNoticeSeen: boolean
  longestGoalStreak?: number
  practiceByCategory?: PracticeByCategory
  practiceCategoryByDay?: Record<string, Partial<PracticeByCategory>>
  bestCombo: number
  partsPlayed: PartId[]
  cleanRuns: number
  octaveCleanRuns: number
}

export interface MasteryState {
  byPitch: Record<string, PitchMasteryCell>
  byKey: Record<string, KeyMasteryCell>
  byZone: Record<string, ZoneMasteryCell>
  byInterval: Record<string, IntervalMasteryCell>
  /** Synced practice / goal blob (ignored by mastery math). */
  practiceSync?: PracticeSyncBlob
}

export interface AttemptSample {
  part: PartId
  clef: string
  keyId: string
  midiTarget: number
  midiSung: number | null
  octaveError: boolean
  centsError: number | null
  timeToLockMs: number | null
  result: string
  mode: string
  choirOn: boolean
  phrasePosition: number | null
  /** Previous phrase note midi for interval tracking */
  prevMidi?: number | null
  ts?: number
}

export interface WeakSpotItem {
  id: string
  kind: 'pitch' | 'key' | 'zone' | 'interval'
  part?: PartId
  midi?: number
  keyId?: string
  zone?: StaffZone
  semis?: number
  mastery: number
  slipRate: number
  avgLockMs: number | null
  /** Full plain-language line without mastery (traits only). */
  label: string
  /** Pitch + staff position, e.g. "G2, bottom line". */
  headline: string
  /** Slip / slow / miss clauses that apply, joined. */
  traits: string
  weight: number
}
