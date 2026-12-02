import type { CardOutcome, CardResult, RatingTier, RunSummary, RunState } from './types'
import { rankFromXp } from './ranks'
import { legendItemForOutcome } from './resultPips'

export const TIER_XP: Record<RatingTier, number> = {
  virtuoso: 100,
  lockedIn: 70,
  steady: 50,
  assisted: 20,
}

export const VIRTUOSO_MS = 1500
export const LOCKED_IN_MS = 3500

export function rateLock(opts: {
  lockMs: number
  assisted: boolean
  octaveSlip: boolean
}): { tier: RatingTier; outcome: CardOutcome } {
  if (opts.octaveSlip) {
    return { tier: opts.assisted ? 'assisted' : 'steady', outcome: 'slip' }
  }
  if (opts.assisted) {
    return { tier: 'assisted', outcome: 'assisted' }
  }
  if (opts.lockMs < VIRTUOSO_MS) {
    return { tier: 'virtuoso', outcome: 'virtuoso' }
  }
  if (opts.lockMs < LOCKED_IN_MS) {
    return { tier: 'lockedIn', outcome: 'lockedIn' }
  }
  return { tier: 'steady', outcome: 'steady' }
}

export function comboMultiplier(combo: number): number {
  if (combo >= 4) return 4
  if (combo >= 3) return 3
  if (combo >= 2) return 2
  return 1
}

/**
 * Apply a completed card to run state. Clean locks grow combo;
 * octave slips reset combo to 0 after awarding base XP (no mult).
 */
export function scoreCard(
  run: RunState,
  opts: {
    lockMs: number | null
    assisted: boolean
    octaveSlip: boolean
    skipped?: boolean
  },
): { run: RunState; result: CardResult; xpPop: number; mult: number } {
  if (opts.skipped || opts.lockMs === null) {
    const result: CardResult = {
      outcome: 'skipped',
      tier: null,
      xp: 0,
      lockMs: null,
      octaveSlip: false,
      assisted: false,
      comboAfter: 0,
    }
    return {
      run: {
        ...run,
        combo: 0,
        cardIndex: run.cardIndex + 1,
        results: [...run.results, result],
      },
      result,
      xpPop: 0,
      mult: 1,
    }
  }

  const { tier, outcome } = rateLock({
    lockMs: opts.lockMs,
    assisted: opts.assisted,
    octaveSlip: opts.octaveSlip,
  })

  let nextCombo = run.combo
  if (opts.octaveSlip) {
    nextCombo = 0
  } else if (!opts.assisted) {
    nextCombo = run.combo + 1
  } else {
    // Assisted still counts as a lock but doesn't grow combo
    nextCombo = run.combo
  }

  const base = TIER_XP[tier]
  // Combo after this lock drives the award multiplier
  const awardMult = opts.octaveSlip ? 1 : comboMultiplier(nextCombo)
  const xp = Math.round(base * (opts.octaveSlip ? 0.5 : awardMult))

  const result: CardResult = {
    outcome,
    tier,
    xp,
    lockMs: opts.lockMs,
    octaveSlip: opts.octaveSlip,
    assisted: opts.assisted,
    comboAfter: nextCombo,
  }

  const next: RunState = {
    ...run,
    combo: nextCombo,
    bestCombo: Math.max(run.bestCombo, nextCombo),
    score: run.score + xp,
    xpEarned: run.xpEarned + xp,
    octaveSlips: run.octaveSlips + (opts.octaveSlip ? 1 : 0),
    cardIndex: run.cardIndex + 1,
    results: [...run.results, result],
  }

  return { run: next, result, xpPop: xp, mult: awardMult }
}

/**
 * Stars for a finished run:
 * 3 = ≥80% clean (no slip, no assist) AND 0 octave slips AND avg lock < 3.5s (when timed)
 * 2 = ≥60% clean OR 0 slips with mostly steady locks
 * 1 = completed the run
 * 0 = abandoned (caller decides)
 */
export function calculateStars(results: CardResult[]): 0 | 1 | 2 | 3 {
  if (results.length === 0) return 0
  const completed = results.filter((r) => r.outcome !== 'skipped')
  if (completed.length === 0) return 1

  const slips = completed.filter((r) => r.octaveSlip).length
  const clean = completed.filter(
    (r) => !r.octaveSlip && !r.assisted && r.outcome !== 'skipped',
  ).length
  const cleanRatio = clean / completed.length
  const timed = completed.filter((r) => r.lockMs !== null)
  const avgMs =
    timed.length > 0
      ? timed.reduce((a, r) => a + (r.lockMs ?? 0), 0) / timed.length
      : Infinity

  if (slips === 0 && cleanRatio >= 0.8 && avgMs < LOCKED_IN_MS) return 3
  if (slips === 0 && cleanRatio >= 0.6) return 2
  if (slips <= 1 && cleanRatio >= 0.5) return 2
  return 1
}

export function summarizeRun(
  run: RunState,
  playerXpAfter: number,
  opts: { headline?: string | null; subline?: string | null } = {},
): RunSummary {
  const timed = run.results.filter((r) => r.lockMs !== null)
  const avgLockSec =
    timed.length > 0
      ? timed.reduce((a, r) => a + (r.lockMs ?? 0), 0) / timed.length / 1000
      : null
  const rank = rankFromXp(playerXpAfter)
  const noteCount = run.results.length
  const sheetDefaults =
    run.mode === 'sheet'
      ? {
          headline: opts.headline?.trim() || 'Sing from a score',
          subline:
            opts.subline?.trim() ||
            `${noteCount} note${noteCount === 1 ? '' : 's'} · your part`,
        }
      : { headline: opts.headline ?? null, subline: opts.subline ?? null }
  return {
    mode: run.mode,
    levelId: run.levelId,
    seed: run.seed,
    stars: calculateStars(run.results),
    score: run.score,
    xpEarned: run.xpEarned,
    avgLockSec,
    bestCombo: run.bestCombo,
    octaveSlips: run.octaveSlips,
    results: run.results,
    rankTitle: rank.title,
    bearing: rank.bearing,
    completedAt: Date.now(),
    headline: sheetDefaults.headline,
    subline: sheetDefaults.subline,
  }
}

export function createRun(opts: {
  mode: RunState['mode']
  levelId: number | null
  seed: string
  cardCount: number
}): RunState {
  return {
    mode: opts.mode,
    levelId: opts.levelId,
    seed: opts.seed,
    cardCount: opts.cardCount,
    cardIndex: 0,
    results: [],
    combo: 0,
    bestCombo: 0,
    score: 0,
    xpEarned: 0,
    octaveSlips: 0,
    startedAt: Date.now(),
  }
}

/** Daily shareable emoji grid — one glyph per card (matches pip legend colours). */
export function emojiResultGrid(results: CardResult[]): string {
  return results.map((r) => legendItemForOutcome(r.outcome).emoji).join('')
}
