/**
 * Shared calendar day for Daily Run seeds, practice-goal streaks, and trophy unlocks.
 * America/Toronto so the day does not roll at 19:00 Eastern (UTC midnight).
 */
export const APP_TIMEZONE = 'America/Toronto'

/** YYYY-MM-DD in the app timezone (America/Toronto). */
export function appDateKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

/** Stable ISO for an app calendar day (noon UTC on that YYYY-MM-DD). */
export function unlockIsoFromAppDay(dateKey: string): string {
  return `${dateKey}T12:00:00.000Z`
}

/** Unlock timestamp for “now” on the America/Toronto calendar. */
export function unlockIsoForMoment(d: Date = new Date()): string {
  return unlockIsoFromAppDay(appDateKey(d))
}

/**
 * If a stored unlock ISO was stamped on UTC’s calendar (evening Eastern → next UTC day),
 * rewrite it to the Toronto day of that same instant. Same-day historical dates stay put.
 */
export function normalizeUnlockIso(iso: string): string {
  const instant = new Date(iso)
  if (Number.isNaN(instant.getTime())) return iso
  const torontoDay = appDateKey(instant)
  const utcDay = instant.toISOString().slice(0, 10)
  if (utcDay !== torontoDay) return unlockIsoFromAppDay(torontoDay)
  return iso
}

/** Friend-facing unlock date on the America/Toronto calendar. */
export function formatUnlockDate(iso: string | undefined): string | null {
  if (!iso) return null
  try {
    const normalized = normalizeUnlockIso(iso)
    const key = normalized.slice(0, 10)
    const [y, m, day] = key.split('-').map(Number)
    if (!y || !m || !day) return null
    return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    })
  } catch {
    return null
  }
}
