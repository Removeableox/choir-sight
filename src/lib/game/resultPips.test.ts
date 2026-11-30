import { describe, expect, it } from 'vitest'
import {
  ALL_CARD_OUTCOMES,
  legendItemForOutcome,
  pipClassForOutcome,
  RESULT_PIP_LEGEND,
} from './resultPips'
import type { CardOutcome } from './types'

describe('result pip legend', () => {
  it('lists every pip class a results row can show', () => {
    const labels = RESULT_PIP_LEGEND.map((row) => row.label)
    expect(labels).toEqual(['Clean', 'Steady', 'Assisted', 'Octave slip', 'Skipped'])

    const covered = new Set<CardOutcome>()
    for (const row of RESULT_PIP_LEGEND) {
      for (const outcome of row.outcomes) covered.add(outcome)
    }
    expect([...covered].sort()).toEqual([...ALL_CARD_OUTCOMES].sort())
  })

  it('maps every CardOutcome to a legend entry and pip class', () => {
    for (const outcome of ALL_CARD_OUTCOMES) {
      const item = legendItemForOutcome(outcome)
      expect(RESULT_PIP_LEGEND).toContainEqual(item)
      expect(pipClassForOutcome(outcome)).toBe(item.className)
    }
  })

  it('treats virtuoso and lockedIn as Clean', () => {
    expect(pipClassForOutcome('virtuoso')).toBe('hit')
    expect(pipClassForOutcome('lockedIn')).toBe('hit')
    expect(legendItemForOutcome('virtuoso').label).toBe('Clean')
    expect(legendItemForOutcome('lockedIn').label).toBe('Clean')
  })
})
