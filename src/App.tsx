import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Lightbulb,
  Mic,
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
import { useGameController } from './hooks/useGameController'
import { usePracticeSession } from './hooks/usePracticeSession'
import { PART_ORDER, VOICE_PARTS } from './lib/music/parts'
import type { KeyId, ModeId, PartId } from './lib/music/types'
import { getLevel } from './lib/game'

export default function App() {
  const game = useGameController()
  const pendingAdvance = useRef(false)
  const [showTrophies, setShowTrophies] = useState(false)
  const keyModeRef = useRef<{ keyId: KeyId; mode: ModeId }>({
    keyId: 'C',
    mode: 'single',
  })

  const practice = usePracticeSession({
    autoAdvance: false,
    onCardComplete: (info) => {
      pendingAdvance.current = true
      game.handleCardComplete(info, keyModeRef.current.keyId, keyModeRef.current.mode)
    },
  })

  keyModeRef.current = { keyId: practice.keyId, mode: practice.mode }

  // Sync preferred part on mount / home
  useEffect(() => {
    if (game.view === 'home') {
      practice.applyConfig({ partId: game.progress.preferredPart })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.view, game.progress.preferredPart])

  // Apply card config when run card index changes
  useEffect(() => {
    if (game.view !== 'play' || !game.run) return
    const idx = game.run.cardIndex
    if (game.run.mode === 'campaign' && game.activeLevel) {
      const cfg = game.campaignConfigForCard(game.activeLevel, idx)
      practice.applyConfig({
        partId: game.progress.preferredPart,
        ...cfg,
      })
    } else if (game.run.mode === 'daily') {
      const cfg = game.dailyConfigForCard(idx)
      practice.applyConfig({
        partId: game.progress.preferredPart,
        ...cfg,
      })
    }
    // After scoring, advance the musical card (demo scoreLock can pause this)
    if (pendingAdvance.current) {
      pendingAdvance.current = false
      if (practice.pauseAdvance) return
      const t = window.setTimeout(() => practice.nextCard(), 280)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.view, game.run?.cardIndex, game.run?.mode, game.activeLevel?.id])

  const startLevel = useCallback(
    (id: number) => {
      const started = game.startCampaign(id)
      if (!started) return
      const cfg = game.campaignConfigForCard(started.level, 0)
      practice.applyConfig({
        partId: game.progress.preferredPart,
        ...cfg,
      })
      window.setTimeout(() => practice.nextCard(), 50)
    },
    [game, practice],
  )

  const startDaily = useCallback(() => {
    const started = game.startDaily()
    const cfg = game.dailyConfigForCard(0)
    practice.applyConfig({
      partId: game.progress.preferredPart,
      ...cfg,
    })
    // refresh dailyCards from started
    void started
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
    })
    window.setTimeout(() => practice.nextCard(), 50)
  }, [game, practice])

  const cyclePart = useCallback(() => {
    const idx = PART_ORDER.indexOf(practice.partId)
    const next = PART_ORDER[(idx + 1) % PART_ORDER.length] as PartId
    practice.setPartId(next)
    game.setPreferredPart(next)
  }, [practice, game])

  const part = VOICE_PARTS[practice.partId]
  const staffPitches =
    practice.mode === 'phrase' && practice.phrase.length > 0
      ? practice.phrase.map((n) => n.pitch)
      : [practice.currentPitch]

  const highlights =
    practice.mode === 'phrase'
      ? staffPitches.map((_, i) => {
          if (i < practice.phraseIndex) return 'locked' as const
          if (i === practice.phraseIndex)
            return practice.locked ? ('locked' as const) : ('active' as const)
          return 'none' as const
        })
      : [practice.locked ? ('locked' as const) : ('active' as const)]

  return (
    <div className="game-shell min-h-screen" data-testid="game-shell">
      {game.view === 'home' && (
        <div className="game-frame">
          <HomeView
            progress={game.progress}
            levels={game.levels}
            isUnlocked={game.isUnlocked}
            onStartLevel={startLevel}
            onDaily={startDaily}
            onFree={startFree}
            onTrophies={() => setShowTrophies(true)}
            onSettings={() => game.setSettingsOpen(true)}
            onToggleUnlockAll={game.toggleUnlockAll}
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
                {practice.resolvedKey.label}
                {practice.mode === 'phrase' &&
                  ` · note ${Math.min(practice.phraseIndex + 1, staffPitches.length)}/${staffPitches.length}`}
              </span>
              {practice.distractor && practice.showChordLabel && practice.currentChord && (
                <span className="chord-chip" data-testid="chord-label">
                  {practice.currentChord.label}
                </span>
              )}
            </div>
            <StaffNotation
              pitches={staffPitches}
              clef={part.clef}
              keyDef={practice.resolvedKey}
              activeIndex={practice.mode === 'phrase' ? practice.phraseIndex : 0}
              highlights={highlights}
              layout={practice.mode === 'phrase' ? 'phrase' : 'single'}
            />
          </section>

          <section className="play-bottom">
            <div className="panel-game action-pad" data-testid="actions-panel">
              <button
                type="button"
                className="btn-game accent"
                onClick={() => void practice.playKey()}
                data-testid="play-tonic"
              >
                <Music2 size={16} /> Tonic
              </button>
              <button
                type="button"
                className="btn-game"
                onClick={() => void practice.playHint()}
              >
                <Lightbulb size={16} /> Hint
              </button>
              {practice.mode === 'phrase' && (
                <button
                  type="button"
                  className="btn-game"
                  onClick={() => void practice.replayPhraseHint()}
                >
                  <Redo2 size={16} /> Phrase
                </button>
              )}
              {practice.distractor && (
                <button
                  type="button"
                  className="btn-game"
                  onClick={() => void practice.replayChoir()}
                  data-testid="replay-choir"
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
              >
                <SkipForward size={16} /> Skip
              </button>
            </div>

            <div className="panel-game mic-pad" data-testid="mic-panel">
              {!practice.showMicPanel ? (
                <div className="mic-cta" data-testid="mic-cta">
                  <Mic size={28} className="mic-cta-icon" />
                  <p>Enable the mic for octave-strict pitch locks. Hold ±35¢ for ~0.5s.</p>
                  <button
                    type="button"
                    className="btn-game primary"
                    onClick={() => void practice.enableMic()}
                    data-testid="enable-mic"
                  >
                    <Mic size={16} /> Enable microphone
                  </button>
                </div>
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
                      Octave Guard — combo reset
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
          mode={practice.mode}
          setMode={practice.setMode}
          keyId={practice.keyId}
          setKeyId={practice.setKeyId}
          phraseLength={practice.phraseLength}
          setPhraseLength={practice.setPhraseLength}
          freePlay={game.run?.mode === 'free'}
          allowChromatic={
            game.run?.mode === 'free' ||
            !!getLevel(game.activeLevel?.id ?? 0)?.chromatic
          }
          onResetProgress={game.resetProgress}
          onClose={() => game.setSettingsOpen(false)}
        />
      )}
    </div>
  )
}
