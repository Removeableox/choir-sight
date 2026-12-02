import type { PartId } from '../music/types'

/** One sung note for a part, in score order. */
export interface ScoreNote {
  midi: number
  /** Quarter-note length (1 = quarter). */
  durationBeats: number
  measure: number
  /** Index of this event in the full piece (0-based). */
  eventIndex: number
}

/** One vertical slice of the choir (one beat column). */
export interface ScoreEvent {
  measure: number
  durationBeats: number
  /** Present parts at this beat; missing = rest for that part. */
  parts: Partial<Record<PartId, number>>
}

export interface ScoreSection {
  id: string
  label: string
  /** Inclusive start event index. */
  start: number
  /** Exclusive end event index. */
  end: number
}

export type SheetPracticeMode = 'note' | 'melody'

export interface ScoreDocument {
  title: string | null
  events: ScoreEvent[]
  /** Notes per part in event order (rests omitted). */
  byPart: Record<PartId, ScoreNote[]>
  sections: ScoreSection[]
  /** How the four parts were found. */
  layout: 'grand-staff-satb' | 'named-parts'
  /** Fraction of assigned notes that sit in that part’s usual range. */
  rangeFit: number
  measureCount: number
}

export type RejectReason =
  | 'not_music'
  | 'blurry'
  | 'too_dense'
  | 'not_satb'
  | 'no_choir'
  | 'unstable'
  | 'too_sparse'
  | 'engine'
  | 'bad_input'

export interface ScoreReject {
  ok: false
  reason: RejectReason
  /** Short reject heading matched to the reason. */
  heading: string
  /** Plain-language message for the singer. */
  message: string
  tip: string
}

export interface ScoreAccept {
  ok: true
  score: ScoreDocument
  /** Preview thumbnail as object URL (caller revokes). */
  previewUrl?: string
}

export type ScoreReadResult = ScoreAccept | ScoreReject

export interface SheetPracticePlan {
  score: ScoreDocument
  partId: PartId
  mode: SheetPracticeMode
  /** Inclusive/exclusive event range to practice. */
  start: number
  end: number
  /** Chosen section chip id, or `whole`. */
  sectionId: string
  distractor: boolean
}
