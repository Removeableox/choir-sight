/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ResultsView } from './ResultsView'
import type { RunSummary } from '../../lib/game'

function summary(octaveSlips: number): RunSummary {
  return {
    mode: 'free',
    levelId: null,
    seed: 'test',
    score: 100,
    stars: 2,
    xpEarned: 40,
    avgLockSec: 1.2,
    bestCombo: 3,
    octaveSlips,
    results: [],
    rankTitle: 'Steady',
    bearing: 'Nice work',
    completedAt: Date.now(),
  }
}

describe('ResultsView octave copy', () => {
  it('describes octave slips with raise/drop language', () => {
    render(
      <ResultsView
        summary={summary(2)}
        playerXp={200}
        onNextLevel={null}
        onReplay={vi.fn()}
        onMap={vi.fn()}
      />,
    )
    expect(screen.getByTestId('results-octave-note').textContent).toMatch(/raise or drop/i)
  })

  it('hides the note when there were no slips', () => {
    render(
      <ResultsView
        summary={summary(0)}
        playerXp={200}
        onNextLevel={null}
        onReplay={vi.fn()}
        onMap={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('results-octave-note')).toBeNull()
  })
})
