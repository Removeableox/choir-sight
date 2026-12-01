import {
  applyXp,
  defaultProgress,
  ingestCardResults,
  recordLevelStars,
} from './progress'
import { createRun, summarizeRun } from './scoring'
import type { AchievementDef, CardResult, PlayerProgress, RunSummary } from './types'
import type { MasteryState } from '../mastery/types'
import { PART_ORDER } from '../music/parts'

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-lock',
    title: 'First Lock',
    description: 'Lock your first pitch',
    flavour: 'The staff just answered back.',
    icon: 'sparkles',
    target: 1,
  },
  {
    id: 'clean-debut',
    title: 'Clean Debut',
    description: 'Finish a run with no skips and no octave slips',
    flavour: 'Straight through — every note yours.',
    icon: 'shield',
    target: 1,
  },
  {
    id: 'octave-ironclad',
    title: 'Octave Ironclad',
    description: 'Ten clean locks with zero octave slips',
    flavour: 'Register locked. No wandering.',
    icon: 'shield',
    target: 10,
  },
  {
    id: 'octave-free-run',
    title: 'True Pitch',
    description: 'Finish a full run with zero octave slips',
    flavour: 'Every note landed in the right octave.',
    icon: 'music',
    target: 1,
  },
  {
    id: 'lightning-ear',
    title: 'Lightning Ear',
    description: 'Lock a note in under 1.2 seconds',
    flavour: 'Heard it before the choir breathed.',
    icon: 'zap',
    target: 1,
  },
  {
    id: 'virtuoso-spark',
    title: 'Virtuoso Spark',
    description: 'Land an Instant lock',
    flavour: 'Blink and it’s already locked.',
    icon: 'star',
    target: 1,
  },
  {
    id: 'against-the-choir',
    title: 'Against the Choir',
    description: 'Earn 3 stars on a distractor campaign level',
    flavour: 'You held your line while the room sang elsewhere.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'phrase-singer',
    title: 'Phrase Singer',
    description: 'Complete 5 phrase-mode runs',
    flavour: 'Melody, not just dots.',
    icon: 'music',
    target: 5,
  },
  {
    id: 'key-hopper',
    title: 'Key Hopper',
    description: 'Practice in 6 different keys',
    flavour: 'Home is wherever the tonic is.',
    icon: 'key',
    target: 6,
  },
  {
    id: 'daily-diver',
    title: 'Daily Diver',
    description: 'Finish 3 Daily Runs',
    flavour: 'The gauntlet knows your name.',
    icon: 'calendar',
    target: 3,
  },
  {
    id: 'daily-regular',
    title: 'Daily Regular',
    description: 'Finish 10 Daily Runs',
    flavour: 'Seven cards. Again. And again.',
    icon: 'calendar',
    target: 10,
  },
  {
    id: 'section-master',
    title: 'Section Master',
    description: 'Clear Campaign Level 10',
    flavour: 'The map ends. Your ear doesn’t.',
    icon: 'crown',
    target: 1,
  },
  {
    id: 'campaign-opener',
    title: 'First Step',
    description: 'Clear Campaign Level 1',
    flavour: 'The staircase begins.',
    icon: 'map',
    target: 1,
  },
  {
    id: 'campaign-halfway',
    title: 'Mid-Choir',
    description: 'Clear Campaign Level 5',
    flavour: 'Halfway up the risers.',
    icon: 'map',
    target: 1,
  },
  {
    id: 'combo-captain',
    title: 'Combo Captain',
    description: 'Reach a ×4 combo in a single run',
    flavour: 'Don’t break the chain.',
    icon: 'flame',
    target: 4,
  },
  {
    id: 'combo-choir',
    title: 'Combo Choir',
    description: 'Reach a ×8 combo',
    flavour: 'The room is singing with you.',
    icon: 'flame',
    target: 8,
  },
  {
    id: 'streak-3',
    title: 'Warm Streak',
    description: 'Hit your daily practice goal 3 days in a row',
    flavour: 'Three days. The habit is waking up.',
    icon: 'flame',
    target: 3,
  },
  {
    id: 'streak-7',
    title: 'Week of Song',
    description: 'Hit your daily practice goal 7 days in a row',
    flavour: 'A full week of showing up.',
    icon: 'flame',
    target: 7,
  },
  {
    id: 'streak-30',
    title: 'Month of Music',
    description: 'Hit your daily practice goal 30 days in a row',
    flavour: 'Thirty days. The choir notices.',
    icon: 'crown',
    target: 30,
  },
  {
    id: 'practice-30',
    title: 'Half-Hour Voice',
    description: 'Practice for 30 minutes total',
    flavour: 'Time in the room adds up.',
    icon: 'mic',
    target: 30,
  },
  {
    id: 'practice-120',
    title: 'Two-Hour Ear',
    description: 'Practice for 2 hours total',
    flavour: 'Two hours of real singing time.',
    icon: 'mic',
    target: 120,
  },
  {
    id: 'practice-600',
    title: 'Ten-Hour Choir',
    description: 'Practice for 10 hours total',
    flavour: 'A serious voice in the section.',
    icon: 'mic',
    target: 600,
  },
  {
    id: 'part-soprano',
    title: 'Soprano Spot',
    description: 'Practice as soprano',
    flavour: 'Top line, clear sky.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'part-alto',
    title: 'Alto Spot',
    description: 'Practice as alto',
    flavour: 'The warm middle that holds it together.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'part-tenor',
    title: 'Tenor Spot',
    description: 'Practice as tenor',
    flavour: 'High for the men, bright for the blend.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'part-bass',
    title: 'Bass Spot',
    description: 'Practice as bass',
    flavour: 'The floor the harmony stands on.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'all-parts',
    title: 'Full Quartet',
    description: 'Practice every SATB part',
    flavour: 'You’ve stood on every riser.',
    icon: 'users',
    target: 4,
  },
  {
    id: 'weak-spot-cleared',
    title: 'Weak Spot Cleared',
    description: 'Master a pitch that used to trip you up',
    flavour: 'That note doesn’t own you anymore.',
    icon: 'sparkles',
    target: 1,
  },
  {
    id: 'rank-clef',
    title: 'Clef Reader',
    description: 'Reach the Clef Reader rank',
    flavour: 'The staff is starting to speak.',
    icon: 'star',
    target: 1,
  },
  {
    id: 'rank-anchor',
    title: 'Section Anchor',
    description: 'Reach the Section Anchor rank',
    flavour: 'Others lean on your pitch.',
    icon: 'star',
    target: 1,
  },
  {
    id: 'rank-captain',
    title: 'Choir Captain',
    description: 'Reach the Choir Captain rank',
    flavour: 'You lead the part.',
    icon: 'crown',
    target: 1,
  },
  {
    id: 'locks-50',
    title: 'Fifty Locks',
    description: 'Lock 50 pitches',
    flavour: 'Reps. Pure reps.',
    icon: 'zap',
    target: 50,
  },
  {
    id: 'locks-200',
    title: 'Two Hundred Locks',
    description: 'Lock 200 pitches',
    flavour: 'An ear built note by note.',
    icon: 'zap',
    target: 200,
  },
]

