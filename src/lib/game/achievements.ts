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
import { normalizeUnlockIso, unlockIsoForMoment } from './appDay'

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-lock',
    title: 'First Lock',
    description: 'Sing and lock your first written note',
    flavour: 'The staff just answered back.',
    icon: 'sparkles',
    target: 1,
  },
  {
    id: 'clean-debut',
    title: 'Clean Debut',
    description: 'Finish a run with no skips and no wrong-octave notes',
    flavour: 'Straight through — every note yours.',
    icon: 'shield',
    target: 1,
  },
  {
    id: 'octave-ironclad',
    title: 'Octave Ironclad',
    description: 'Lock 10 notes cleanly, each in the right octave',
    flavour: 'Your register stays put.',
    icon: 'shield',
    target: 10,
  },
  {
    id: 'octave-free-run',
    title: 'True Pitch',
    description: 'Finish a full run without singing any note in the wrong octave',
    flavour: 'Every note landed where it belongs.',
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
    description: 'Lock a note at the fastest speed rating',
    flavour: 'Blink and it’s already locked.',
    icon: 'star',
    target: 1,
  },
  {
    id: 'against-the-choir',
    title: 'Against the Choir',
    description: 'Earn 3 stars on a campaign level while the other parts are playing',
    flavour: 'You held your line while the room sang elsewhere.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'phrase-singer',
    title: 'Phrase Singer',
    description: 'Finish 5 short melodies (multi-note phrases)',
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
    description: 'Clear the final campaign level (Level 10)',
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
    description: 'Chain 4 clean locks in a row (×4 combo)',
    flavour: 'Don’t break the chain.',
    icon: 'flame',
    target: 4,
  },
  {
    id: 'combo-choir',
    title: 'Combo Choir',
    description: 'Chain 8 clean locks in a row (×8 combo)',
    flavour: 'The room is singing with you.',
    icon: 'flame',
    target: 8,
  },
  {
    id: 'streak-3',
    title: 'Warm Streak',
    description: 'Hit your daily practice-time goal 3 days in a row',
    flavour: 'Three days. The habit is waking up.',
    icon: 'flame',
    target: 3,
  },
  {
    id: 'streak-7',
    title: 'Week of Song',
    description: 'Hit your daily practice-time goal 7 days in a row',
    flavour: 'A full week of showing up.',
    icon: 'flame',
    target: 7,
  },
  {
    id: 'streak-30',
    title: 'Month of Music',
    description: 'Hit your daily practice-time goal 30 days in a row',
    flavour: 'Thirty days. The choir notices.',
    icon: 'crown',
    target: 30,
  },
  {
    id: 'practice-30',
    title: 'Half-Hour Voice',
    description: 'Practice for 30 minutes total (active singing time)',
    flavour: 'Time in the room adds up.',
    icon: 'mic',
    target: 30,
  },
  {
    id: 'practice-120',
    title: 'Two-Hour Ear',
    description: 'Practice for 2 hours total (active singing time)',
    flavour: 'Two hours of real singing time.',
    icon: 'mic',
    target: 120,
  },
  {
    id: 'practice-600',
    title: 'Ten-Hour Choir',
    description: 'Practice for 10 hours total (active singing time)',
    flavour: 'A serious voice in the section.',
    icon: 'mic',
    target: 600,
  },
  {
    id: 'part-soprano',
    title: 'Soprano Spot',
    description: 'Practice while singing the soprano part',
    flavour: 'Top line, clear sky.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'part-alto',
    title: 'Alto Spot',
    description: 'Practice while singing the alto part',
    flavour: 'The warm middle that holds it together.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'part-tenor',
    title: 'Tenor Spot',
    description: 'Practice while singing the tenor part',
    flavour: 'High for the men, bright for the blend.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'part-bass',
    title: 'Bass Spot',
    description: 'Practice while singing the bass part',
    flavour: 'The floor the harmony stands on.',
    icon: 'users',
    target: 1,
  },
  {
    id: 'all-parts',
    title: 'Full Quartet',
    description: 'Practice as soprano, alto, tenor, and bass',
    flavour: 'You’ve stood on every riser.',
    icon: 'users',
    target: 4,
  },
  {
    id: 'weak-spot-cleared',
    title: 'Weak Spot Cleared',
    description: 'Get solid on a pitch that used to trip you up',
    flavour: 'That note doesn’t own you anymore.',
    icon: 'sparkles',
    target: 1,
  },
  {
    id: 'rank-clef',
    title: 'Clef Reader',
    description: 'Reach the Clef Reader rank (earn enough XP)',
    flavour: 'The staff is starting to speak.',
    icon: 'star',
    target: 1,
  },
  {
    id: 'rank-anchor',
    title: 'Section Anchor',
    description: 'Reach the Section Anchor rank (earn enough XP)',
    flavour: 'Others lean on your pitch.',
    icon: 'star',
    target: 1,
  },
  {
    id: 'rank-captain',
    title: 'Choir Captain',
    description: 'Reach the Choir Captain rank (earn enough XP)',
    flavour: 'You lead the part.',
    icon: 'crown',
    target: 1,
  },
  {
    id: 'locks-50',
    title: 'Fifty Locks',
    description: 'Lock 50 notes',
    flavour: 'Reps. Pure reps.',
    icon: 'zap',
    target: 50,
  },
  {
    id: 'locks-200',
    title: 'Two Hundred Locks',
    description: 'Lock 200 notes',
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
  const clock = opts.now ? new Date(opts.now) : new Date()
  const unlockStamp = unlockIsoForMoment(
    Number.isNaN(clock.getTime()) ? new Date() : clock,
  )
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
      next.achievementUnlockedAt[id] = unlockStamp
      unlocked.push(id)
    } else if (!next.achievementUnlockedAt[id]) {
      // Older saves marked unlocked without a date — backfill on the Toronto calendar day.
      next.achievementUnlockedAt[id] = unlockStamp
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

  // Any trophy already marked unlocked must have an unlock date (legacy saves),
  // and UTC-evening stamps are rewritten onto the America/Toronto calendar day.
  for (const def of ACHIEVEMENTS) {
    if (!next.achievements[def.id]) continue
    const prev = next.achievementUnlockedAt[def.id]
    if (!prev) {
      next.achievementUnlockedAt[def.id] = unlockStamp
    } else {
      next.achievementUnlockedAt[def.id] = normalizeUnlockIso(prev)
    }
  }

  return { progress: next, unlocked }
}

/** Every unlocked trophy has a date; used by UI + tests. */
export function everyUnlockedHasDate(progress: PlayerProgress): boolean {
  return ACHIEVEMENTS.every(
    (a) => !progress.achievements[a.id] || Boolean(progress.achievementUnlockedAt[a.id]),
  )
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
