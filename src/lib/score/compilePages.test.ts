import { describe, expect, it } from 'vitest'
import { compileScorePages } from './compilePages'
import type { ScoreDocument } from './types'

function page(partial: Partial<ScoreDocument> & Pick<ScoreDocument, 'events'>): ScoreDocument {
  return {
    title: null,
    byPart: { soprano: [], alto: [], tenor: [], bass: [] },
    sections: [],
    layout: 'grand-staff-satb',
    rangeFit: 0.9,
    measureCount: 1,
    ...partial,
  }
}

describe('compileScorePages', () => {
  it('concatenates events and shifts measures', () => {
    const a = page({
      title: 'Cantique de Jean Racine',
      measureCount: 2,
      events: [
        { measure: 1, durationBeats: 1, parts: { bass: 49 } },
        { measure: 2, durationBeats: 1, parts: { bass: 51 } },
      ],
    })
    const b = page({
      measureCount: 2,
      events: [
        { measure: 1, durationBeats: 1, parts: { bass: 53 } },
        { measure: 2, durationBeats: 1, parts: { bass: 54 } },
      ],
    })
    const compiled = compileScorePages([a, b])
    expect(compiled).toBeTruthy()
    expect(compiled!.title).toMatch(/Cantique/i)
    expect(compiled!.events.map((e) => e.measure)).toEqual([1, 2, 3, 4])
    expect(compiled!.byPart.bass.map((n) => n.midi)).toEqual([49, 51, 53, 54])
    expect(compiled!.byPart.bass.map((n) => n.eventIndex)).toEqual([0, 1, 2, 3])
  })

  it('returns null when nothing usable', () => {
    expect(compileScorePages([])).toBeNull()
  })
})
