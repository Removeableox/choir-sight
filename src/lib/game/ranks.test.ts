import { describe, expect, it } from 'vitest'
import { CHOIR_RANKS, rankFromXp } from './ranks'
import { CAMPAIGN_LEVELS } from './campaign'

describe('part-neutral copy', () => {
  it('has no bass-centric rank titles', () => {
    for (const r of CHOIR_RANKS) {
      expect(r.title.toLowerCase()).not.toMatch(/\bbass\b/)
    }
    expect(rankFromXp(2000).title).toBe('Section Pillar')
  })

  it('has no bass-centric campaign titles', () => {
    for (const l of CAMPAIGN_LEVELS) {
      expect(l.title.toLowerCase()).not.toMatch(/\bbass\b/)
      expect(l.blurb.toLowerCase()).not.toMatch(/bass tune/)
    }
    expect(CAMPAIGN_LEVELS.find((l) => l.id === 2)?.title).toBe('Line Basics')
  })
})
