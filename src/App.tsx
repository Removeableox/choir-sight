import { useCallback, useEffect, useRef, useState } from 'react'
import {
  HelpCircle,
  Lightbulb,
  Music2,
  Redo2,
  SkipForward,
  Users,
} from 'lucide-react'
import { StaffNotation } from './components/StaffNotation'
import { PitchMeter } from './components/PitchMeter'
import { GameHUD } from './components/game/GameHUD'
import { HomeView } from './components/game/HomeView'
import { ResultsView } from './components/game/ResultsView'
import { SettingsDrawer } from './components/game/SettingsDrawer'
import { TrophiesModal } from './components/game/TrophiesModal'
import { Onboarding } from './components/game/Onboarding'
import { HelpModal } from './components/game/HelpModal'
import { MicHelpPanel } from './components/game/MicHelpPanel'
import { AuthModal } from './components/game/AuthModal'
import { StatsView } from './components/game/StatsView'
import { SheetScoreView } from './components/game/SheetScoreView'
import { ToastStack, type ToastMessage } from './components/ui/Toast'
import { useGameController } from './hooks/useGameController'
import { usePracticeSession } from './hooks/usePracticeSession'
import { usePracticeTimer } from './hooks/usePracticeTimer'
import { useAuth } from './lib/auth/AuthContext'
import { consumeAuthRedirectError } from './lib/auth/authRedirectErrors'
import { playPitchHint } from './lib/audio/synth'
import { recordAttempt, weakSpotDrillMidis } from './lib/mastery/engine'
import { PART_ORDER, VOICE_PARTS } from './lib/music/parts'
import { pitchFromMidi } from './lib/music/pitch'
import { motionLabel, type MotionLean } from './lib/music/singableLine'
import type { KeyId, ModeId, PartId } from './lib/music/types'
import {
  distractorMidisAt,
  notesForPartRange,
  type ScoreNote,
  type SheetPracticePlan,
} from './lib/score'
import { achievementById, getLevel } from './lib/game'

