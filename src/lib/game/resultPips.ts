import type { CardOutcome } from './types'

/** Visual class for results / HUD pips. */
export type PipVisualClass = 'hit' | 'steady' | 'assisted' | 'slip' | 'skip'

export interface PipLegendItem {
  className: PipVisualClass
  label: string
  /** Outcomes that render as this pip class. */
  outcomes: CardOutcome[]
  /** Share-grid emoji used for these outcomes. */
  emoji: string
}

/**
 * Legend order for the results screen. Must cover every CardOutcome a results
 * row can show (virtuoso + lockedIn share Clean).
 */
export const RESULT_PIP_LEGEND: PipLegendItem[] = [
  { className: 'hit', label: 'Clean', outcomes: ['virtuoso', 'lockedIn'], emoji: '🟢' },
  { className: 'steady', label: 'Steady', outcomes: ['steady'], emoji: '🔵' },
  { className: 'assisted', label: 'Assisted', outcomes: ['assisted'], emoji: '🟦' },
  { className: 'slip', label: 'Octave slip', outcomes: ['slip'], emoji: '🟧' },
  { className: 'skip', label: 'Skipped', outcomes: ['skipped'], emoji: '⬛' },
]

export function pipClassForOutcome(outcome: CardOutcome | string): PipVisualClass {
  if (outcome === 'virtuoso' || outcome === 'lockedIn') return 'hit'
  if (outcome === 'assisted') return 'assisted'
  if (outcome === 'slip') return 'slip'
  if (outcome === 'steady') return 'steady'
  return 'skip'
}

export function legendItemForOutcome(outcome: CardOutcome): PipLegendItem {
  const item = RESULT_PIP_LEGEND.find((row) => row.outcomes.includes(outcome))
  if (!item) {
    throw new Error(`No pip legend entry for outcome: ${outcome}`)
  }
  return item
}

export const ALL_CARD_OUTCOMES: CardOutcome[] = [
  'virtuoso',
  'lockedIn',
  'steady',
  'assisted',
  'slip',
  'skipped',
]
