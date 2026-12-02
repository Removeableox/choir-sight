/** Modes that actually accumulate timed practice. */
export const PRACTICE_CATEGORIES = [
  'daily',
  'campaign',
  'free',
  'weakspots',
  'sheet',
  'lines',
  'other',
] as const

export type PracticeCategory = (typeof PRACTICE_CATEGORIES)[number]

export type PracticeByCategory = Record<PracticeCategory, number>

/** Friend-facing labels — no jargon. */
export const PRACTICE_CATEGORY_LABELS: Record<PracticeCategory, string> = {
  daily: 'Daily Run',
  campaign: 'Campaign',
  free: 'Free Practice',
  weakspots: 'Weak Spots',
  sheet: 'Sing from a score',
  lines: 'Steps & jumps',
  other: 'Earlier practice',
}

export const PRACTICE_CATEGORY_COLORS: Record<PracticeCategory, string> = {
  daily: '#3d6dff',
  campaign: '#f0c14a',
  free: '#3de0c5',
  weakspots: '#ff7a59',
  sheet: '#5a8f6a',
  lines: '#c9a227',
  other: '#6b7a99',
}

export function emptyPracticeByCategory(): PracticeByCategory {
  return { daily: 0, campaign: 0, free: 0, weakspots: 0, sheet: 0, lines: 0, other: 0 }
}

export function playModeToCategory(mode: string | null | undefined): PracticeCategory {
  if (
    mode === 'daily' ||
    mode === 'campaign' ||
    mode === 'free' ||
    mode === 'weakspots' ||
    mode === 'sheet' ||
    mode === 'lines'
  ) {
    return mode
  }
  return 'other'
}

export function normalizePracticeByCategory(
  raw: Partial<PracticeByCategory> | null | undefined,
): PracticeByCategory {
  const out = emptyPracticeByCategory()
  if (!raw) return out
  for (const id of PRACTICE_CATEGORIES) {
    const v = raw[id]
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[id] = Math.floor(v)
  }
  return out
}

export function sumPracticeByCategory(by: PracticeByCategory): number {
  return PRACTICE_CATEGORIES.reduce((s, id) => s + (by[id] ?? 0), 0)
}

/**
 * Older saves only tracked daily totals. Anything not yet attributed to a
 * known mode stays in “Earlier practice” — we never invent splits.
 */
export function reconcileUncategorized(
  byCategory: PracticeByCategory,
  practiceMsAllTime: number,
): PracticeByCategory {
  const next = normalizePracticeByCategory(byCategory)
  const attributed = sumPracticeByCategory({ ...next, other: 0 })
  const remainder = Math.max(0, Math.floor(practiceMsAllTime) - attributed)
  next.other = Math.max(next.other, remainder)
  return next
}

export function mergePracticeByCategory(
  a: PracticeByCategory,
  b: PracticeByCategory,
): PracticeByCategory {
  const out = emptyPracticeByCategory()
  for (const id of PRACTICE_CATEGORIES) {
    out[id] = Math.max(a[id] ?? 0, b[id] ?? 0)
  }
  return out
}

export function mergeCategoryByDay(
  a: Record<string, Partial<PracticeByCategory>>,
  b: Record<string, Partial<PracticeByCategory>>,
): Record<string, PracticeByCategory> {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  const out: Record<string, PracticeByCategory> = {}
  for (const k of keys) {
    out[k] = mergePracticeByCategory(
      normalizePracticeByCategory(a[k]),
      normalizePracticeByCategory(b[k]),
    )
  }
  return out
}

export function addCategoryChunk(
  byCategory: PracticeByCategory,
  categoryByDay: Record<string, Partial<PracticeByCategory>>,
  category: PracticeCategory,
  chunkMs: number,
  dayKey: string,
): {
  practiceByCategory: PracticeByCategory
  practiceCategoryByDay: Record<string, PracticeByCategory>
} {
  const add = Math.max(0, Math.floor(chunkMs))
  const practiceByCategory = normalizePracticeByCategory(byCategory)
  practiceByCategory[category] = (practiceByCategory[category] ?? 0) + add

  const day = normalizePracticeByCategory(categoryByDay[dayKey])
  day[category] = (day[category] ?? 0) + add
  const practiceCategoryByDay: Record<string, PracticeByCategory> = {
    ...Object.fromEntries(
      Object.entries(categoryByDay).map(([k, v]) => [k, normalizePracticeByCategory(v)]),
    ),
    [dayKey]: day,
  }
  return { practiceByCategory, practiceCategoryByDay }
}
