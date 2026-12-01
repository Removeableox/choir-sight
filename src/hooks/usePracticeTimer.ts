import { useEffect, useRef } from 'react'
import {
  applyPracticeChunk,
  evaluateAchievements,
  playModeToCategory,
  type PlayMode,
  type PlayerProgress,
} from '../lib/game'
import type { MasteryState } from '../lib/mastery/types'
import { shouldCountPracticeTime } from './practiceTimerRules'

const TICK_MS = 1000

/**
 * Counts active practice time only while:
 * - `active` is true (play view with a live run)
 * - the document is visible (not backgrounded / hidden tab)
 * Does not count paused results screens or idle home time.
 */
export function usePracticeTimer(opts: {
  active: boolean
  /** Current run mode — attributes minutes to Daily / Campaign / Free / Weak Spots. */
  mode?: PlayMode | null
  progress: PlayerProgress
  setProgress: (updater: (p: PlayerProgress) => PlayerProgress) => void
  mastery?: MasteryState
  onGoalReached?: () => void
  onUnlocked?: (ids: string[]) => void
}) {
  const { active, setProgress } = opts
  const lastTick = useRef<number | null>(null)
  const visible = useRef(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true,
  )
  const sessionStarted = useRef(false)
  const onGoalReachedRef = useRef(opts.onGoalReached)
  const onUnlockedRef = useRef(opts.onUnlocked)
  const setProgressRef = useRef(setProgress)
  const masteryRef = useRef(opts.mastery)
  const modeRef = useRef(opts.mode)
  onGoalReachedRef.current = opts.onGoalReached
  onUnlockedRef.current = opts.onUnlocked
  setProgressRef.current = setProgress
  masteryRef.current = opts.mastery
  modeRef.current = opts.mode

  useEffect(() => {
    const flushChunk = (chunkMs: number) => {
      if (chunkMs < 50) return
      const category = playModeToCategory(modeRef.current)
      setProgressRef.current((p) => {
        const applied = applyPracticeChunk(p, chunkMs, undefined, category)
        const next: PlayerProgress = {
          ...p,
          practiceByDay: applied.practiceByDay,
          practiceMsAllTime: applied.practiceMsAllTime,
          lastSessionPracticeMs: applied.lastSessionPracticeMs,
          dailyStreak: applied.dailyStreak,
          lastDailyDate: applied.lastDailyDate,
          longestGoalStreak: applied.longestGoalStreak,
          practiceByCategory: applied.practiceByCategory,
          practiceCategoryByDay: applied.practiceCategoryByDay,
        }
        const { progress: withAch, unlocked } = evaluateAchievements(next, {
          mastery: masteryRef.current,
        })
        if (unlocked.length) onUnlockedRef.current?.(unlocked)
        if (applied.goalJustReached) onGoalReachedRef.current?.()
        return withAch
      })
    }

    const onVis = () => {
      const nowVisible = document.visibilityState === 'visible'
      if (!nowVisible && visible.current && lastTick.current !== null) {
        const chunk = Date.now() - lastTick.current
        lastTick.current = null
        if (active) flushChunk(chunk)
      }
      visible.current = nowVisible
      if (nowVisible && active) {
        lastTick.current = Date.now()
      }
    }
    document.addEventListener('visibilitychange', onVis)

    if (!active) {
      if (lastTick.current !== null) {
        const chunk = Date.now() - lastTick.current
        lastTick.current = null
        flushChunk(chunk)
      }
      sessionStarted.current = false
      document.removeEventListener('visibilitychange', onVis)
      return
    }

    if (!sessionStarted.current) {
      sessionStarted.current = true
      setProgressRef.current((p) => ({ ...p, lastSessionPracticeMs: 0 }))
    }
    lastTick.current = Date.now()

    const id = window.setInterval(() => {
      const docVisible = visible.current && document.visibilityState === 'visible'
      if (!shouldCountPracticeTime({ sessionActive: true, documentVisible: docVisible })) {
        lastTick.current = null
        return
      }
      const now = Date.now()
      const prev = lastTick.current ?? now
      lastTick.current = now
      flushChunk(now - prev)
    }, TICK_MS)

    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
      if (lastTick.current !== null) {
        const chunk = Date.now() - lastTick.current
        lastTick.current = null
        flushChunk(chunk)
      }
    }
  }, [active])
}
