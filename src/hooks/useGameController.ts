import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CAMPAIGN_LEVELS,
  applyXp,
  buildDailyRun,
  createRun,
  defaultProgress,
  evaluateAchievements,
  getLevel,
  ingestCardResults,
  isLevelUnlocked,
  loadProgress,
  rankFromXp,
  recordLevelStars,
  saveProgress,
  scoreCard,
  summarizeRun,
  trackKeyPlayed,
  trackPartPlayed,
  appDateKey,
  xpProgressInLevel,
  type LevelConfig,
  type PlayerProgress,
  type RunState,
  type RunSummary,
} from '../lib/game'
import type { KeyId, ModeId, PartId } from '../lib/music/types'
import type { CardCompleteInfo } from './usePracticeSession'

export type { CardCompleteInfo }

export type AppView = 'home' | 'play' | 'results' | 'stats' | 'sheet'

declare global {
  interface Window {
    __choirSightGame?: {
      goHome: () => void
      startLevel: (id: number) => unknown
      forceResults: () => void
      forceLegendResults: () => void
      simulateCampaignRun: (levelId?: number) => void
      simulateDailyRun: () => void
      /** Finish the current sheet run with mixed pip outcomes (capture helper). */
      simulateSheetResults: (opts?: {
        cardCount?: number
        headline?: string | null
        subline?: string | null
      }) => void
      completeOnboarding: (part?: PartId) => void
      getView: () => AppView
      getProgress: () => PlayerProgress
      setRunMeta: (meta: { headline?: string | null; subline?: string | null } | null) => void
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
  const runMetaRef = useRef<{ headline?: string | null; subline?: string | null } | null>(null)

  const setRunMeta = useCallback(
    (meta: { headline?: string | null; subline?: string | null } | null) => {
      runMetaRef.current = meta
    },
    [],
  )

  useEffect(() => {
    saveProgress(progress)
  }, [progress])

  // Catch up trophies from persisted counters (e.g. after an update adds new ones)
  // and rewrite unlock dates onto the America/Toronto calendar when needed.
  // Silent on mount — do not toast a backlog of unlocks when a save is loaded.
  useEffect(() => {
    setProgress((p) => {
      const { progress: withAch, unlocked } = evaluateAchievements(p)
      const datesChanged =
        JSON.stringify(p.achievementUnlockedAt) !==
        JSON.stringify(withAch.achievementUnlockedAt)
      if (!unlocked.length && !datesChanged) return p
      saveProgress(withAch)
      return withAch
    })
    // once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rank = useMemo(() => rankFromXp(progress.xp), [progress.xp])
  const xpBar = useMemo(() => xpProgressInLevel(progress.xp), [progress.xp])

  const persist = useCallback((updater: (p: PlayerProgress) => PlayerProgress) => {
    setProgress((p) => {
      const next = updater(p)
      saveProgress(next)
      return next
    })
  }, [])

  const setDailyGoalMinutes = useCallback(
    (minutes: number) => {
      const clamped = Math.max(1, Math.min(180, Math.round(minutes)))
      persist((p) => ({ ...p, dailyGoalMinutes: clamped }))
    },
    [persist],
  )

  const dismissGoalStreakNotice = useCallback(() => {
    persist((p) => ({ ...p, goalStreakNoticeSeen: true }))
  }, [persist])

  const clearLastUnlocked = useCallback(() => {
    setLastUnlockedAchievements([])
  }, [])

  const notePartPlayed = useCallback(
    (part: PartId) => {
      persist((p) => {
        const tracked = trackPartPlayed(p, part)
        if (tracked === p) return p
        const { progress: withAch, unlocked } = evaluateAchievements(tracked)
        if (unlocked.length) setLastUnlockedAchievements(unlocked)
        return withAch
      })
    },
    [persist],
  )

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
    const today = appDateKey()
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

  const startWeakSpots = useCallback(() => {
    const nextRun = createRun({
      mode: 'weakspots',
      levelId: null,
      seed: `weak-${Date.now()}`,
      cardCount: 8,
    })
    setActiveLevel(null)
    setRun(nextRun)
    setSummary(null)
    setView('play')
    return nextRun
  }, [])

  const startLines = useCallback(() => {
    const nextRun = createRun({
      mode: 'lines',
      levelId: null,
      seed: `lines-${Date.now()}`,
      cardCount: 8,
    })
    setActiveLevel(null)
    setRun(nextRun)
    setSummary(null)
    setView('play')
    return nextRun
  }, [])

  const goSheet = useCallback(() => {
    setView('sheet')
    setRun(null)
    setSummary(null)
    setActiveLevel(null)
  }, [])

  const startSheet = useCallback((cardCount: number) => {
    const nextRun = createRun({
      mode: 'sheet',
      levelId: null,
      seed: `sheet-${Date.now()}`,
      cardCount: Math.max(1, cardCount),
    })
    setActiveLevel(null)
    setRun(nextRun)
    setSummary(null)
    setView('play')
    return nextRun
  }, [])

  const goStats = useCallback(() => {
    setView('stats')
    setRun(null)
    setSummary(null)
    setActiveLevel(null)
  }, [])

  const replaceProgress = useCallback((p: PlayerProgress) => {
    setProgress(p)
    saveProgress(p)
  }, [])

  /**
   * Finish a run using the latest progress snapshot (functional update) so we
   * never wipe mid-run lock counters / achievements from handleCardComplete.
   * Summary/view updates are scheduled from inside the updater so they always
   * see the computed RunSummary (outer mutation was unreliable under Strict Mode).
   */
  const finishRun = useCallback(
    (
      finished: RunState,
      level: LevelConfig | null,
      opts: {
        ingestLocks?: boolean
        headline?: string | null
        subline?: string | null
      } = {},
    ) => {
      setProgress((current) => {
        let next = { ...current }
        if (opts.ingestLocks) {
          next = ingestCardResults(next, finished.results)
        }
        next = applyXp(next, finished.xpEarned)

        if (finished.mode === 'campaign' && finished.levelId) {
          const stars = summarizeRun(finished, next.xp).stars
          next = recordLevelStars(next, finished.levelId, stars)
          if (level?.mode === 'phrase') {
            next = { ...next, phraseCompletes: next.phraseCompletes + 1 }
          }
        }

        if (finished.mode === 'daily') {
          const stars = summarizeRun(finished, next.xp).stars
          next = {
            ...next,
            dailyCompletes: next.dailyCompletes + 1,
            todayBestScore: Math.max(next.todayBestScore, finished.score),
            todayBestStars: Math.max(next.todayBestStars, stars) as 0 | 1 | 2 | 3,
            phraseCompletes: next.phraseCompletes + 1,
          }
        }

        const meta = {
          headline: opts.headline ?? runMetaRef.current?.headline,
          subline: opts.subline ?? runMetaRef.current?.subline,
        }
        const summaryOut = summarizeRun(finished, next.xp, meta)
        const lockedCards = finished.results.filter((r) => r.outcome !== 'skipped')
        const hadSkip = finished.results.some((r) => r.outcome === 'skipped')
        const hadOctave = finished.results.some((r) => r.octaveSlip)
        if (lockedCards.length > 0 && finished.mode !== 'free') {
          if (!hadSkip && !hadOctave) {
            next = { ...next, cleanRuns: (next.cleanRuns ?? 0) + 1 }
          }
          if (!hadOctave) {
            next = { ...next, octaveCleanRuns: (next.octaveCleanRuns ?? 0) + 1 }
          }
        }
        next = {
          ...next,
          bestCombo: Math.max(next.bestCombo ?? 0, finished.bestCombo),
        }

        const { progress: withAch, unlocked } = evaluateAchievements(next, {
          runSummary: summaryOut,
          levelHadDistractor: level?.distractor ?? finished.mode === 'daily',
          lastResult: finished.results.find((r) => r.outcome !== 'skipped'),
        })
        saveProgress(withAch)

        queueMicrotask(() => {
          setSummary(summaryOut)
          if (unlocked.length) setLastUnlockedAchievements(unlocked)
          setView('results')
        })

        return withAch
      })
    },
    [],
  )

  /** Capture helper: finish a sheet run with every pip type represented. */
  const simulateSheetResults = useCallback(
    (
      opts: {
        cardCount?: number
        headline?: string | null
        subline?: string | null
      } = {},
    ) => {
      const cardCount = Math.max(1, opts.cardCount ?? run?.cardCount ?? 12)
      let demoRun = createRun({
        mode: 'sheet',
        levelId: null,
        seed: run?.seed ?? `sheet-sim-${Date.now()}`,
        cardCount,
      })
      const pattern: Array<{
        lockMs: number | null
        assisted: boolean
        octaveSlip: boolean
        skipped?: boolean
      }> = [
        { lockMs: 800, assisted: false, octaveSlip: false },
        { lockMs: 1100, assisted: false, octaveSlip: false },
        { lockMs: 900, assisted: false, octaveSlip: false },
        { lockMs: 2400, assisted: false, octaveSlip: false },
        { lockMs: 1300, assisted: true, octaveSlip: false },
        { lockMs: 1500, assisted: false, octaveSlip: true },
        { lockMs: null, assisted: false, octaveSlip: false, skipped: true },
        { lockMs: 2100, assisted: false, octaveSlip: false },
        { lockMs: 1000, assisted: false, octaveSlip: false },
        { lockMs: 3200, assisted: false, octaveSlip: false },
        { lockMs: 1400, assisted: true, octaveSlip: false },
        { lockMs: 950, assisted: false, octaveSlip: false },
      ]
      for (let i = 0; i < cardCount; i++) {
        demoRun = scoreCard(demoRun, pattern[i % pattern.length]!).run
      }
      if (opts.headline !== undefined || opts.subline !== undefined) {
        runMetaRef.current = {
          headline: opts.headline ?? runMetaRef.current?.headline,
          subline: opts.subline ?? runMetaRef.current?.subline,
        }
      }
      setActiveLevel(null)
      setRun(demoRun)
      finishRun(demoRun, null, {
        ingestLocks: true,
        headline: opts.headline ?? runMetaRef.current?.headline,
        subline: opts.subline ?? runMetaRef.current?.subline,
      })
    },
    [finishRun, run?.cardCount, run?.seed],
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

  const completeOnboarding = useCallback(
    (opts: {
      partId: PartId
      userRangeMinMidi: number | null
      userRangeMaxMidi: number | null
    }) => {
      persist((p) => ({
        ...p,
        preferredPart: opts.partId,
        onboardingComplete: true,
        userRangeMinMidi: opts.userRangeMinMidi,
        userRangeMaxMidi: opts.userRangeMaxMidi,
      }))
    },
    [persist],
  )

  const reopenOnboarding = useCallback(() => {
    persist((p) => ({ ...p, onboardingComplete: false }))
  }, [persist])

  const toggleUnlockAll = useCallback(() => {
    persist((p) => ({ ...p, unlockAll: !p.unlockAll }))
  }, [persist])

  const resetProgress = useCallback(() => {
    const fresh = {
      ...defaultProgress(progress.preferredPart),
      onboardingComplete: true,
    }
    setProgress(fresh)
    saveProgress(fresh)
    setRun(null)
    setSummary(null)
    setActiveLevel(null)
    setXpPop(null)
    setLastUnlockedAchievements([])
    setView('home')
  }, [progress.preferredPart])

  const goHome = useCallback(() => {
    runMetaRef.current = null
    setView('home')
    setRun(null)
    setSummary(null)
    setActiveLevel(null)
  }, [])

  /** Playwright helper: force a results screen and ingest lock stats for trophies. */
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
    finishRun(demoRun, getLevel(1) ?? null, { ingestLocks: true })
  }, [finishRun])

  /** Results screen with every pip outcome (for legend screenshots). */
  const forceLegendResults = useCallback(() => {
    const today = appDateKey()
    const built = buildDailyRun(today)
    setDailyCards(built.cards)
    setDailySeed(built.seed)
    let demoRun = createRun({
      mode: 'daily',
      levelId: null,
      seed: built.seed,
      cardCount: 7,
    })
    const cards: Array<{ lockMs: number | null; assisted: boolean; octaveSlip: boolean; skipped?: boolean }> = [
      { lockMs: 800, assisted: false, octaveSlip: false }, // Clean (virtuoso)
      { lockMs: 2200, assisted: false, octaveSlip: false }, // Clean (lockedIn)
      { lockMs: 4200, assisted: false, octaveSlip: false }, // Steady
      { lockMs: 1200, assisted: true, octaveSlip: false }, // Assisted
      { lockMs: 1400, assisted: false, octaveSlip: true }, // Octave slip
      { lockMs: null, assisted: false, octaveSlip: false, skipped: true }, // Skipped
      { lockMs: 4000, assisted: false, octaveSlip: false }, // Steady
    ]
    for (const card of cards) {
      demoRun = scoreCard(demoRun, card).run
    }
    setActiveLevel(null)
    setRun(demoRun)
    finishRun(demoRun, null, { ingestLocks: true })
  }, [finishRun])

  /** End-to-end campaign simulation without the mic — scores every card then finishes. */
  const simulateCampaignRun = useCallback(
    (levelId = 1) => {
      const level = getLevel(levelId)
      if (!level) return
      let demoRun = createRun({
        mode: 'campaign',
        levelId,
        seed: `sim-${levelId}-${Date.now()}`,
        cardCount: level.cards,
      })
      for (let i = 0; i < level.cards; i++) {
        demoRun = scoreCard(demoRun, {
          lockMs: 900 + i * 80,
          assisted: false,
          octaveSlip: false,
        }).run
      }
      setActiveLevel(level)
      setRun(demoRun)
      finishRun(demoRun, level, { ingestLocks: true })
    },
    [finishRun],
  )

  const simulateDailyRun = useCallback(() => {
    const today = appDateKey()
    const built = buildDailyRun(today)
    setDailyCards(built.cards)
    setDailySeed(built.seed)
    let demoRun = createRun({
      mode: 'daily',
      levelId: null,
      seed: built.seed,
      cardCount: 7,
    })
    for (let i = 0; i < 7; i++) {
      demoRun = scoreCard(demoRun, {
        lockMs: 1000 + i * 60,
        assisted: i === 5,
        octaveSlip: i === 6,
      }).run
    }
    setActiveLevel(null)
    setRun(demoRun)
    finishRun(demoRun, null, { ingestLocks: true })
  }, [finishRun])

  useEffect(() => {
    window.__choirSightGame = {
      goHome,
      startLevel: (id: number) => startCampaign(id),
      forceResults: demoForceResults,
      forceLegendResults,
      simulateCampaignRun,
      simulateDailyRun,
      simulateSheetResults,
      setRunMeta,
      completeOnboarding: (part: PartId = 'soprano') => {
        completeOnboarding({
          partId: part,
          userRangeMinMidi: null,
          userRangeMaxMidi: null,
        })
      },
      getView: () => view,
      getProgress: () => progress,
    }
    return () => {
      delete window.__choirSightGame
    }
  }, [
    goHome,
    startCampaign,
    demoForceResults,
    forceLegendResults,
    simulateCampaignRun,
    simulateDailyRun,
    simulateSheetResults,
    setRunMeta,
    completeOnboarding,
    view,
    progress,
  ])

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
    clearLastUnlocked,
    dailySeed,
    dailyCards,
    levels: CAMPAIGN_LEVELS,
    startCampaign,
    startDaily,
    startFree,
    startWeakSpots,
    startLines,
    goSheet,
    startSheet,
    setRunMeta,
    goStats,
    replaceProgress,
    handleCardComplete,
    skipCard,
    setPreferredPart,
    completeOnboarding,
    reopenOnboarding,
    toggleUnlockAll,
    resetProgress,
    setDailyGoalMinutes,
    dismissGoalStreakNotice,
    notePartPlayed,
    persist,
    setProgress: persist,
    goHome,
    campaignConfigForCard,
    dailyConfigForCard,
    isUnlocked: (id: number) =>
      isLevelUnlocked(id, progress.unlockedLevels, progress.unlockAll),
  }
}
