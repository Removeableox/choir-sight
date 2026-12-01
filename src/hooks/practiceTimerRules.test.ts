import { describe, expect, it } from 'vitest'
import { shouldCountPracticeTime } from './practiceTimerRules'

describe('shouldCountPracticeTime', () => {
  it('counts only active + visible sessions', () => {
    expect(shouldCountPracticeTime({ sessionActive: true, documentVisible: true })).toBe(true)
  })

  it('does not count hidden tabs', () => {
    expect(shouldCountPracticeTime({ sessionActive: true, documentVisible: false })).toBe(false)
  })

  it('does not count idle / results / home', () => {
    expect(shouldCountPracticeTime({ sessionActive: false, documentVisible: true })).toBe(false)
  })
})
