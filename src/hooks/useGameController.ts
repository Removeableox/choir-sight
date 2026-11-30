import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CAMPAIGN_LEVELS,
  applyXp,
  buildDailyRun,
  createRun,
  defaultProgress,
  evaluateAchievements,
  getLevel,
  isLevelUnlocked,
  loadProgress,
  rankFromXp,
  recordLevelStars,
  saveProgress,
  scoreCard,
  summarizeRun,
  trackKeyPlayed,
  updateDailyStreak,
  utcDateKey,
  xpProgressInLevel,
  type LevelConfig,
  type PlayerProgress,
  type RunState,
  type RunSummary,
} from '../lib/game'
import type { KeyId, ModeId, PartId } from '../lib/music/types'
import type { CardCompleteInfo } from './usePracticeSession'

export type { CardCompleteInfo }

export type AppView = 'home' | 'play' | 'results'

declare global {
  interface Window {
    __choirSightGame?: {
      goHome: () => void
      startLevel: (id: number) => unknown
      forceResults: () => void
      getView: () => AppView
    }
  }
}

export function useGameController() {
  const [view, setView] = useState<AppView>('home')
  const [progress, setProgress] = useState<PlayerProgress>(() =>
    typeof window !== 'undefined' ? loadProgress() : defaultProgress(),
  )
  const [run, setRun] = useState<RunState | null>(null)
  const [summary, setSummary] = useState<RunSummary | null>(null)
  const [dailyCards, setDailyCards] = useState(() => buildDailyRun().cards)
  const [dailySeed, setDailySeed] = useState(() => buildDailyRun().seed)
  const [activeLevel, setActiveLevel] = useState<LevelConfig | null>(null)
  const [xpPop, setXpPop] = useState<{ xp: number; tier: string; mult: number } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [lastUnlockedAchievements, setLastUnlockedAchievements] = useState<string[]>([])

  useEffect(() => {
    saveProgress(progress)
  }, [progress])

  const rank = useMemo(() => rankFromXp(progress.xp), [progress.xp])
  const xpBar = useMemo(() => xpProgressInLevel(progress.xp), [progress.xp])

  const persist = useCallback((updater: (p: PlayerProgress) => PlayerProgress) => {
    setProgress((p) => {
      const next = updater(p)
      saveProgress(next)
      return next
    })
  }, [])

  const startCampaign = useCallback(
    (levelId: number) => {
      const level = getLevel(levelId)
      if (!level) return null
      if (!isLevelUnlocked(levelId, progress.unlockedLevels, progress.unlockAll)) return null
      const seed = `campaign-${levelId}-${Date.now()}`
      const nextRun = createRun({
        mode: 'campaign',
        levelId,
        seed,
        cardCount: level.cards,
      })
      setActiveLevel(level)
      setRun(nextRun)
      setSummary(null)
      setView('play')
      return { level, run: nextRun }
    },
    [progress.unlockedLevels, progress.unlockAll],
  )

  const startDaily = useCallback(() => {
    const today = utcDateKey()
    const built = buildDailyRun(today)
    setDailyCards(built.cards)
    setDailySeed(built.seed)
    const nextRun = createRun({
      mode: 'daily',
      levelId: null,
      seed: built.seed,
      cardCount: 7,
    })
    setActiveLevel(null)
    setRun(nextRun)
    setSummary(null)
    setView('play')
    return { cards: built.cards, run: nextRun }
  }, [])

  const startFree = useCallback(() => {
    const nextRun = createRun({
      mode: 'free',
      levelId: null,
      seed: `free-${Date.now()}`,
      cardCount: 999,
    })
    setActiveLevel(null)
    setRun(nextRun)
    setSummary(null)
    setView('play')
    return nextRun
  }, [])

  const finishRun = useCallback(
    (finished: RunState, level: LevelConfig | null) => {
      let nextProgress = { ...progress }
      nextProgress = applyXp(nextProgress, finished.xpEarned)
      if (finished.mode === 'campaign' && finished.levelId) {
        const stars = summarizeRun(finished, nextProgress.xp).stars
        nextProgress = recordLevelStars(nextProgress, finished.levelId, stars)
        if (level?.mode === 'phrase') {
          nextProgress = {
            ...nextProgress,
            phraseCompletes: nextProgress.phraseCompletes + 1,
          }
        }
      }
      if (finished.mode === 'daily') {
        const today = utcDateKey()
        const streak = updateDailyStreak(
          nextProgress.lastDailyDate,
          today,
          nextProgress.dailyStreak,
        )
        const stars = summarizeRun(finished, nextProgress.xp).stars
        nextProgress = {
          ...nextProgress,
          dailyStreak: streak,
          lastDailyDate: today,
          dailyCompletes: nextProgress.dailyCompletes + 1,
          todayBestScore: Math.max(nextProgress.todayBestScore, finished.score),
          todayBestStars: Math.max(nextProgress.todayBestStars, stars) as 0 | 1 | 2 | 3,
          phraseCompletes: nextProgress.phraseCompletes + 1,
        }
      }
      if (finished.mode === 'free' && level?.mode === 'phrase') {
        /* free phrase tracked per card */
      }

      const summaryOut = summarizeRun(finished, nextProgress.xp)
      const { progress: withAch, unlocked } = evaluateAchievements(nextProgress, {
        runSummary: summaryOut,
        levelHadDistractor: level?.distractor ?? finished.mode === 'daily',
      })
      setProgress(withAch)
      saveProgress(withAch)
      setLastUnlockedAchievements(unlocked)
      setSummary(summaryOut)
      setView('results')
    },
    [progress],
  )

  const handleCardComplete = useCallback(
    (info: CardCompleteInfo, practiceKeyId: KeyId, practiceMode: ModeId) => {
      setRun((current) => {
        if (!current) return current
        const scored = scoreCard(current, {
          lockMs: info.lockMs,
          assisted: info.assisted,
          octaveSlip: info.octaveSlip,
        })
        setXpPop({
          xp: scored.xpPop,
          tier: scored.result.tier ?? 'steady',
          mult: scored.mult,
        })
        window.setTimeout(() => setXpPop(null), 900)

        persist((p) => {
          let next = trackKeyPlayed(p, practiceKeyId)
          next = {
            ...next,
            totalLocks: next.totalLocks + 1,
            cleanLocks:
              !info.octaveSlip && !info.assisted ? next.cleanLocks + 1 : next.cleanLocks,
            fastestLockMs:
              next.fastestLockMs === null
                ? info.lockMs
                : Math.min(next.fastestLockMs, info.lockMs),
          }
          if (practiceMode === 'phrase' && scored.run.cardIndex >= scored.run.cardCount) {
            next = { ...next, phraseCompletes: next.phraseCompletes + 1 }
          }
          const { progress: withAch, unlocked } = evaluateAchievements(next, {
            lastResult: scored.result,
          })
          if (unlocked.length) setLastUnlockedAchievements(unlocked)
          return withAch
        })

        const done =
          current.mode !== 'free' && scored.run.cardIndex >= scored.run.cardCount
        if (done) {
          window.setTimeout(() => finishRun(scored.run, activeLevel), 600)
        }
        return scored.run
      })
    },
    [activeLevel, finishRun, persist],
  )

  const skipCard = useCallback(() => {
    setRun((current) => {
      if (!current) return current
      const scored = scoreCard(current, {
        lockMs: null,
        assisted: false,
        octaveSlip: false,
        skipped: true,
      })
      const done =
        current.mode !== 'free' && scored.run.cardIndex >= scored.run.cardCount
      if (done) {
        window.setTimeout(() => finishRun(scored.run, activeLevel), 400)
      }
      return scored.run
    })
  }, [activeLevel, finishRun])

  const setPreferredPart = useCallback(
    (part: PartId) => {
      persist((p) => ({ ...p, preferredPart: part }))
    },
    [persist],
  )

  const toggleUnlockAll = useCallback(() => {
    persist((p) => ({ ...p, unlockAll: !p.unlockAll }))
  }, [persist])

  const goHome = useCallback(() => {
    setView('home')
    setRun(null)
    setSummary(null)
    setActiveLevel(null)
  }, [])

  /** Playwright / demo helper to force a results screen without singing. */
  const demoForceResults = useCallback(() => {
    let demoRun = createRun({
      mode: 'campaign',
      levelId: 1,
      seed: 'demo-results',
      cardCount: 5,
    })
    for (let i = 0; i < 5; i++) {
      demoRun = scoreCard(demoRun, {
        lockMs: i === 1 ? 2800 : 1100,
        assisted: i === 3,
        octaveSlip: i === 4,
      }).run
    }
    setActiveLevel(getLevel(1) ?? null)
    setRun(demoRun)
    finishRun(demoRun, getLevel(1) ?? null)
  }, [finishRun])

  useEffect(() => {
    window.__choirSightGame = {
      goHome,
      startLevel: (id: number) => startCampaign(id),
      forceResults: demoForceResults,
      getView: () => view,
    }
    return () => {
      delete window.__choirSightGame
    }
  }, [goHome, startCampaign, demoForceResults, view])

  const campaignConfigForCard = useCallback(
    (level: LevelConfig, cardIndex: number): {
      keyId: KeyId
      mode: ModeId
      phraseLength: 4 | 6
      chromatic: boolean
      distractor: boolean
    } => {
      const keyId = level.keys[cardIndex % level.keys.length]!
      return {
        keyId,
        mode: level.mode,
        phraseLength: level.phraseLength ?? 4,
        chromatic: !!level.chromatic,
        distractor: level.distractor,
      }
    },
    [],
  )

  const dailyConfigForCard = useCallback(
    (cardIndex: number) => {
      const spec = dailyCards[cardIndex] ?? dailyCards[0]!
      return {
        keyId: spec.key,
        mode: spec.mode,
        phraseLength: (spec.phraseLength ?? 4) as 4 | 6,
        chromatic: spec.chromatic,
        distractor: spec.distractor,
      }
    },
    [dailyCards],
  )

  return {
    view,
    setView,
    progress,
    rank,
    xpBar,
    run,
    summary,
    activeLevel,
    xpPop,
    settingsOpen,
    setSettingsOpen,
    lastUnlockedAchievements,
    dailySeed,
    dailyCards,
    levels: CAMPAIGN_LEVELS,
    startCampaign,
    startDaily,
    startFree,
    handleCardComplete,
    skipCard,
    setPreferredPart,
    toggleUnlockAll,
    goHome,
    campaignConfigForCard,
    dailyConfigForCard,
    isUnlocked: (id: number) =>
      isLevelUnlocked(id, progress.unlockedLevels, progress.unlockAll),
  }
}
