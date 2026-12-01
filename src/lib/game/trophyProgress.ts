import { ACHIEVEMENTS } from './achievements'
import type { AchievementDef, PlayerProgress } from './types'

/** Plain-language progress toward a trophy for hub / collection UI. */
export function describeTrophyProgress(
  def: AchievementDef,
  progress: PlayerProgress,
): string | null {
  if (progress.achievements[def.id]) return null
  const cur = progress.achievementProgress[def.id] ?? 0
  const t = def.target

  switch (def.id) {
    case 'first-lock':
      return cur >= 1 ? null : 'Sing and lock any note'
    case 'clean-debut':
      return 'Finish a run with no skips and no wrong-octave notes'
    case 'octave-ironclad':
      return `${Math.min(cur, t)} / ${t} clean locks`
    case 'octave-free-run':
      return 'Finish a full run without any wrong-octave notes'
    case 'lightning-ear':
      return 'Lock a note in under 1.2 seconds'
    case 'virtuoso-spark':
      return 'Nail a lightning-fast Instant lock'
    case 'against-the-choir':
      return 'Earn 3 stars on a level with the other parts playing'
    case 'phrase-singer':
      return `${Math.min(cur, t)} / ${t} short melodies finished`
    case 'key-hopper':
      return `${Math.min(cur, t)} / ${t} different keys practiced`
    case 'daily-diver':
      return `${Math.min(cur, t)} / ${t} Daily Runs finished`
    case 'daily-regular':
      return `${Math.min(cur, t)} / ${t} Daily Runs finished`
    case 'section-master':
      return 'Clear Campaign Level 10'
    case 'campaign-opener':
      return 'Clear Campaign Level 1'
    case 'campaign-halfway':
      return 'Clear Campaign Level 5'
    case 'combo-captain':
      return `Best combo ×${Math.min(progress.bestCombo ?? 0, t)} / ×${t}`
    case 'combo-choir':
      return `Best combo ×${Math.min(progress.bestCombo ?? 0, t)} / ×${t}`
    case 'streak-3':
    case 'streak-7':
    case 'streak-30':
      return `${Math.min(progress.dailyStreak, t)} / ${t} day streak`
    case 'practice-30':
    case 'practice-120':
    case 'practice-600':
      return `${Math.min(cur, t)} / ${t} min practiced`
    case 'part-soprano':
    case 'part-alto':
    case 'part-tenor':
    case 'part-bass':
      return def.description
    case 'all-parts':
      return `${Math.min(cur, t)} / ${t} voice parts practiced`
    case 'weak-spot-cleared':
      return 'Master a pitch that used to trip you up'
    case 'rank-clef':
    case 'rank-anchor':
    case 'rank-captain':
      return def.description
    case 'locks-50':
    case 'locks-200':
      return `${Math.min(cur, t)} / ${t} notes locked`
    default:
      if (t <= 1) return def.description
      return `${Math.min(cur, t)} / ${t}`
  }
}

export function nextTrophy(progress: PlayerProgress): AchievementDef | null {
  return ACHIEVEMENTS.find((a) => !progress.achievements[a.id]) ?? null
}
