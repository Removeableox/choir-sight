import { describe, expect, it } from 'vitest'
import {
  calculateStars,
  comboMultiplier,
  createRun,
  emojiResultGrid,
  rateLock,
  scoreCard,
  summarizeRun,
  TIER_XP,
} from './scoring'
import type { CardResult } from './types'

describe('rating tiers', () => {
  it('awards virtuoso under 1.5s without hint/slip', () => {
    expect(rateLock({ lockMs: 1200, assisted: false, octaveSlip: false }).tier).toBe('virtuoso')
    expect(TIER_XP.virtuoso).toBe(100)
  })

  it('awards lockedIn under 3.5s', () => {
    expect(rateLock({ lockMs: 2800, assisted: false, octaveSlip: false }).tier).toBe('lockedIn')
  })

  it('marks assisted when a hint was used', () => {
    expect(rateLock({ lockMs: 900, assisted: true, octaveSlip: false })).toEqual({
      tier: 'assisted',
      outcome: 'assisted',
    })
  })

  it('flags octave slip outcome', () => {
    expect(rateLock({ lockMs: 2000, assisted: false, octaveSlip: true }).outcome).toBe('slip')
  })
})

describe('combo & XP', () => {
  it('builds combo multipliers and resets on octave slip', () => {
    expect(comboMultiplier(1)).toBe(1)
    expect(comboMultiplier(2)).toBe(2)
    expect(comboMultiplier(4)).toBe(4)

    let run = createRun({ mode: 'campaign', levelId: 1, seed: 't', cardCount: 5 })
    let r = scoreCard(run, { lockMs: 1000, assisted: false, octaveSlip: false })
    expect(r.run.combo).toBe(1)
    run = r.run
    r = scoreCard(run, { lockMs: 1000, assisted: false, octaveSlip: false })
    expect(r.run.combo).toBe(2)
    expect(r.xpPop).toBeGreaterThan(TIER_XP.virtuoso)
    run = r.run
    r = scoreCard(run, { lockMs: 2000, assisted: false, octaveSlip: true })
    expect(r.run.combo).toBe(0)
    expect(r.run.octaveSlips).toBe(1)
  })
})

describe('stars', () => {
  const make = (partial: Partial<CardResult>): CardResult => ({
    outcome: 'steady',
    tier: 'steady',
    xp: 50,
    lockMs: 2000,
    octaveSlip: false,
    assisted: false,
    comboAfter: 1,
    ...partial,
  })

  it('gives 3 stars for fast clean runs', () => {
    const results = Array.from({ length: 5 }, () =>
      make({ outcome: 'virtuoso', tier: 'virtuoso', lockMs: 1200 }),
    )
    expect(calculateStars(results)).toBe(3)
  })

  it('drops to 1 star with many slips', () => {
    const results = Array.from({ length: 5 }, () =>
      make({ outcome: 'slip', octaveSlip: true, lockMs: 4000 }),
    )
    expect(calculateStars(results)).toBe(1)
  })

  it('builds emoji grids', () => {
    expect(
      emojiResultGrid([
        make({ outcome: 'virtuoso' }),
        make({ outcome: 'slip', octaveSlip: true }),
        make({ outcome: 'assisted', assisted: true }),
      ]),
    ).toBe('🟢🟧🟦')
  })

  it('summarizes a finished run', () => {
    let run = createRun({ mode: 'daily', levelId: null, seed: 'd', cardCount: 3 })
    run = scoreCard(run, { lockMs: 1000, assisted: false, octaveSlip: false }).run
    run = scoreCard(run, { lockMs: 2000, assisted: false, octaveSlip: false }).run
    const summary = summarizeRun(run, 200)
    expect(summary.stars).toBeGreaterThanOrEqual(1)
    expect(summary.xpEarned).toBe(run.xpEarned)
    expect(summary.rankTitle.length).toBeGreaterThan(0)
  })

  it('uses piece title headline for sheet runs', () => {
    let run = createRun({ mode: 'sheet', levelId: null, seed: 's', cardCount: 12 })
    for (let i = 0; i < 12; i++) {
      run = scoreCard(run, { lockMs: 1000, assisted: false, octaveSlip: false }).run
    }
    const summary = summarizeRun(run, 200, {
      headline: 'O Come, All Ye Faithful',
      subline: '12 notes · Bass · Note practice',
    })
    expect(summary.headline).toBe('O Come, All Ye Faithful')
    expect(summary.subline).toContain('12 notes')
    expect(summary.results).toHaveLength(12)
    expect(summary.rankTitle.length).toBeGreaterThan(0)
  })
})
