/**
 * Shared calendar day for Daily Run seeds and practice-goal streaks.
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