export default function App() {
  const game = useGameController()
  const auth = useAuth()
  const pendingAdvance = useRef(false)
  const [showTrophies, setShowTrophies] = useState(false)
  const [helpTab, setHelpTab] = useState<'help' | 'about' | null>(null)
  const [onboardingReopen, setOnboardingReopen] = useState(false)
  const [showAuth, setShowAuth] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [goalJustReached, setGoalJustReached] = useState(false)
  const trophyQueue = useRef<string[]>([])
  const trophyShowing = useRef(false)
  const trophyPauseRef = useRef(false)
  const viewRef = useRef(game.view)
  const playEnteredAtRef = useRef(0)
  const trophyDeferTimerRef = useRef<number | null>(null)
  const keyModeRef = useRef<{ keyId: KeyId; mode: ModeId }>({
    keyId: 'C',
    mode: 'single',
  })
  const prevMidiRef = useRef<number | null>(null)

  useEffect(() => {
    viewRef.current = game.view
    if (game.view === 'play') playEnteredAtRef.current = Date.now()
  }, [game.view])

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    setToasts((t) => [...t, { id: `${Date.now()}-${Math.random()}`, text, tone }])
  }, [])

  const pumpTrophyQueue = useCallback(() => {
    if (trophyShowing.current) return
    // Hold unlock feedback while Stats / results / modals / sheet upload are open
    // so toasts never cover charts, Reset, sign-in, or the score upload heading.
    if (trophyPauseRef.current) return
    // Defer mid-practice unlocks for a few seconds so Enable mic stays on-screen.
    if (viewRef.current === 'play' && Date.now() - playEnteredAtRef.current < 7000) {
      if (trophyDeferTimerRef.current != null) window.clearTimeout(trophyDeferTimerRef.current)
      trophyDeferTimerRef.current = window.setTimeout(() => {
        trophyDeferTimerRef.current = null
        pumpTrophyQueue()
      }, 7000 - (Date.now() - playEnteredAtRef.current) + 50)
      return
    }
    const next = trophyQueue.current.shift()
    if (!next) return
    trophyShowing.current = true
    const def = achievementById(next)
    const title = def?.title ?? 'Trophy'
    const compact = viewRef.current === 'play'
    const flavour = !compact && def?.flavour ? ` — ${def.flavour}` : ''
    const id = `trophy-${next}-${Date.now()}`
    // Play-slot toasts stay one short line so Enable mic stays on-screen.
    const text = compact ? `Trophy: ${title}` : `Trophy unlocked: ${title}${flavour}`
    setToasts((t) => {
      const withoutOldPlayTrophies = compact
        ? t.filter((x) => x.tone !== 'trophy')
        : t
      return [...withoutOldPlayTrophies, { id, text, tone: 'trophy' as const }]
    })
    window.setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id))
      trophyShowing.current = false
      pumpTrophyQueue()
    }, compact ? 2200 : 3200)
  }, [])

  const enqueueTrophies = useCallback(
    (ids: string[]) => {
      if (!ids.length) return
      for (const id of ids) {
        if (!trophyQueue.current.includes(id)) trophyQueue.current.push(id)
      }
      pumpTrophyQueue()
    },
    [pumpTrophyQueue],
  )

  usePracticeTimer({
    active: game.view === 'play' && !!game.run,
    mode: game.run?.mode ?? null,
    progress: game.progress,
    setProgress: game.setProgress,
    mastery: auth.mastery,
    onGoalReached: () => {
      setGoalJustReached(true)
      pushToast('Daily goal reached — streak safe for today', 'success')
      window.setTimeout(() => setGoalJustReached(false), 8000)
    },
    onUnlocked: enqueueTrophies,
  })

  useEffect(() => {
    if (game.lastUnlockedAchievements.length) {
      enqueueTrophies(game.lastUnlockedAchievements)
      game.clearLastUnlocked()
    }
  }, [game.lastUnlockedAchievements, enqueueTrophies, game])

  // OAuth / magic-link errors come back on the Pages URL — never leave users on raw JSON.
  useEffect(() => {
    const err = consumeAuthRedirectError()
    if (err) {
      pushToast(err.message, 'error')
      setShowAuth(true)
    }
  }, [pushToast])

  const sheetNotesRef = useRef<ScoreNote[]>([])
  const sheetPlanRef = useRef<SheetPracticePlan | null>(null)
  const [sheetHud, setSheetHud] = useState<{
    title: string
    mode: 'note' | 'melody'
  } | null>(null)
  const sheetMelodyTimerRef = useRef<number | null>(null)
  const sheetLockedThisCardRef = useRef(false)

  const clearSheetMelodyTimer = useCallback(() => {
    if (sheetMelodyTimerRef.current != null) {
      window.clearTimeout(sheetMelodyTimerRef.current)
      sheetMelodyTimerRef.current = null
    }
  }, [])

  const practice = usePracticeSession({
    autoAdvance: false,
    onNoteLock: (info) => {
      // Every locked note (including mid-line) feeds Weak Spots / interval mastery.
      const target = practice.activeTarget
      const sample = {
        part: practice.partId,
        clef: VOICE_PARTS[practice.partId].clef,
        keyId: practice.keyId,
        midiTarget: target.midi,
        midiSung: info.octaveSlip ? target.midi + 12 : target.midi,
        octaveError: info.octaveSlip,
        centsError: practice.centsOff,
        timeToLockMs: info.lockMs,
        result: info.octaveSlip ? 'slip' : info.assisted ? 'assisted' : 'locked',
        mode: game.run?.mode ?? 'free',
        choirOn: practice.distractor,
        phrasePosition:
          practice.mode === 'phrase' || practice.mode === 'line'
            ? info.phrasePosition
            : null,
        prevMidi: prevMidiRef.current,
        ts: Date.now(),
      }
      auth.setMastery((m) => recordAttempt(m, sample))
      auth.queueAttempt(sample)
      prevMidiRef.current = target.midi
    },
    onCardComplete: (info) => {
      pendingAdvance.current = true
      sheetLockedThisCardRef.current = true
      clearSheetMelodyTimer()
      game.handleCardComplete(info, keyModeRef.current.keyId, keyModeRef.current.mode)
    },
  })

  keyModeRef.current = { keyId: practice.keyId, mode: practice.mode }

  // Playwright / capture: force a compact play-slot trophy (or skip defer).
  useEffect(() => {
    const forceTrophy = (id = 'first_lock', opts?: { immediate?: boolean }) => {
      if (opts?.immediate) playEnteredAtRef.current = 0
      enqueueTrophies([id])
    }
    ;(window as Window & { __choirSightForceTrophy?: typeof forceTrophy }).__choirSightForceTrophy =
      forceTrophy
    const attach = () => {
      if (window.__choirSightDemo) window.__choirSightDemo.forceTrophy = forceTrophy
    }
    attach()
    const id = window.setInterval(attach, 200)
    return () => {
      window.clearInterval(id)
      delete (window as Window & { __choirSightForceTrophy?: unknown }).__choirSightForceTrophy
      if (window.__choirSightDemo) delete window.__choirSightDemo.forceTrophy
    }
  }, [enqueueTrophies, game.view])

  useEffect(() => {
    if (game.view === 'play' && game.run) {
      game.notePartPlayed(practice.partId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.view, game.run?.mode, practice.partId])

  useEffect(() => {
    auth.setProgressBridge({
      getProgress: () => game.progress,
      replaceProgress: game.replaceProgress,
    })
  }, [auth, game.progress, game.replaceProgress])

  useEffect(() => {
    practice.setMasterySnapshot(auth.mastery)
  }, [auth.mastery, practice])

  useEffect(() => {
    practice.setUserRange(game.progress.userRangeMinMidi, game.progress.userRangeMaxMidi)
    if (game.view === 'home') {
      practice.applyConfig({ partId: game.progress.preferredPart, forcePool: null })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    game.view,
    game.progress.preferredPart,
    game.progress.userRangeMinMidi,
    game.progress.userRangeMaxMidi,
  ])

  useEffect(() => {
    if (game.view !== 'play' || !game.run) return
    const idx = game.run.cardIndex
    if (game.run.mode === 'campaign' && game.activeLevel) {
      const cfg = game.campaignConfigForCard(game.activeLevel, idx)
      practice.applyConfig({
        partId: game.progress.preferredPart,
        forcePool: null,
        ...cfg,
      })
    } else if (game.run.mode === 'daily') {
      const cfg = game.dailyConfigForCard(idx)
      practice.applyConfig({
        partId: game.progress.preferredPart,
        forcePool: null,
        ...cfg,
      })
    } else if (game.run.mode === 'weakspots') {
      const pool = weakSpotDrillMidis(auth.mastery, game.progress.preferredPart, 10)
      practice.applyConfig({
        partId: game.progress.preferredPart,
        keyId: 'C',
        mode: 'single',
        chromatic: false,
        distractor: false,
        forcePool: pool,
        adaptive: true,
      })
    } else if (game.run.mode === 'lines') {
      // Grow from 3 → 5 notes across the 8-card run.
      const len = (idx < 3 ? 3 : idx < 6 ? 4 : 5) as 3 | 4 | 5
      prevMidiRef.current = null
      practice.applyConfig({
        partId: game.progress.preferredPart,
        mode: 'line',
        lineLength: len,
        chromatic: false,
        forcePool: null,
        adaptive: true,
      })
    } else if (game.run.mode === 'sheet') {
      const note = sheetNotesRef.current[idx]
      const plan = sheetPlanRef.current
      if (note && plan) {
        sheetLockedThisCardRef.current = false
        practice.applyConfig({
          partId: plan.partId,
          keyId: 'C',
          mode: 'single',
          chromatic: true,
          distractor: plan.mode === 'melody' ? plan.distractor : false,
          forcePool: [note.midi],
          adaptive: false,
        })
        if (plan.mode === 'melody') {
          clearSheetMelodyTimer()
          const pitch = pitchFromMidi(note.midi)
          void playPitchHint(pitch, 0.42)
          if (plan.distractor) {
            const others = distractorMidisAt(plan.score, note.eventIndex, plan.partId)
            for (const m of others) {
              void playPitchHint(pitchFromMidi(m), 0.14)
            }
          }
          const ms = Math.max(700, note.durationBeats * 1000)
          sheetMelodyTimerRef.current = window.setTimeout(() => {
            if (sheetLockedThisCardRef.current) return
            // Advance the sheet index only — forcePool sync rebuilds the target.
            game.skipCard()
          }, ms)
        }
      }
    }
    if (pendingAdvance.current) {
      pendingAdvance.current = false
      // Sheet targets come from forcePool on cardIndex; avoiding the prior midi
      // would replace the written note with a random pitch in range.
      if (game.run.mode === 'sheet') {
        return () => clearSheetMelodyTimer()
      }
      // Lines: lineLength often stays 3 across early cards, so applyConfig alone
      // does not rebuild. Always nextCard so the next short line loads — otherwise
      // locks keep scoring the stuck final note (19 pips on an 8-card run).
      if (game.run.mode === 'lines') {
        const t = window.setTimeout(() => practice.nextCard(), 120)
        return () => {
          clearSheetMelodyTimer()
          window.clearTimeout(t)
        }
      }
      if (practice.pauseAdvance) return
      const t = window.setTimeout(() => practice.nextCard(), 280)
      return () => window.clearTimeout(t)
    }
    return () => clearSheetMelodyTimer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.view, game.run?.cardIndex, game.run?.mode, game.activeLevel?.id])

  const startLevel = useCallback(
    (id: number) => {
      const started = game.startCampaign(id)
      if (!started) return
      const cfg = game.campaignConfigForCard(started.level, 0)
      practice.applyConfig({
        partId: game.progress.preferredPart,
        forcePool: null,
        ...cfg,
      })
      window.setTimeout(() => practice.nextCard(), 50)
    },
    [game, practice],
  )

  const startDaily = useCallback(() => {
    game.startDaily()
    const cfg = game.dailyConfigForCard(0)
    practice.applyConfig({
      partId: game.progress.preferredPart,
      forcePool: null,
      ...cfg,
    })
    window.setTimeout(() => practice.nextCard(), 50)
  }, [game, practice])

  const startFree = useCallback(() => {
    game.startFree()
    practice.applyConfig({
      partId: game.progress.preferredPart,
      keyId: 'C',
      mode: 'single',
      chromatic: false,
      distractor: false,
      forcePool: null,
    })
    window.setTimeout(() => practice.nextCard(), 50)
  }, [game, practice])

  const [weakSpotsBlocked, setWeakSpotsBlocked] = useState(false)
  const [offlineBanner, setOfflineBanner] = useState(false)

  useEffect(() => {
    const sync = () => setOfflineBanner(!navigator.onLine)
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])

  const startWeakSpots = useCallback(() => {
    // Need enough lock history before Adaptive Weak Spots is meaningful.
    if (game.progress.totalLocks < 8) {
      setWeakSpotsBlocked(true)
      return
    }
    setWeakSpotsBlocked(false)
    const pool = weakSpotDrillMidis(auth.mastery, game.progress.preferredPart, 10)
    game.startWeakSpots()
    practice.applyConfig({
      partId: game.progress.preferredPart,
      keyId: 'C',
      mode: 'single',
      chromatic: false,
      distractor: false,
      forcePool: pool,
      adaptive: true,
    })
    window.setTimeout(() => practice.nextCard(), 50)
  }, [game, practice, auth.mastery])

  const startLines = useCallback(() => {
    game.setRunMeta({
      headline: 'Steps & jumps',
      subline: 'Short lines · lock each note as you move',
    })
    game.startLines()
    practice.applyConfig({
      partId: game.progress.preferredPart,
      keyId: 'C',
      mode: 'line',
      lineLength: 3,
      motionLean: 'mixed',
      chromatic: false,
      distractor: false,
      forcePool: null,
      adaptive: true,
    })
    // No nextCard here — a stale single-mode nextCard would clear the phrase.
    // applyConfig + the cardIndex effect rebuild the short line.
  }, [game, practice])

  const setLinesLean = useCallback(
    (lean: MotionLean) => {
      practice.applyConfig({ motionLean: lean })
    },
    [practice],
  )

  const startSheetPractice = useCallback(
    (plan: SheetPracticePlan) => {
      const notes = notesForPartRange(plan.score, plan.partId, plan.start, plan.end)
      if (!notes.length) return
      sheetPlanRef.current = plan
      sheetNotesRef.current = notes
      const title = plan.score.title?.trim() || 'Sing from a score'
      const partLabel = VOICE_PARTS[plan.partId].label
      const modeLabel = plan.mode === 'melody' ? 'Melody' : 'Note practice'
      setSheetHud({ title, mode: plan.mode })
      game.setRunMeta({
        headline: title,
        subline: `${notes.length} note${notes.length === 1 ? '' : 's'} · ${partLabel} · ${modeLabel}`,
      })
      game.setPreferredPart(plan.partId)
      game.startSheet(notes.length)
      practice.applyConfig({
        partId: plan.partId,
        keyId: 'C',
        mode: 'single',
        chromatic: true,
        distractor: plan.mode === 'melody' ? plan.distractor : false,
        forcePool: [notes[0]!.midi],
        adaptive: false,
      })
      // Do not call nextCard() here: it passes avoidMidi and would skip the
      // forced score pitch, falling back to a random bass note. applyConfig +
      // the cardIndex effect rebuild the target from forcePool.
    },
    [game, practice],
  )

  const cyclePart = useCallback(() => {
    const idx = PART_ORDER.indexOf(practice.partId)
    const next = PART_ORDER[(idx + 1) % PART_ORDER.length] as PartId
    practice.setPartId(next)
    game.setPreferredPart(next)
    game.notePartPlayed(next)
  }, [practice, game])

  const showOnboarding = !game.progress.onboardingComplete || onboardingReopen
  const modalBlockingToasts =
    showAuth ||
    showTrophies ||
    helpTab != null ||
    game.settingsOpen ||
    showOnboarding ||
    weakSpotsBlocked ||
    game.view === 'stats' ||
    game.view === 'results' ||
    game.view === 'sheet'

  useEffect(() => {
    trophyPauseRef.current = modalBlockingToasts
    if (modalBlockingToasts) {
      // Pull trophy toasts off Stats / modals / results / sheet upload so they
      // can't cover charts, Reset, sign-in, or the score upload heading.
      setToasts((t) => t.filter((x) => x.tone !== 'trophy'))
      trophyShowing.current = false
    } else {
      pumpTrophyQueue()
    }
  }, [modalBlockingToasts, pumpTrophyQueue])

  const part = VOICE_PARTS[practice.partId]
  const sheetMelodyFollow =
    game.run?.mode === 'sheet' && sheetPlanRef.current?.mode === 'melody'
  const sheetPhraseWindow = (() => {
    if (!sheetMelodyFollow || !game.run) return null
    const notes = sheetNotesRef.current
    if (!notes.length) return null
    const idx = Math.min(game.run.cardIndex, notes.length - 1)
    const windowSize = Math.min(8, notes.length)
    let start = Math.max(0, idx - 2)
    if (start + windowSize > notes.length) start = Math.max(0, notes.length - windowSize)
    const slice = notes.slice(start, start + windowSize)
    return {
      pitches: slice.map((n) => pitchFromMidi(n.midi)),
      activeLocal: idx - start,
      start,
    }
  })()

  const multiNoteStaff =
    (practice.mode === 'phrase' || practice.mode === 'line') && practice.phrase.length > 0

  const staffPitches =
    sheetPhraseWindow
      ? sheetPhraseWindow.pitches
      : multiNoteStaff
        ? practice.phrase.map((n) => n.pitch)
        : [practice.currentPitch]

  const highlights = sheetPhraseWindow
    ? staffPitches.map((_, i) => {
        if (i < sheetPhraseWindow.activeLocal) return 'locked' as const
        if (i === sheetPhraseWindow.activeLocal)
          return practice.locked ? ('locked' as const) : ('active' as const)
        return 'none' as const
      })
    : multiNoteStaff
      ? staffPitches.map((_, i) => {
          if (i < practice.phraseIndex) return 'locked' as const
          if (i === practice.phraseIndex)
            return practice.locked ? ('locked' as const) : ('active' as const)
          return 'none' as const
        })
      : [practice.locked ? ('locked' as const) : ('active' as const)]

  const staffLayout =
    sheetPhraseWindow || multiNoteStaff ? 'phrase' : 'single'
  const staffActiveIndex = sheetPhraseWindow
    ? sheetPhraseWindow.activeLocal
    : multiNoteStaff
      ? practice.phraseIndex
      : 0
  const lineMotionText =
    practice.mode === 'line' && practice.phrase.length > 1
      ? motionLabel(practice.phrase)
      : null
  const showChordChip =
    practice.distractor &&
    practice.showChordLabel &&
    practice.currentChord &&
    game.run?.mode !== 'sheet'

  const micListening =
    practice.micPermission === 'granted' ||
    (practice.showMicPanel &&
      practice.micPermission !== 'denied' &&
      practice.micPermission !== 'error' &&
      practice.micPermission !== 'no-device' &&
      practice.micPermission !== 'unsupported' &&
      practice.micPermission !== 'insecure')

  const dismissToast = (id: string) => setToasts((t) => t.filter((x) => x.id !== id))
  // Play trophies sit in-flow between HUD and the cream staff card so a fixed
  // overlay can't cover HUD, controls, key/mode, or notes when the page scrolls.
  const playTrophyToasts = game.view === 'play' ? toasts.filter((t) => t.tone === 'trophy') : []
  const floatingToasts =
    game.view === 'play' ? toasts.filter((t) => t.tone !== 'trophy') : toasts

  return (
    <div
      className="game-shell min-h-screen"
      data-testid="game-shell"
      data-toast-context={game.view === 'play' ? 'play' : game.view === 'stats' ? 'stats' : 'home'}
    >
      {offlineBanner && (
        <div className="offline-banner" role="status" data-testid="offline-banner">
          You’re offline. Progress on this device stays saved — reconnect to load a fresh app shell.
        </div>
      )}
      <ToastStack toasts={floatingToasts} onDismiss={dismissToast} />

      {weakSpotsBlocked && (
        <div
          className="modal-backdrop"
          data-testid="weak-spots-empty"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWeakSpotsBlocked(false)
          }}
        >
          <div
            className="modal-card panel-game"
            role="dialog"
            aria-modal="true"
            aria-label="Weak Spots needs more locks"
          >
            <div className="modal-head">
              <h2>Need a few locks first</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setWeakSpotsBlocked(false)}
              >
                ×
              </button>
            </div>
            <div className="drawer-body">
              <p>
                Weak Spots builds an 8-card drill from notes you’ve already locked. Sing a handful of
                cards in Free Practice or Daily, then come back.
              </p>
              <div className="onboard-actions" style={{ marginTop: '0.75rem' }}>
                <button
                  type="button"
                  className="btn-game primary"
                  data-testid="weak-empty-free"
                  onClick={() => {
                    setWeakSpotsBlocked(false)
                    startFree()
                  }}
                >
                  Free Practice
                </button>
                <button
                  type="button"
                  className="btn-game"
                  data-testid="weak-empty-daily"
                  onClick={() => {
                    setWeakSpotsBlocked(false)
                    startDaily()
                  }}
                >
                  Daily
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showOnboarding && (
        <Onboarding
          initialPart={game.progress.preferredPart}
          reopen={onboardingReopen}
          onDismiss={() => setOnboardingReopen(false)}
          onComplete={(result) => {
            game.completeOnboarding(result)
            practice.setPartId(result.partId)
            practice.setUserRange(result.userRangeMinMidi, result.userRangeMaxMidi)
            setOnboardingReopen(false)
          }}
        />
      )}

      {game.view === 'home' && !showOnboarding && (
        <div className="game-frame">
          <HomeView
            progress={game.progress}
            levels={game.levels}
            isUnlocked={game.isUnlocked}
            mastery={auth.mastery}
            onStartLevel={startLevel}
            onDaily={startDaily}
            onFree={startFree}
            onLines={startLines}
            onSheet={game.goSheet}
            onWeakSpots={startWeakSpots}
            onStats={game.goStats}
            onTrophies={() => setShowTrophies(true)}
            onSettings={() => game.setSettingsOpen(true)}
            onHelp={() => setHelpTab('help')}
            onAbout={() => setHelpTab('about')}
            onToggleUnlockAll={game.toggleUnlockAll}
            onSignIn={() => setShowAuth(true)}
            onToast={pushToast}
            onDismissGoalNotice={game.dismissGoalStreakNotice}
            goalJustReached={goalJustReached}
          />
        </div>
      )}

      {game.view === 'stats' && (
        <div className="game-frame">
          <StatsView
            progress={game.progress}
            mastery={auth.mastery}
            partId={game.progress.preferredPart}
            onBack={game.goHome}
            onDrill={startWeakSpots}
          />
        </div>
      )}

      {game.view === 'sheet' && (
        <div className="game-frame">
          <SheetScoreView
            preferredPart={game.progress.preferredPart}
            onBack={game.goHome}
            onStart={startSheetPractice}
          />
        </div>
      )}

      {game.view === 'play' && game.run && (
        <div className="game-frame play-frame" data-testid="play-view">
          <GameHUD
            progress={game.progress}
            run={game.run}
            partId={practice.partId}
            choirMuted={practice.choirMuted}
            syncStatus={auth.syncStatus}
            syncDetail={auth.syncDetail}
            sheetTitle={game.run.mode === 'sheet' ? sheetHud?.title : null}
            sheetMode={game.run.mode === 'sheet' ? sheetHud?.mode : null}
            onHome={game.goHome}
            onMap={game.goHome}
            onTrophies={() => setShowTrophies(true)}
            onSettings={() => game.setSettingsOpen(true)}
            onToggleMute={() => practice.setChoirMuted(!practice.choirMuted)}
            onCyclePart={cyclePart}
            xpPop={game.xpPop}
          />

          {practice.distractor && !practice.headphonesDismissed && (
            <div className="headphones-pill" data-testid="headphones-tip" role="status">
              <span>Headphones recommended — your part is muted in the choir</span>
              <button
                type="button"
                aria-label="Dismiss headphones tip"
                onClick={() => practice.setHeadphonesDismissed(true)}
              >
                ×
              </button>
            </div>
          )}

          <ToastStack
            className="toast-stack--play-slot"
            toasts={playTrophyToasts}
            onDismiss={dismissToast}
          />

          <section className="staff-stage panel-sheet" data-testid="staff-panel">
            {game.xpPop && (
              <div className="staff-float-pop" data-testid="staff-xp-pop">
                {game.xpPop.tier === 'virtuoso'
                  ? 'Instant'
                  : game.xpPop.tier === 'lockedIn'
                    ? 'Locked In'
                    : game.xpPop.tier === 'assisted'
                      ? 'Assisted'
                      : 'Steady'}{' '}
                +{game.xpPop.xp}
                {game.xpPop.mult > 1 ? ` ×${game.xpPop.mult}` : ''}
              </div>
            )}
            <div className="staff-meta">
              <span>
                {game.run.mode === 'weakspots'
                  ? 'Weak Spots · '
                  : game.run.mode === 'lines'
                    ? 'Steps & jumps · '
                    : game.run.mode === 'sheet'
                      ? sheetPlanRef.current?.mode === 'melody'
                        ? 'Melody · '
                        : 'Note · '
                      : ''}
                {game.run.mode === 'sheet'
                  ? `${Math.min(game.run.cardIndex + 1, game.run.cardCount)}/${game.run.cardCount}`
                  : practice.resolvedKey.label}
                {(practice.mode === 'phrase' || practice.mode === 'line') &&
                  game.run.mode !== 'sheet' &&
                  ` · note ${Math.min(practice.phraseIndex + 1, staffPitches.length)}/${staffPitches.length}`}
                {sheetMelodyFollow ? ' · follow along' : ''}
                {practice.adaptive && game.run.mode !== 'sheet' && game.run.mode !== 'lines'
                  ? ' · Adaptive'
                  : ''}
              </span>
              {showChordChip && (
                <span className="chord-chip" data-testid="chord-label">
                  {practice.currentChord!.label}
                </span>
              )}
            </div>
            {game.run.mode === 'lines' && (
              <div className="line-lean-row" data-testid="line-lean" role="group" aria-label="Line shape">
                {(
                  [
                    ['steps', 'Steps'],
                    ['mixed', 'Mixed'],
                    ['jumps', 'Jumps'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={
                      practice.motionLean === id ? 'line-lean-chip on' : 'line-lean-chip'
                    }
                    data-testid={`line-lean-${id}`}
                    aria-pressed={practice.motionLean === id}
                    onClick={() => setLinesLean(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {lineMotionText && (
              <p className="line-motion-label" data-testid="line-motion-label">
                {lineMotionText.split(' · ').map((bit, i, arr) => (
                  <span key={`${bit}-${i}`} className="line-motion-bit">
                    {bit}
                    {i < arr.length - 1 ? <span aria-hidden> · </span> : null}
                  </span>
                ))}
              </p>
            )}
            <StaffNotation
              pitches={staffPitches}
              clef={part.clef}
              keyDef={practice.resolvedKey}
              activeIndex={staffActiveIndex}
              highlights={highlights}
              layout={staffLayout}
            />
          </section>

          <section className="play-bottom">
            <div className="panel-game action-pad" data-testid="actions-panel">
              <button
                type="button"
                className="btn-game accent"
                onClick={() => void practice.playKey()}
                data-testid="play-tonic"
                aria-label="Play tonic"
              >
                <Music2 size={16} /> Tonic
              </button>
              <button
                type="button"
                className="btn-game"
                onClick={() => void practice.playHint()}
                aria-label="Play hint"
              >
                <Lightbulb size={16} /> Hint
              </button>
              {practice.mode === 'phrase' && (
                <button
                  type="button"
                  className="btn-game"
                  onClick={() => void practice.replayPhraseHint()}
                  aria-label="Replay phrase hint"
                >
                  <Redo2 size={16} /> Phrase
                </button>
              )}
              {/* Line mode: Hint already plays the whole short line — no second audio control. */}
              {practice.distractor && (
                <button
                  type="button"
                  className="btn-game"
                  onClick={() => void practice.replayChoir()}
                  data-testid="replay-choir"
                  aria-label="Replay choir"
                >
                  <Users size={16} /> Choir
                </button>
              )}
              <button
                type="button"
                className="btn-game btn-skip"
                onClick={() => {
                  game.skipCard()
                  practice.nextCard()
                }}
                title="N / →"
                data-testid="skip-card"
                aria-label="Skip card"
              >
                <SkipForward size={16} /> Skip
              </button>
              <button
                type="button"
                className="icon-btn help-inline"
                onClick={() => setHelpTab('help')}
                aria-label="Help"
                data-testid="play-help"
              >
                <HelpCircle size={18} />
              </button>
            </div>

            <div className="panel-game mic-pad" data-testid="mic-panel">
              {!micListening ? (
                <MicHelpPanel
                  permission={practice.micPermission}
                  error={practice.micError}
                  onEnable={() => void practice.enableMic()}
                  onResumeAudio={() => void practice.resumeAudio()}
                />
              ) : (
                <>
                  <PitchMeter
                    centsOff={practice.centsOff}
                    detectedName={practice.detectedName}
                    targetName={practice.activeTarget.name}
                    revealTargetName={
                      practice.showNoteName ||
                      (practice.locked && !practice.octaveSlip) ||
                      practice.assistedThisCard
                    }
                    holdProgress={practice.holdProgress}
                    octaveSlip={practice.octaveSlip}
                    coaching={practice.coaching}
                    locked={practice.locked && !practice.octaveSlip}
                    micActive={practice.micPermission === 'granted' || practice.showMicPanel}
                  />
                  {practice.octaveSlip && !practice.locked && (
                    <div className="octave-guard" data-testid="octave-guard">
                      {practice.coaching?.toLowerCase().includes('too high')
                        ? 'Too high — drop an octave'
                        : practice.coaching?.toLowerCase().includes('too low')
                          ? 'Too low — raise an octave'
                          : 'Wrong octave — raise or drop to the written note'}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {game.view === 'results' && game.summary && (
        <div className="game-frame">
          <ResultsView
            summary={game.summary}
            playerXp={game.progress.xp}
            onNextLevel={
              game.summary.mode === 'campaign' &&
              game.summary.levelId &&
              game.summary.levelId < 10 &&
              game.summary.stars >= 1
                ? () => startLevel(game.summary!.levelId! + 1)
                : null
            }
            onReplay={() => {
              if (game.summary?.mode === 'campaign' && game.summary.levelId) {
                startLevel(game.summary.levelId)
              } else if (game.summary?.mode === 'daily') {
                startDaily()
              } else if (game.summary?.mode === 'weakspots') {
                startWeakSpots()
              } else if (game.summary?.mode === 'lines') {
                startLines()
              } else if (game.summary?.mode === 'sheet' && sheetPlanRef.current) {
                startSheetPractice(sheetPlanRef.current)
              } else if (game.summary?.mode === 'sheet') {
                game.goSheet()
              } else {
                startFree()
              }
            }}
            onMap={game.goHome}
          />
        </div>
      )}

      {showTrophies && (
        <TrophiesModal progress={game.progress} onClose={() => setShowTrophies(false)} />
      )}

      {helpTab && (
        <HelpModal
          tab={helpTab}
          onClose={() => setHelpTab(null)}
          onReplayOnboarding={() => {
            setHelpTab(null)
            setOnboardingReopen(true)
          }}
        />
      )}

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onToast={pushToast} />}

      {game.settingsOpen && (
        <SettingsDrawer
          distractor={practice.distractor}
          setDistractor={practice.setDistractor}
          distractorVolume={practice.distractorVolume}
          setDistractorVolume={practice.setDistractorVolume}
          showChordLabel={practice.showChordLabel}
          setShowChordLabel={practice.setShowChordLabel}
          autoTonic={practice.autoTonic}
          setAutoTonic={practice.setAutoTonic}
          showNoteName={practice.showNoteName}
          setShowNoteName={practice.setShowNoteName}
          chromatic={practice.chromatic}
          setChromatic={practice.setChromatic}
          adaptive={practice.adaptive}
          setAdaptive={practice.setAdaptive}
          mode={practice.mode}
          setMode={practice.setMode}
          keyId={practice.keyId}
          setKeyId={practice.setKeyId}
          phraseLength={practice.phraseLength}
          setPhraseLength={practice.setPhraseLength}
          preferredPart={game.progress.preferredPart}
          setPreferredPart={(p) => {
            game.setPreferredPart(p)
            practice.setPartId(p)
          }}
          freePlay={game.run?.mode === 'free'}
          allowChromatic={
            game.run?.mode === 'free' ||
            !!getLevel(game.activeLevel?.id ?? 0)?.chromatic
          }
          dailyGoalMinutes={game.progress.dailyGoalMinutes}
          onSetDailyGoal={game.setDailyGoalMinutes}
          onResetProgress={game.resetProgress}
          onHelp={() => {
            game.setSettingsOpen(false)
            setHelpTab('help')
          }}
          onClose={() => game.setSettingsOpen(false)}
        />
      )}
    </div>
  )
}
