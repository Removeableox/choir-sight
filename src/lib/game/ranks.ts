import type { ChoirRank } from './types'

/** Smooth-ish XP curve: level N needs cumulative XP from this table. */
export const XP_TO_LEVEL: number[] = [
  0, // level 1
  100,
  250,
  450,
  700,
  1000,
  1400,
  1900,
  2500,
  3200,
  4000,
  5000,
  6200,
  7600,
  9200,
  11000,
  13000,
  15500,
  18500,
  22000,
]

export const CHOIR_RANKS: ChoirRank[] = [
  {
    id: 'warmup',
    title: 'Warmup Novice',
    bearing: 'Finding your pitch — every lock counts',
    minLevel: 1,
    minXp: 0,
  },
  {
    id: 'clef',
    title: 'Clef Reader',
    bearing: 'Notes snap into place as you scan the staff',
    minLevel: 3,
    minXp: 250,
  },
  {
    id: 'anchor',
    title: 'Section Anchor',
    bearing: 'Your line holds when the choir swells',
    minLevel: 5,
    minXp: 700,
  },
  {
    id: 'pillar',
    title: 'Section Pillar',
    bearing: 'Rock-solid section anchor',
    minLevel: 8,
    minXp: 1900,
  },
  {
    id: 'captain',
    title: 'Choir Captain',
    bearing: 'You lead the part — others lean on you',
    minLevel: 12,
    minXp: 5000,
  },
  {
    id: 'maestro',
    title: 'Maestro',
    bearing: 'Instant reading, iron octave, choir-proof ear',
    minLevel: 16,
    minXp: 11000,
  },
]

export function levelFromXp(xp: number): number {
  let level = 1
  for (let i = 0; i < XP_TO_LEVEL.length; i++) {
    if (xp >= XP_TO_LEVEL[i]!) level = i + 1
    else break
  }
  return Math.min(level, XP_TO_LEVEL.length)
}

export function xpProgressInLevel(xp: number): {
  level: number
  current: number
  next: number | null
  ratio: number
} {
  const level = levelFromXp(xp)
  const floor = XP_TO_LEVEL[level - 1] ?? 0
  const ceil = XP_TO_LEVEL[level] ?? null
  if (ceil === null) {
    return { level, current: xp - floor, next: null, ratio: 1 }
  }
  const span = ceil - floor
  const current = xp - floor
  return { level, current, next: ceil - xp, ratio: span <= 0 ? 1 : Math.min(1, current / span) }
}

export function rankFromXp(xp: number): ChoirRank {
  const level = levelFromXp(xp)
  let best = CHOIR_RANKS[0]!
  for (const r of CHOIR_RANKS) {
    if (level >= r.minLevel && xp >= r.minXp) best = r
  }
  return best
}
