import type { ScoreEvent, ScoreSection } from './types'

/**
 * Suggest a few natural chunks. Never returns an empty list — always
 * includes the whole piece. No editor; just chips.
 */
export function suggestSections(
  eventCount: number,
  measureCount: number,
  events: ScoreEvent[],
): ScoreSection[] {
  const whole: ScoreSection = {
    id: 'whole',
    label: 'Whole piece',
    start: 0,
    end: eventCount,
  }
  if (eventCount < 8 || measureCount < 4) {
    return [whole]
  }

  const midMeasure = Math.ceil(measureCount / 2)
  const firstHalfEnd = firstEventAtOrAfterMeasure(events, midMeasure + 1, eventCount)
  const sections: ScoreSection[] = [whole]

  if (firstHalfEnd > 3 && firstHalfEnd < eventCount - 3) {
    sections.push({
      id: 'first-half',
      label: 'First half',
      start: 0,
      end: firstHalfEnd,
    })
    sections.push({
      id: 'second-half',
      label: 'Second half',
      start: firstHalfEnd,
      end: eventCount,
    })
  }

  if (measureCount >= 8 && eventCount >= 16) {
    const q1 = firstEventAtOrAfterMeasure(events, Math.ceil(measureCount / 4) + 1, eventCount)
    const q2 = firstHalfEnd
    const q3 = firstEventAtOrAfterMeasure(events, Math.ceil((measureCount * 3) / 4) + 1, eventCount)
    if (q1 > 2 && q1 < q2 - 2) {
      sections.push({ id: 'opening', label: 'Opening', start: 0, end: q1 })
    }
    if (q3 > q2 + 2 && q3 < eventCount - 2) {
      sections.push({ id: 'closing', label: 'Closing', start: q3, end: eventCount })
    }
  }

  // Deduplicate identical ranges
  const seen = new Set<string>()
  return sections.filter((s) => {
    const key = `${s.start}:${s.end}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function firstEventAtOrAfterMeasure(
  events: ScoreEvent[],
  measure: number,
  fallback: number,
): number {
  const idx = events.findIndex((e) => e.measure >= measure)
  return idx >= 0 ? idx : fallback
}

/** Combine two section chips into one range (for “tap to combine”). */
export function combineSections(a: ScoreSection, b: ScoreSection): ScoreSection {
  return {
    id: `combine-${a.id}-${b.id}`,
    label: `${a.label} + ${b.label}`,
    start: Math.min(a.start, b.start),
    end: Math.max(a.end, b.end),
  }
}
