import { describe, expect, it } from 'vitest'
import { APP_TIMEZONE, appDateKey } from './appDay'
import { buildDailyRun } from './daily'
import { localDateKey } from './practiceTime'

describe('America/Toronto app day', () => {
  it('at 2026-11-30T19:10-05:00 the daily date is still 2026-11-30', () => {
    // 19:10 Eastern Standard Time = 00:10 UTC on Dec 1 — UTC day already flipped.
    const eveningToronto = new Date('2026-11-30T19:10:00-05:00')
    expect(eveningToronto.toISOString()).toBe('2026-12-01T00:10:00.000Z')
    expect(appDateKey(eveningToronto)).toBe('2026-11-30')
    expect(localDateKey(eveningToronto)).toBe('2026-11-30')
    expect(buildDailyRun(appDateKey(eveningToronto)).seed).toBe('choir-daily-2026-11-30')
  })

  it('flips to the next day after Toronto midnight', () => {
    const afterMidnight = new Date('2026-12-01T00:10:00-05:00')
    expect(appDateKey(afterMidnight)).toBe('2026-12-01')
  })

  it('exports America/Toronto as the shared app timezone', () => {
    expect(APP_TIMEZONE).toBe('America/Toronto')
  })
})
