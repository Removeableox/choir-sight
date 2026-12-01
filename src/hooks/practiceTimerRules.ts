/** Pure rules for active practice timing (unit-tested). */
export function shouldCountPracticeTime(opts: {
  sessionActive: boolean
  documentVisible: boolean
}): boolean {
  return opts.sessionActive && opts.documentVisible
}
