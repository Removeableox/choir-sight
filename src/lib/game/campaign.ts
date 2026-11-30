import type { LevelConfig } from './types'

export const CAMPAIGN_LEVELS: LevelConfig[] = [
  {
    id: 1,
    slug: 'c-major-anchor',
    title: 'C Major Anchor',
    blurb: 'Single notes in C Major — comfortable core range',
    difficulty: 1,
    cards: 5,
    mode: 'single',
    keys: ['C'],
    distractor: false,
    comfortableRange: true,
  },
  {
    id: 2,
    slug: 'bass-line-basics',
    title: 'Bass Line Basics',
    blurb: '4-note stepwise phrases in C Major',
    difficulty: 1,
    cards: 5,
    mode: 'phrase',
    phraseLength: 4,
    keys: ['C'],
    distractor: false,
  },
  {
    id: 3,
    slug: 'sharps-flats',
    title: 'Sharps & Flats',
    blurb: 'Single notes in G & F Major',
    difficulty: 2,
    cards: 5,
    mode: 'single',
    keys: ['G', 'F'],
    distractor: false,
  },
  {
    id: 4,
    slug: 'first-choir-test',
    title: 'First Choir Test',
    blurb: 'Single notes with 3-Part Choir Distractor ON',
    difficulty: 2,
    cards: 5,
    mode: 'single',
    keys: ['C', 'G'],
    distractor: true,
  },
  {
    id: 5,
    slug: 'hold-the-floor',
    title: 'Hold the Floor',
    blurb: '4-note phrases (G/F) against the choir',
    difficulty: 3,
    cards: 7,
    mode: 'phrase',
    phraseLength: 4,
    keys: ['G', 'F'],
    distractor: true,
  },
  {
    id: 6,
    slug: 'key-explorer',
    title: 'Key Explorer',
    blurb: 'Single notes across D, A, Bb, Eb Major',
    difficulty: 3,
    cards: 7,
    mode: 'single',
    keys: ['D', 'A', 'Bb', 'Eb'],
    distractor: false,
  },
  {
    id: 7,
    slug: 'minor-moods',
    title: 'Minor Moods',
    blurb: '4-note phrases in A, E, D, G Minor',
    difficulty: 3,
    cards: 7,
    mode: 'phrase',
    phraseLength: 4,
    keys: ['Am', 'Em', 'Dm', 'Gm'],
    distractor: false,
  },
  {
    id: 8,
    slug: 'full-choir-gauntlet',
    title: 'Full Choir Gauntlet',
    blurb: '6-note phrases with full 3-part distractor',
    difficulty: 4,
    cards: 7,
    mode: 'phrase',
    phraseLength: 6,
    keys: ['C', 'G', 'F', 'D'],
    distractor: true,
  },
  {
    id: 9,
    slug: 'chromatic-precision',
    title: 'Chromatic Precision',
    blurb: 'Chromatic singles + choir distractor',
    difficulty: 4,
    cards: 7,
    mode: 'single',
    keys: ['C', 'G', 'F'],
    chromatic: true,
    distractor: true,
  },
  {
    id: 10,
    slug: 'section-master',
    title: 'Section Master',
    blurb: 'Random keys, 6-note phrases, full choir',
    difficulty: 5,
    cards: 7,
    mode: 'phrase',
    phraseLength: 6,
    keys: ['random'],
    distractor: true,
  },
]

export function getLevel(id: number): LevelConfig | undefined {
  return CAMPAIGN_LEVELS.find((l) => l.id === id)
}

export function isLevelUnlocked(
  levelId: number,
  unlockedLevels: number[],
  unlockAll: boolean,
): boolean {
  if (unlockAll) return true
  if (levelId === 1) return true
  return unlockedLevels.includes(levelId)
}

export function nextUnlockAfter(levelId: number, stars: 0 | 1 | 2 | 3): number | null {
  if (stars < 1) return null
  const next = levelId + 1
  return next <= CAMPAIGN_LEVELS.length ? next : null
}
