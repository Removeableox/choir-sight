import type { PartId } from '../music/types'
import { suggestSections } from './sections'
import type { ScoreDocument, ScoreEvent, ScoreNote } from './types'

const PART_IDS: PartId[] = ['soprano', 'alto', 'tenor', 'bass']

/**
 * Stitch accepted page scores into one continuous piece.
 * Measure numbers keep climbing; event indices restart from 0.
 */
export function compileScorePages(
  pages: ScoreDocument[],
  titleHint?: string | null,
): ScoreDocument | null {
  const usable = pages.filter((p) => p.events.length > 0)
  if (!usable.length) return null

  const events: ScoreEvent[] = []
  let measureOffset = 0
  let title: string | null = titleHint?.trim() || null

  for (const page of usable) {
    if (!title && page.title?.trim()) title = page.title.trim()
    const localMax = Math.max(0, ...page.events.map((e) => e.measure))
    for (const ev of page.events) {
      events.push({
        measure: ev.measure + measureOffset,
        durationBeats: ev.durationBeats,
        parts: { ...ev.parts },
      })
    }
    measureOffset += Math.max(localMax, 1)
  }

  if (events.length < 1) return null

  const byPart = buildByPart(events)
  const measureCount = Math.max(...events.map((e) => e.measure), 1)
  const sections = suggestSections(events.length, measureCount, events)
  const rangeFit = averageRangeFit(usable)

  // Prefer named-parts if any page used it; otherwise grand-staff.
  const layout = usable.some((p) => p.layout === 'named-parts')
    ? 'named-parts'
    : 'grand-staff-satb'

  return {
    title,
    events,
    byPart,
    sections,
    layout,
    rangeFit,
    measureCount,
  }
}

function buildByPart(events: ScoreEvent[]): Record<PartId, ScoreNote[]> {
  const byPart: Record<PartId, ScoreNote[]> = {
    soprano: [],
    alto: [],
    tenor: [],
    bass: [],
  }
  events.forEach((ev, eventIndex) => {
    for (const part of PART_IDS) {
      const midi = ev.parts[part]
      if (midi == null) continue
      byPart[part].push({
        midi,
        durationBeats: ev.durationBeats,
        measure: ev.measure,
        eventIndex,
      })
    }
  })
  return byPart
}

function averageRangeFit(pages: ScoreDocument[]): number {
  if (!pages.length) return 0
  return pages.reduce((s, p) => s + p.rangeFit, 0) / pages.length
}
