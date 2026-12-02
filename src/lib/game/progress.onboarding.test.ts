/** @vitest-environment jsdom */
import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { hasStoredProgress, loadProgress, STORAGE_KEY } from './progress'

describe('progress onboarding restore', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    localStorage.clear()
  })

  it('does not re-welcome a singer with locks when onboardingComplete is false', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        onboardingComplete: false,
        totalLocks: 12,
        xp: 200,
        unlockedLevels: [1, 2],
      }),
    )
    expect(hasStoredProgress()).toBe(true)
    expect(loadProgress().onboardingComplete).toBe(true)
  })

  it('keeps mid-welcome false when there is no practice yet', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        onboardingComplete: false,
        totalLocks: 0,
        xp: 0,
        unlockedLevels: [1],
      }),
    )
    expect(loadProgress().onboardingComplete).toBe(false)
  })
})
