import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  SustainedChoir,
  playChoirChord,
  playChoirPhrase,
  playPhraseHint,
  playPitchHint,
  playSuccessChime,
  playTonicCadence,
  tonicMidiForPart,
} from '../lib/audio/synth'
import { generatePhrase, generateSingleNote } from '../lib/music/generator'
import { harmonizeNote, harmonizePhrase } from '../lib/music/harmony'
import { prefersFlats, resolveKey } from '../lib/music/keys'
import {
  generateSingableLine,
  type MotionLean,
} from '../lib/music/singableLine'
import {
  LOCK_CENTS_TOLERANCE,
  LOCK_HOLD_MS,
  holdProgress as calcHoldProgress,
  matchPitch,
} from '../lib/music/matching'
import { getPart } from '../lib/music/parts'
import { effectiveMidiRange } from '../lib/music/range'
import type {
  HarmonizedChord,
  KeyDefinition,
  KeyId,
  ModeId,
  PartId,
  PhraseNote,
  Pitch,
} from '../lib/music/types'
import { createMicDetector, type MicPermissionState } from '../lib/pitch/micDetector'
import { pitchFromName } from '../lib/music/pitch'
import { ensureAudioRunning } from '../lib/audio/synth'
import { adaptiveWeights, pickWeighted } from '../lib/mastery/engine'
import type { MasteryState } from '../lib/mastery/types'
import { emptyMastery } from '../lib/mastery/engine'

export interface SessionStats {
  completed: number
  streak: number
  avgLockSec: number
  octaveSlips: number
  assisted: number
}

const initialStats: SessionStats = {
  completed: 0,
  streak: 0,
  avgLockSec: 0,
  octaveSlips: 0,
  assisted: 0,
}

export type DemoPitchMode = 'idle' | 'inTune' | 'octaveHigh' | 'locked'

export interface DemoScoreLockOpts {
  lockMs?: number
  assisted?: boolean
  octaveSlip?: boolean
  /** When true (default), do not auto-advance so screenshots can catch score/pip/XP pop. */
  pauseAdvance?: boolean
}

declare global {
  interface Window {
    __choirSightDemo?: {
      setPitch: (mode: DemoPitchMode) => void
      enableMicUi: () => void
      /** Lock + score the current card so HUD score/pips/XP update immediately. */
      scoreLock: (opts?: DemoScoreLockOpts) => void
      /** Force the current single-note card to a named pitch (e.g. "D3"). */
      setCardPitch: (name: string) => void
      setPart: (id: PartId) => void
      /** Force mic-denied UI for Playwright. */
      simulateMicDenied: () => void
      /** Clear denied/demo mic state back to the Enable CTA (for capture hygiene). */
      resetMicUi?: () => void
      /** Queue a trophy toast (play-slot); immediate skips the mid-practice defer. Use a real catalog id (e.g. first-lock). */
      forceTrophy?: (id?: string, opts?: { immediate?: boolean }) => void
      getState: () => {
        target: string
        detectedName: string | null
        locked: boolean
        octaveSlip: boolean
        coaching: string | null
        pauseAdvance: boolean
        partId: PartId
        clef: string
      }
      /** Current target MIDI (for desk/phone parity checks). */
      currentMidi: () => number | null
    }
  }
}

export interface CardCompleteInfo {
  lockMs: number
  assisted: boolean
  octaveSlip: boolean
}

export interface NoteLockInfo {
  lockMs: number
  assisted: boolean
  octaveSlip: boolean
  /** Index within the short line / phrase (0-based). */
  phrasePosition: number
  /** True when this lock finishes the card. */
  cardComplete: boolean
}

export interface PracticeSessionOptions {
  /** When false, card completion does not auto-advance (game layer controls pacing). */
  autoAdvance?: boolean
  onCardComplete?: (info: CardCompleteInfo) => void
  /** Fires on every note lock (including mid-line) for mastery / Weak Spots. */
  onNoteLock?: (info: NoteLockInfo) => void
}

