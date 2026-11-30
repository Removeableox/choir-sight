import {
  applyXp,
  defaultProgress,
  ingestCardResults,
  recordLevelStars,
} from './progress'
import { createRun, summarizeRun } from './scoring'
import type { AchievementDef, CardResult, PlayerProgress, RunSummary } from './types'

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-lock',
    title: 'First Lock',
    description: 'Lock in your first flashcard pitch',
    icon: 'sparkles',
  },
  {
    id: 'octave-ironclad',
    title: 'Octave Ironclad',
    description: '10 clean locks with zero octave slips in a row (lifetime clean streak of 10)',
    icon: 'shield',
  },
  {
    id: 'lightning-ear',
    title: 'Lightning Ear',
    description: 'Lock a note in under 1.2 seconds',
    icon: 'zap',
  },
  {
    id: 'against-the-choir',
    title: 'Against the Choir',
    description: 'Earn 3 stars on a distractor campaign level',
    icon: 'users',
  },
  {
    id: 'phrase-singer',
    title: 'Phrase Singer',
    description: 'Complete 5 phrase-mode runs',
    icon: 'music',
  },
  {
    id: 'key-hopper',
    title: 'Key Hopper',
    description: 'Practice in 6 different keys',
    icon: 'key',
  },
  {
    id: 'daily-diver',
    title: 'Daily Diver',
    description: 'Finish 3 Daily Runs',
    icon: 'calendar',
  },
  {
    id: 'section-master',
    title: 'Section Master',
    description: 'Clear Campaign Level 10',
    icon: 'crown',
  },
  {
    id: 'combo-captain',
    title: 'Combo Captain',
    description: 'Reach a ×4 combo in a single run',
    icon: 'flame',
  },
  {
    id: 'virtuoso-spark',
    title: 'Virtuoso Spark',
    description: 'Land an Instant / Virtuoso lock',
    icon: 'star',
  },
]

export function evaluateAchievements(
  progress: PlayerProgress,
  opts: {
    lastResult?: CardResult
    runSummary?: RunSummary
    levelHadDistractor?: boolean
    now?: string
  } = {},
): { progress: PlayerProgress; unlocked: string[] } {
  const now = opts.now ?? new Date().toISOString()
  const next: PlayerProgress = {
    ...progress,
    achievements: { ...progress.achievements },
    achievementUnlockedAt: { ...progress.achievementUnlockedAt },
    achievementProgress: { ...progress.achievementProgress },
  }
  const unlocked: string[] = []

  const grant = (id: string) => {
    if (!next.achievements[id]) {
      next.achievements[id] = true
      next.achievementUnlockedAt[id] = now
      unlocked.push(id)
    }
  }

  if (next.totalLocks >= 1) grant('first-lock')
  if (next.cleanLocks >= 10) grant('octave-ironclad')
  if (next.fastestLockMs !== null && next.fastestLockMs < 1200) grant('lightning-ear')
  if (next.distractorThreeStars) grant('against-the-choir')
  if (next.phraseCompletes >= 5) grant('phrase-singer')
  if (next.keysPlayed.length >= 6) grant('key-hopper')
  if (next.dailyCompletes >= 3) grant('daily-diver')
  if ((next.levelStars['10'] ?? 0) >= 1) grant('section-master')

  if (opts.lastResult) {
    if (opts.lastResult.outcome === 'virtuoso') grant('virtuoso-spark')
    if (opts.lastResult.comboAfter >= 4) grant('combo-captain')
    if (opts.lastResult.lockMs !== null && opts.lastResult.lockMs < 1200) {
      grant('lightning-ear')
    }
  }

  if (opts.runSummary) {
    if (opts.runSummary.bestCombo >= 4) grant('combo-captain')
    if (
      opts.runSummary.mode === 'campaign' &&
      opts.levelHadDistractor &&
      opts.runSummary.stars === 3
    ) {
      next.distractorThreeStars = true
      grant('against-the-choir')
    }
    if (opts.runSummary.mode === 'campaign' && opts.runSummary.levelId === 10) {
      grant('section-master')
    }
  }

  next.achievementProgress['octave-ironclad'] = Math.min(10, next.cleanLocks)
  next.achievementProgress['phrase-singer'] = Math.min(5, next.phraseCompletes)
  next.achievementProgress['key-hopper'] = Math.min(6, next.keysPlayed.length)
  next.achievementProgress['daily-diver'] = Math.min(3, next.dailyCompletes)

  return { progress: next, unlocked }
}

/**
 * Simulate a fresh profile completing a scored run — used by unit tests and
 * to document the expected First Lock unlock path.
 */
export function progressAfterFreshRun(
  results: CardResult[],
  opts: {
    levelId?: number
    mode?: RunSummary['mode']
    distractor?: boolean
  } = {},
): { progress: PlayerProgress; unlocked: string[]; summary: RunSummary } {
  let progress = defaultProgress()
  progress = ingestCardResults(progress, results)

  let run = createRun({
    mode: opts.mode ?? 'campaign',
    levelId: opts.levelId ?? 1,
    seed: 'fresh-run-test',
    cardCount: results.length,
  })
  run = {
    ...run,
    results,
    cardIndex: results.length,
    score: results.reduce((a, r) => a + r.xp, 0),
    xpEarned: results.reduce((a, r) => a + r.xp, 0),
    bestCombo: results.reduce((a, r) => Math.max(a, r.comboAfter), 0),
    octaveSlips: results.filter((r) => r.octaveSlip).length,
  }

  progress = applyXp(progress, run.xpEarned)
  if (run.mode === 'campaign' && run.levelId) {
    const stars = summarizeRun(run, progress.xp).stars
    progress = recordLevelStars(progress, run.levelId, stars)
  }
  const summary = summarizeRun(run, progress.xp)
  const evaluated = evaluateAchievements(progress, {
    runSummary: summary,
    levelHadDistractor: opts.distractor,
    lastResult: results.find((r) => r.outcome !== 'skipped'),
  })
  return { ...evaluated, summary }
}