const PART_TROPHY: Record<string, string> = {
  soprano: 'part-soprano',
  alto: 'part-alto',
  tenor: 'part-tenor',
  bass: 'part-bass',
}

export function evaluateAchievements(
  progress: PlayerProgress,
  opts: {
    lastResult?: CardResult
    runSummary?: RunSummary
    levelHadDistractor?: boolean
    mastery?: MasteryState
    now?: string
  } = {},
): { progress: PlayerProgress; unlocked: string[] } {
  const now = opts.now ?? new Date().toISOString()
  const next: PlayerProgress = {
    ...progress,
    achievements: { ...progress.achievements },
    achievementUnlockedAt: { ...progress.achievementUnlockedAt },
    achievementProgress: { ...progress.achievementProgress },
    partsPlayed: [...(progress.partsPlayed ?? [])],
  }
  const unlocked: string[] = []

  const grant = (id: string) => {
    if (!next.achievements[id]) {
      next.achievements[id] = true
      next.achievementUnlockedAt[id] = now
      unlocked.push(id)
    }
  }

  const setProgress = (id: string, value: number, target: number) => {
    next.achievementProgress[id] = Math.min(target, value)
    if (value >= target) grant(id)
  }

  // Locks & speed
  setProgress('first-lock', next.totalLocks >= 1 ? 1 : 0, 1)
  setProgress('octave-ironclad', next.cleanLocks, 10)
  setProgress('locks-50', next.totalLocks, 50)
  setProgress('locks-200', next.totalLocks, 200)
  if (next.fastestLockMs !== null && next.fastestLockMs < 1200) {
    setProgress('lightning-ear', 1, 1)
  }

  // Runs
  setProgress('clean-debut', next.cleanRuns >= 1 ? 1 : 0, 1)
  setProgress('octave-free-run', next.octaveCleanRuns >= 1 ? 1 : 0, 1)
  setProgress('phrase-singer', next.phraseCompletes, 5)
  setProgress('key-hopper', next.keysPlayed.length, 6)
  setProgress('daily-diver', next.dailyCompletes, 3)
  setProgress('daily-regular', next.dailyCompletes, 10)

  // Campaign
  if ((next.levelStars['1'] ?? 0) >= 1) setProgress('campaign-opener', 1, 1)
  if ((next.levelStars['5'] ?? 0) >= 1) setProgress('campaign-halfway', 1, 1)
  if ((next.levelStars['10'] ?? 0) >= 1) setProgress('section-master', 1, 1)
  if (next.distractorThreeStars) setProgress('against-the-choir', 1, 1)

  // Combo
  setProgress('combo-captain', Math.min(4, next.bestCombo), 4)
  setProgress('combo-choir', Math.min(8, next.bestCombo), 8)

  // Streak (goal-based)
  setProgress('streak-3', Math.min(3, next.dailyStreak), 3)
  setProgress('streak-7', Math.min(7, next.dailyStreak), 7)
  setProgress('streak-30', Math.min(30, next.dailyStreak), 30)

  // Practice time (minutes)
  const practiceMin = Math.floor((next.practiceMsAllTime ?? 0) / 60_000)
  setProgress('practice-30', Math.min(30, practiceMin), 30)
  setProgress('practice-120', Math.min(120, practiceMin), 120)
  setProgress('practice-600', Math.min(600, practiceMin), 600)

  // Parts
  for (const part of next.partsPlayed) {
    const id = PART_TROPHY[part]
    if (id) setProgress(id, 1, 1)
  }
  setProgress('all-parts', next.partsPlayed.length, 4)

  // Ranks
  if (['clef', 'anchor', 'pillar', 'captain', 'maestro'].includes(next.rankId)) {
    setProgress('rank-clef', 1, 1)
  }
  if (['anchor', 'pillar', 'captain', 'maestro'].includes(next.rankId)) {
    setProgress('rank-anchor', 1, 1)
  }
  if (['captain', 'maestro'].includes(next.rankId)) {
    setProgress('rank-captain', 1, 1)
  }

  // Weak spot mastered: any pitch cell with mastery >= 0.85 and enough attempts
  if (opts.mastery) {
    const mastered = Object.values(opts.mastery.byPitch ?? {}).some(
      (c) => c.attempts >= 5 && c.mastery >= 0.85 && c.slips >= 1,
    )
    if (mastered) setProgress('weak-spot-cleared', 1, 1)
  }

  if (opts.lastResult) {
    if (opts.lastResult.outcome === 'virtuoso') setProgress('virtuoso-spark', 1, 1)
    if (opts.lastResult.comboAfter >= 4) {
      next.bestCombo = Math.max(next.bestCombo, opts.lastResult.comboAfter)
      setProgress('combo-captain', Math.min(4, next.bestCombo), 4)
      setProgress('combo-choir', Math.min(8, next.bestCombo), 8)
    }
    if (opts.lastResult.lockMs !== null && opts.lastResult.lockMs < 1200) {
      setProgress('lightning-ear', 1, 1)
    }
  }

  if (opts.runSummary) {
    next.bestCombo = Math.max(next.bestCombo, opts.runSummary.bestCombo)
    setProgress('combo-captain', Math.min(4, next.bestCombo), 4)
    setProgress('combo-choir', Math.min(8, next.bestCombo), 8)
    if (
      opts.runSummary.mode === 'campaign' &&
      opts.levelHadDistractor &&
      opts.runSummary.stars === 3
    ) {
      next.distractorThreeStars = true
      setProgress('against-the-choir', 1, 1)
    }
    if (opts.runSummary.mode === 'campaign' && opts.runSummary.levelId === 10) {
      setProgress('section-master', 1, 1)
    }
    if (opts.runSummary.mode === 'campaign' && opts.runSummary.levelId === 1) {
      setProgress('campaign-opener', 1, 1)
    }
    if (opts.runSummary.mode === 'campaign' && opts.runSummary.levelId === 5) {
      setProgress('campaign-halfway', 1, 1)
    }
  }

  // Ensure all-parts progress reflects PART_ORDER length when all played
  if (PART_ORDER.every((p) => next.partsPlayed.includes(p))) {
    setProgress('all-parts', 4, 4)
  }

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

export function achievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id)
}