export function usePracticeSession(options: PracticeSessionOptions = {}) {
  const autoAdvance = options.autoAdvance !== false
  const onCardCompleteRef = useRef(options.onCardComplete)
  onCardCompleteRef.current = options.onCardComplete
  const onNoteLockRef = useRef(options.onNoteLock)
  onNoteLockRef.current = options.onNoteLock

  const [partId, setPartId] = useState<PartId>('soprano')
  const [keyId, setKeyId] = useState<KeyId>('C')
  const [resolvedKey, setResolvedKey] = useState<KeyDefinition>(() => resolveKey('C'))
  const [mode, setMode] = useState<ModeId>('single')
  const [chromatic, setChromatic] = useState(false)
  const [phraseLength, setPhraseLength] = useState<4 | 6>(4)
  const [lineLength, setLineLength] = useState<3 | 4 | 5>(4)
  const [motionLean, setMotionLean] = useState<MotionLean>('mixed')
  const [distractor, setDistractor] = useState(false)
  const [distractorVolume, setDistractorVolume] = useState(0.28)
  const [showChordLabel, setShowChordLabel] = useState(true)
  const [choirMuted, setChoirMuted] = useState(false)
  const [autoTonic, setAutoTonic] = useState(true)
  const [headphonesDismissed, setHeadphonesDismissed] = useState(false)
  /** Beginner toggle: reveal target letter name while listening (default off). */
  const [showNoteName, setShowNoteName] = useState(false)
  const [userRangeMinMidi, setUserRangeMinMidi] = useState<number | null>(null)
  const [userRangeMaxMidi, setUserRangeMaxMidi] = useState<number | null>(null)
  const [adaptive, setAdaptive] = useState(true)
  const [forcePool, setForcePool] = useState<number[] | null>(null)
  const masteryRef = useRef<MasteryState>(emptyMastery())

  const [currentPitch, setCurrentPitch] = useState<Pitch>(() =>
    generateSingleNote('soprano', resolveKey('C')),
  )
  const [phrase, setPhrase] = useState<PhraseNote[]>([])
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [chords, setChords] = useState<HarmonizedChord[]>([])
  const [stats, setStats] = useState<SessionStats>(initialStats)

  const [micEnabled, setMicEnabled] = useState(false)
  const [micPermission, setMicPermission] = useState<MicPermissionState>('idle')
  const [micError, setMicError] = useState<string | null>(null)
  const [detectedName, setDetectedName] = useState<string | null>(null)
  const [centsOff, setCentsOff] = useState<number | null>(null)
  const [holdMs, setHoldMs] = useState(0)
  const [octaveSlip, setOctaveSlip] = useState(false)
  const [coaching, setCoaching] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [assistedThisCard, setAssistedThisCard] = useState(false)
  const [demoMicUi, setDemoMicUi] = useState(false)
  const [pauseAdvance, setPauseAdvance] = useState(false)

  const detectorRef = useRef<ReturnType<typeof createMicDetector> | null>(null)
  const choirRef = useRef(new SustainedChoir())
  const holdStartRef = useRef<number | null>(null)
  const cardStartRef = useRef<number>(performance.now())
  const lockTimesRef = useRef<number[]>([])
  const advancingRef = useRef(false)
  const slippedThisNoteRef = useRef(false)
  const targetRef = useRef<Pitch>(currentPitch)
  const keyRef = useRef(resolvedKey)
  const audioUnlockedRef = useRef(false)
  const skipAutoTonicOnceRef = useRef(true)
  const demoOverrideRef = useRef<DemoPitchMode | null>(null)

  const multiNote = mode === 'phrase' || mode === 'line'

  const activeTarget = useMemo(() => {
    if (multiNote && phrase.length > 0) {
      return phrase[Math.min(phraseIndex, phrase.length - 1)]!.pitch
    }
    return currentPitch
  }, [multiNote, phrase, phraseIndex, currentPitch])

  const currentChord = useMemo(() => {
    if (!distractor || chords.length === 0) return null
    if (multiNote) return chords[Math.min(phraseIndex, chords.length - 1)] ?? null
    return chords[0] ?? null
  }, [distractor, chords, multiNote, phraseIndex])

  useEffect(() => {
    targetRef.current = activeTarget
    keyRef.current = resolvedKey
  }, [activeTarget, resolvedKey])

  const buildCard = useCallback(
    (nextPart: PartId, nextKey: KeyDefinition, nextMode: ModeId, nextLen: 4 | 6, avoid?: number | null) => {
      const range = effectiveMidiRange(nextPart, userRangeMinMidi, userRangeMaxMidi)
      const rangeOpts = { minMidi: range.minMidi, maxMidi: range.maxMidi }
      const weightForMidi =
        adaptive && !forcePool
          ? (midi: number) => {
              const pool = [midi]
              const w = adaptiveWeights(pool, nextPart, masteryRef.current)
              return w[0] ?? 0.5
            }
          : undefined
      // For adaptive singles, rebuild weight across full candidate range via force pick helper
      const adaptivePick =
        adaptive && !forcePool
          ? (candidates: number[]) => {
              const weights = adaptiveWeights(candidates, nextPart, masteryRef.current)
              return pickWeighted(candidates, weights)
            }
          : null
      if (nextMode === 'line') {
        const preferIntervals = Object.values(masteryRef.current.byInterval)
          .filter((c) => c.attempts >= 2 && c.mastery < 0.55)
          .sort((a, b) => a.mastery - b.mastery)
          .slice(0, 3)
          .map((c) => c.semis)
        const p = generateSingableLine(nextPart, nextKey, {
          length: lineLength,
          lean: motionLean,
          preferIntervals: adaptive ? preferIntervals : undefined,
          ...rangeOpts,
        })
        setPhrase(p)
        setPhraseIndex(0)
        setCurrentPitch(p[0]!.pitch)
        setChords(
          harmonizePhrase(
            p.map((n) => n.pitch),
            nextPart,
            nextKey,
          ),
        )
      } else if (nextMode === 'phrase') {
        const p = generatePhrase(nextPart, nextKey, { length: nextLen, ...rangeOpts })
        setPhrase(p)
        setPhraseIndex(0)
        setCurrentPitch(p[0]!.pitch)
        const hs = harmonizePhrase(
          p.map((n) => n.pitch),
          nextPart,
          nextKey,
        )
        setChords(hs)
      } else {
        const note = generateSingleNote(nextPart, nextKey, {
          chromatic,
          avoidMidi: avoid ?? null,
          forcePool: forcePool ?? undefined,
          weightForMidi: forcePool
            ? undefined
            : adaptivePick
              ? (midi) => {
                  // Relative weakness from mastery cell
                  const cell = masteryRef.current.byPitch[`${nextPart}:${midi}`]
                  return Math.max(0.05, 1.05 - (cell?.mastery ?? 0.4))
                }
              : weightForMidi,
          ...rangeOpts,
        })
        setPhrase([])
        setPhraseIndex(0)
        setCurrentPitch(note)
        setChords([harmonizeNote(note, nextPart, nextKey)])
      }
      setAssistedThisCard(false)
      setLocked(false)
      setHoldMs(0)
      setOctaveSlip(false)
      setCoaching(null)
      setCentsOff(null)
      setDetectedName(null)
      holdStartRef.current = null
      slippedThisNoteRef.current = false
      advancingRef.current = false
      cardStartRef.current = performance.now()
      demoOverrideRef.current = null
    },
    [
      chromatic,
      userRangeMinMidi,
      userRangeMaxMidi,
      adaptive,
      forcePool,
      lineLength,
      motionLean,
    ],
  )

  useEffect(() => {
    const key = keyId === 'random' ? resolveKey('random') : resolveKey(keyId)
    setResolvedKey(key)
    buildCard(partId, key, mode, phraseLength)
  }, [partId, keyId, mode, phraseLength, lineLength, motionLean, chromatic, buildCard])

  const playKey = useCallback(async () => {
    audioUnlockedRef.current = true
    const part = getPart(partId)
    const tonic = tonicMidiForPart(resolvedKey.tonicPc, part.minMidi, part.maxMidi)
    await playTonicCadence(tonic)
  }, [partId, resolvedKey])

  // Auto-play tonic when key changes (after first mount), if audio unlocked or always once unlocked
  useEffect(() => {
    if (skipAutoTonicOnceRef.current) {
      skipAutoTonicOnceRef.current = false
      return
    }
    if (!autoTonic) return
    if (!audioUnlockedRef.current && !micEnabled && !distractor) return
    const id = window.setTimeout(() => {
      void playKey()
    }, 180)
    return () => window.clearTimeout(id)
  }, [resolvedKey.id, partId, autoTonic, playKey, micEnabled, distractor])

  const applyConfig = useCallback(
    (cfg: {
      partId?: PartId
      keyId?: KeyId
      mode?: ModeId
      phraseLength?: 4 | 6
      lineLength?: 3 | 4 | 5
      motionLean?: MotionLean
      chromatic?: boolean
      distractor?: boolean
      adaptive?: boolean
      forcePool?: number[] | null
    }) => {
      if (cfg.partId) setPartId(cfg.partId)
      if (cfg.keyId) setKeyId(cfg.keyId)
      if (cfg.mode) setMode(cfg.mode)
      if (cfg.phraseLength) setPhraseLength(cfg.phraseLength)
      if (cfg.lineLength) setLineLength(cfg.lineLength)
      if (cfg.motionLean) setMotionLean(cfg.motionLean)
      if (cfg.chromatic !== undefined) setChromatic(cfg.chromatic)
      if (cfg.distractor !== undefined) setDistractor(cfg.distractor)
      if (cfg.adaptive !== undefined) setAdaptive(cfg.adaptive)
      if (cfg.forcePool !== undefined) setForcePool(cfg.forcePool)
    },
    [],
  )

  const setMasterySnapshot = useCallback((m: MasteryState) => {
    masteryRef.current = m
  }, [])

  const nextCard = useCallback(() => {
    const key = keyId === 'random' ? resolveKey('random') : resolvedKey
    if (keyId === 'random') setResolvedKey(key)
    buildCard(partId, key, mode, phraseLength, mode === 'single' ? currentPitch.midi : null)
  }, [keyId, resolvedKey, partId, mode, phraseLength, currentPitch.midi, buildCard])

  const completeNote = useCallback(async () => {
    if (advancingRef.current) return
    advancingRef.current = true
    setLocked(true)
    void playSuccessChime()

    const elapsed = (performance.now() - cardStartRef.current) / 1000
    lockTimesRef.current.push(elapsed)
    const avg =
      lockTimesRef.current.reduce((a, b) => a + b, 0) / lockTimesRef.current.length

    const isMulti = mode === 'phrase' || mode === 'line'
    const isPhraseEnd = isMulti && phraseIndex >= phrase.length - 1
    const isSingle = mode === 'single'
    const lockMs = performance.now() - cardStartRef.current
    const slipped = slippedThisNoteRef.current
    const assisted = assistedThisCard

    onNoteLockRef.current?.({
      lockMs,
      assisted,
      octaveSlip: slipped,
      phrasePosition: isMulti ? phraseIndex : 0,
      cardComplete: isSingle || isPhraseEnd,
    })

    if (isSingle || isPhraseEnd) {
      setStats((s) => ({
        completed: s.completed + 1,
        streak: slipped ? 0 : s.streak + 1,
        avgLockSec: avg,
        octaveSlips: s.octaveSlips + (slipped ? 1 : 0),
        assisted: s.assisted + (assisted ? 1 : 0),
      }))
      onCardCompleteRef.current?.({
        lockMs,
        assisted,
        octaveSlip: slipped,
      })
      if (autoAdvance) {
        window.setTimeout(() => {
          nextCard()
        }, 550)
      } else {
        window.setTimeout(() => {
          advancingRef.current = false
        }, 400)
      }
    } else {
      window.setTimeout(() => {
        setPhraseIndex((i) => i + 1)
        setLocked(false)
        setHoldMs(0)
        setOctaveSlip(false)
        setCoaching(null)
        holdStartRef.current = null
        slippedThisNoteRef.current = false
        advancingRef.current = false
        cardStartRef.current = performance.now()
      }, 400)
    }
  }, [mode, phraseIndex, phrase.length, assistedThisCard, nextCard, autoAdvance])

  const applyMatchSample = useCallback(
    (midi: number | null) => {
      const target = targetRef.current
      const key = keyRef.current
      const result = matchPitch(midi, target, {
        centsTolerance: LOCK_CENTS_TOLERANCE,
        preferFlats: prefersFlats(key),
      })

      setDetectedName(result.detectedName)
      setCentsOff(midi === null ? null : result.centsOff)
      setOctaveSlip(result.octaveSlip)
      setCoaching(result.coaching)

      if (result.octaveSlip) {
        // Exclusive: slip clears lock + hold so UI never shows Locked In + Slip together
        setLocked(false)
        holdStartRef.current = null
        setHoldMs(0)
        if (!slippedThisNoteRef.current) {
          slippedThisNoteRef.current = true
          setStats((s) => ({ ...s, octaveSlips: s.octaveSlips + 1, streak: 0 }))
        }
        return
      }

      if (result.matched && !advancingRef.current) {
        const now = performance.now()
        if (holdStartRef.current === null) holdStartRef.current = now
        const held = now - holdStartRef.current
        setHoldMs(held)
        if (held >= LOCK_HOLD_MS) {
          void completeNote()
        }
      } else if (!result.matched) {
        holdStartRef.current = null
        setHoldMs(0)
        setLocked(false)
      }
    },
    [completeNote],
  )

  // Mic sampling
  useEffect(() => {
    if (!micEnabled) return

    const detector = createMicDetector((sample) => {
      if (demoOverrideRef.current) return
      applyMatchSample(sample.midi)
    })

    detectorRef.current = detector
    detector
      .start()
      .then(() => {
        setMicPermission(detector.getPermission())
        setMicError(null)
        audioUnlockedRef.current = true
      })
      .catch(() => {
        setMicPermission(detector.getPermission())
        setMicError(detector.getError())
        setMicEnabled(false)
      })

    return () => {
      detector.stop()
      detectorRef.current = null
    }
  }, [micEnabled, applyMatchSample])

  // Hands-free sustained choir when distractor on
  useEffect(() => {
    const choir = choirRef.current
    if (!distractor || !currentChord) {
      choir.stop()
      return
    }

    // Sustain the current chord; Mute Choir silences without stopping the engine.
    audioUnlockedRef.current = true
    void choir.transitionTo(currentChord, partId, distractorVolume, true)
    choir.setMuted(choirMuted)
  }, [distractor, currentChord, partId, distractorVolume, choirMuted])

  // Stop choir when distractor turns off
  useEffect(() => {
    if (!distractor) choirRef.current.stop()
  }, [distractor])

  useEffect(() => {
    choirRef.current.setMuted(choirMuted)
  }, [choirMuted])

  useEffect(() => {
    return () => choirRef.current.stop()
  }, [])

  const enableMic = useCallback(async () => {
    setMicError(null)
    setMicPermission('requesting')
    try {
      await ensureAudioRunning()
    } catch {
      /* continue — getUserMedia path also resumes */
    }
    setMicEnabled(true)
    setDemoMicUi(false)
  }, [])

  const disableMic = useCallback(() => {
    setMicEnabled(false)
    setDemoMicUi(false)
    demoOverrideRef.current = null
  }, [])

  const resumeAudio = useCallback(async () => {
    await ensureAudioRunning()
    await detectorRef.current?.resumeAudio()
  }, [])

  const setUserRange = useCallback((min: number | null, max: number | null) => {
    setUserRangeMinMidi(min)
    setUserRangeMaxMidi(max)
  }, [])

  const playHint = useCallback(async () => {
    audioUnlockedRef.current = true
    setAssistedThisCard(true)
    if ((mode === 'phrase' || mode === 'line') && phrase.length > 0) {
      await playPhraseHint(phrase.map((n) => n.pitch))
    } else {
      await playPitchHint(currentPitch)
    }
  }, [mode, phrase, currentPitch])

  const replayPhraseHint = useCallback(async () => {
    audioUnlockedRef.current = true
    setAssistedThisCard(true)
    if (phrase.length > 0) await playPhraseHint(phrase.map((n) => n.pitch))
  }, [phrase])

  const replayChoir = useCallback(async () => {
    if (!distractor || chords.length === 0) return
    audioUnlockedRef.current = true
    if (mode === 'phrase' || mode === 'line') {
      await playChoirPhrase(chords, partId, distractorVolume)
    } else if (chords[0]) {
      await playChoirChord(chords[0], partId, distractorVolume)
    }
  }, [distractor, chords, mode, partId, distractorVolume])

  // Demo / Playwright pitch simulation hook
  useEffect(() => {
    window.__choirSightDemo = {
      enableMicUi: () => {
        setDemoMicUi(true)
        setMicPermission('granted')
        setMicError(null)
      },
      setPitch: (demoMode: DemoPitchMode) => {
        setDemoMicUi(true)
        setMicPermission('granted')
        demoOverrideRef.current = demoMode
        const target = targetRef.current
        if (demoMode === 'idle') {
          setDetectedName(null)
          setCentsOff(null)
          setOctaveSlip(false)
          setCoaching(null)
          setHoldMs(0)
          setLocked(false)
          holdStartRef.current = null
          return
        }
        if (demoMode === 'inTune') {
          setLocked(false)
          setOctaveSlip(false)
          setCoaching(null)
          applyMatchSample(target.midi + 0.05)
          setHoldMs(220)
          holdStartRef.current = performance.now() - 220
          return
        }
        if (demoMode === 'octaveHigh') {
          setLocked(false)
          setHoldMs(0)
          holdStartRef.current = null
          applyMatchSample(target.midi + 12)
          return
        }
        if (demoMode === 'locked') {
          setDetectedName(target.name)
          setCentsOff(5)
          setOctaveSlip(false)
          setCoaching(null)
          setHoldMs(LOCK_HOLD_MS)
          setLocked(true)
        }
      },
      scoreLock: (opts: DemoScoreLockOpts = {}) => {
        setDemoMicUi(true)
        setMicPermission('granted')
        setMicError(null)
        demoOverrideRef.current = 'locked'
        const pause = opts.pauseAdvance !== false
        setPauseAdvance(pause)
        const target = targetRef.current
        const slip = !!opts.octaveSlip
        if (slip) {
          applyMatchSample(target.midi + 12)
          setLocked(false)
          setHoldMs(0)
          holdStartRef.current = null
          // Slip still counts as a card outcome when not mid-line.
          if (!(mode === 'phrase' || mode === 'line') || phraseIndex >= phrase.length - 1) {
            onCardCompleteRef.current?.({
              lockMs: opts.lockMs ?? 2000,
              assisted: !!opts.assisted,
              octaveSlip: true,
            })
          }
          return
        }
        // Drive the real lock path so mid-line notes advance phraseIndex.
        holdStartRef.current = performance.now() - LOCK_HOLD_MS
        setHoldMs(LOCK_HOLD_MS)
        setDetectedName(target.name)
        setCentsOff(5)
        setOctaveSlip(false)
        setCoaching(null)
        setAssistedThisCard(!!opts.assisted || assistedThisCard)
        void completeNote()
      },
      setCardPitch: (name: string) => {
        const pitch = pitchFromName(name)
        setMode('single')
        setPhrase([])
        setPhraseIndex(0)
        setCurrentPitch(pitch)
        setChords([harmonizeNote(pitch, partId, keyRef.current)])
        setAssistedThisCard(false)
        setLocked(false)
        setHoldMs(0)
        setOctaveSlip(false)
        setCoaching(null)
        setCentsOff(null)
        setDetectedName(null)
        targetRef.current = pitch
        cardStartRef.current = performance.now()
        demoOverrideRef.current = null
      },
      setPart: (id: PartId) => {
        setPartId(id)
      },
      simulateMicDenied: () => {
        setDemoMicUi(false)
        setMicEnabled(false)
        setMicPermission('denied')
        setMicError(
          'Microphone access was denied. Use the steps below to re-enable it, then try again.',
        )
      },
      resetMicUi: () => {
        setDemoMicUi(false)
        setMicEnabled(false)
        setMicPermission('idle')
        setMicError(null)
        demoOverrideRef.current = null
        setOctaveSlip(false)
        setCoaching(null)
        setDetectedName(null)
        setCentsOff(null)
        setHoldMs(0)
        setLocked(false)
        holdStartRef.current = null
      },
      getState: () => ({
        target: targetRef.current.name,
        detectedName,
        locked,
        octaveSlip,
        coaching,
        pauseAdvance,
        partId,
        clef: getPart(partId).clef,
      }),
      currentMidi: () => targetRef.current?.midi ?? null,
    }
    return () => {
      delete window.__choirSightDemo
    }
  }, [
    applyMatchSample,
    completeNote,
    detectedName,
    locked,
    octaveSlip,
    coaching,
    pauseAdvance,
    partId,
    mode,
    phraseIndex,
    phrase.length,
    assistedThisCard,
  ])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (e.code === 'Space') {
        e.preventDefault()
        void playKey()
      } else if (e.key === 'h' || e.key === 'H') {
        void playHint()
      } else if (e.key === 'r' || e.key === 'R') {
        void replayChoir()
      } else if (e.key === 'n' || e.key === 'N' || e.key === 'ArrowRight') {
        setStats((s) => ({ ...s, streak: 0 }))
        nextCard()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playKey, playHint, replayChoir, nextCard])

  const showMicPanel =
    micEnabled ||
    demoMicUi ||
    micPermission === 'denied' ||
    micPermission === 'error' ||
    micPermission === 'no-device' ||
    micPermission === 'unsupported' ||
    micPermission === 'insecure'

  return {
    partId,
    setPartId,
    keyId,
    setKeyId,
    resolvedKey,
    mode,
    setMode,
    chromatic,
    setChromatic,
    phraseLength,
    setPhraseLength,
    lineLength,
    setLineLength,
    motionLean,
    setMotionLean,
    distractor,
    setDistractor,
    distractorVolume,
    setDistractorVolume,
    showChordLabel,
    setShowChordLabel,
    choirMuted,
    setChoirMuted,
    autoTonic,
    setAutoTonic,
    headphonesDismissed,
    setHeadphonesDismissed,
    showNoteName,
    setShowNoteName,
    userRangeMinMidi,
    userRangeMaxMidi,
    setUserRange,
    adaptive,
    setAdaptive,
    forcePool,
    setForcePool,
    setMasterySnapshot,
    currentPitch,
    phrase,
    phraseIndex,
    chords,
    currentChord,
    stats,
    micPermission,
    micError,
    micEnabled,
    showMicPanel,
    pauseAdvance,
    setPauseAdvance,
    enableMic,
    disableMic,
    resumeAudio,
    detectedName,
    centsOff,
    holdProgress: calcHoldProgress(holdMs),
    octaveSlip,
    coaching,
    locked,
    assistedThisCard,
    activeTarget,
    playKey,
    playHint,
    replayPhraseHint,
    replayChoir,
    nextCard,
    applyConfig,
  }
}
