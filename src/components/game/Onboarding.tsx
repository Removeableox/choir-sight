import { useCallback, useEffect, useRef, useState } from 'react'
import { Headphones, Mic, Music2, SkipForward } from 'lucide-react'
import { PART_ORDER, PART_RANGE_HINTS, VOICE_PARTS } from '../../lib/music/parts'
import { formatPitchName, pitchFromMidi } from '../../lib/music/pitch'
import type { PartId } from '../../lib/music/types'
import { createMicDetector } from '../../lib/pitch/micDetector'
import { ensureAudioRunning } from '../../lib/audio/synth'
import { isLikelyIosSafari } from '../../lib/mic/context'

export interface OnboardingResult {
  partId: PartId
  userRangeMinMidi: number | null
  userRangeMaxMidi: number | null
}

interface OnboardingProps {
  initialPart: PartId
  onComplete: (result: OnboardingResult) => void
  /** When reopened from Help, allow closing without forcing finish. */
  onDismiss?: () => void
  reopen?: boolean
}

const STEPS = ['welcome', 'part', 'proof', 'mic', 'card'] as const
type Step = (typeof STEPS)[number]

export function Onboarding({ initialPart, onComplete, onDismiss, reopen }: OnboardingProps) {
  const [step, setStep] = useState<Step>('welcome')
  const [partId, setPartId] = useState<PartId>(initialPart)
  const [showRange, setShowRange] = useState(false)
  const [lowMidi, setLowMidi] = useState<number | null>(null)
  const [highMidi, setHighMidi] = useState<number | null>(null)
  const [listening, setListening] = useState<'low' | 'high' | 'proof' | null>(null)
  const [listenHint, setListenHint] = useState<string | null>(null)
  const [proofHeard, setProofHeard] = useState<string | null>(null)
  const detectorRef = useRef<ReturnType<typeof createMicDetector> | null>(null)
  const samplesRef = useRef<number[]>([])

  useEffect(() => {
    return () => {
      detectorRef.current?.stop()
      detectorRef.current = null
    }
  }, [])

  const finish = useCallback(() => {
    detectorRef.current?.stop()
    onComplete({
      partId,
      userRangeMinMidi: lowMidi,
      userRangeMaxMidi: highMidi,
    })
  }, [onComplete, partId, lowMidi, highMidi])

  const stopListen = useCallback(() => {
    detectorRef.current?.stop()
    detectorRef.current = null
    setListening(null)
  }, [])

  const startListen = useCallback(
    async (which: 'low' | 'high' | 'proof') => {
      stopListen()
      setListenHint(null)
      samplesRef.current = []
      setListening(which)
      await ensureAudioRunning()
      const detector = createMicDetector((sample) => {
        if (sample.midi !== null && sample.probability > 0.7) {
          samplesRef.current.push(sample.midi)
        }
      })
      detectorRef.current = detector
      const listenMs = which === 'proof' ? 10_000 : 2200
      try {
        await detector.start()
        window.setTimeout(() => {
          const samples = samplesRef.current
          detector.stop()
          detectorRef.current = null
          setListening(null)
          if (samples.length < 3) {
            setListenHint(
              which === 'proof'
                ? 'Could not hear a steady pitch — try again, or skip to the home screen.'
                : 'Could not hear a steady pitch — try again a little louder.',
            )
            return
          }
          const sorted = [...samples].sort((a, b) => a - b)
          const mid = sorted[Math.floor(sorted.length / 2)]!
          const rounded = Math.round(mid)
          if (which === 'low') setLowMidi(rounded)
          else if (which === 'high') setHighMidi(rounded)
          else {
            setProofHeard(formatPitchName(rounded))
          }
          setListenHint(`Heard ${formatPitchName(rounded)}`)
        }, listenMs)
      } catch {
        setListening(null)
        setListenHint(
          which === 'proof'
            ? 'Mic unavailable — you can skip to the home screen.'
            : 'Mic unavailable — you can skip the range check.',
        )
      }
    },
    [stopListen],
  )

  const stepIndex = STEPS.indexOf(step)

  return (
    <div className="onboard-backdrop" data-testid="onboarding" role="dialog" aria-modal="true" aria-label="Welcome">
      <div className="onboard-card panel-game">
        <div className="onboard-progress" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className={`onboard-dot ${i <= stepIndex ? 'on' : ''}`} />
          ))}
        </div>

        {step === 'welcome' && (
          <div className="onboard-step" data-testid="onboard-welcome">
            <p className="eyebrow">Choir Sight</p>
            <h1>Hold Your Part</h1>
            <p>
              Sight-read flashcards for Soprano, Alto, Tenor, or Bass. Sing the note, hold it in tune,
              lock it — then survive the other three parts in Choir mode.
            </p>
            <p className="onboard-soft">Built for phones and desktops. Your mic stays on-device.</p>
            <div className="onboard-actions">
              <button type="button" className="btn-game primary" onClick={() => setStep('part')}>
                Get started
              </button>
              {reopen && onDismiss && (
                <button type="button" className="btn-game" onClick={onDismiss}>
                  Close
                </button>
              )}
            </div>
          </div>
        )}

        {step === 'part' && (
          <div className="onboard-step" data-testid="onboard-part">
            <h2>Pick your voice part</h2>
            <p>This sets your clef, default range, and which three parts the choir distractor sings.</p>
            <div className="part-pick-grid" role="listbox" aria-label="Voice part">
              {PART_ORDER.map((id) => {
                const part = VOICE_PARTS[id]
                const selected = partId === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`part-pick ${selected ? 'selected' : ''}`}
                    data-testid={`onboard-part-${id}`}
                    onClick={() => setPartId(id)}
                  >
                    <span className="part-pick-emblem">{part.shortLabel}</span>
                    <strong>{part.label}</strong>
                    <span className="part-pick-hint">{PART_RANGE_HINTS[id]}</span>
                  </button>
                )
              })}
            </div>
            <div className="onboard-actions">
              <button type="button" className="btn-game" onClick={() => setStep('welcome')}>
                Back
              </button>
              <button
                type="button"
                className="btn-game primary"
                data-testid="onboard-part-next"
                onClick={() => setStep('proof')}
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'proof' && (
          <div className="onboard-step" data-testid="onboard-proof">
            <h2>
              <Mic size={22} /> Hear you sing
            </h2>
            <p>
              Tap Listen, then sing any comfortable note for a few seconds. This proves the phone can
              hear your pitch — nothing is uploaded.
            </p>
            {proofHeard ? (
              <p className="onboard-soft" data-testid="onboard-proof-heard">
                Nice — heard {proofHeard}. Continue for a quick tip, or skip to practice.
              </p>
            ) : (
              <p className="onboard-soft">About 10 seconds. Skip anytime to go straight to home.</p>
            )}
            {listenHint && step === 'proof' && <p className="onboard-soft">{listenHint}</p>}
            <div className="onboard-actions">
              <button type="button" className="btn-game" onClick={() => setStep('part')}>
                Back
              </button>
              <button
                type="button"
                className="btn-game primary"
                data-testid="onboard-proof-listen"
                disabled={listening === 'proof'}
                onClick={() => void startListen('proof')}
              >
                {listening === 'proof' ? 'Listening…' : proofHeard ? 'Listen again' : 'Listen'}
              </button>
              <button
                type="button"
                className="btn-game"
                data-testid="onboard-proof-continue"
                onClick={() => setStep('mic')}
              >
                Continue
              </button>
              <button
                type="button"
                className="btn-game"
                data-testid="onboard-proof-skip"
                onClick={finish}
              >
                <SkipForward size={16} /> Skip to home
              </button>
            </div>
          </div>
        )}

        {step === 'mic' && (
          <div className="onboard-step" data-testid="onboard-mic">
            <h2>
              <Mic size={22} /> Microphone
            </h2>
            <p>
              Pitch detection runs entirely on your device. Audio is never uploaded or stored on a
              server.
            </p>
            <div className="onboard-callout">
              <Headphones size={18} />
              <p>
                In Choir mode, wear headphones so the distractor parts don’t bleed into the mic —
                your part is muted in the playback.
              </p>
            </div>
            {isLikelyIosSafari() && (
              <p className="onboard-soft">
                iPhone tip: unmute the Silent switch if you need to hear hints and the choir, then tap
                any Play button once so Safari unlocks audio.
              </p>
            )}
            <div className="onboard-actions">
              <button type="button" className="btn-game" onClick={() => setStep('proof')}>
                Back
              </button>
              <button
                type="button"
                className="btn-game primary"
                data-testid="onboard-mic-next"
                onClick={() => setStep('card')}
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'card' && (
          <div className="onboard-step" data-testid="onboard-card">
            <h2>
              <Music2 size={22} /> How a card works
            </h2>
            <ol className="onboard-list">
              <li>
                <strong>See</strong> the note on your staff (right octave matters).
              </li>
              <li>
                <strong>Sing</strong> it — the meter shows if you’re a little sharp or flat.
              </li>
              <li>
                <strong>Hold</strong> the written note, in the right octave, briefly to lock.
              </li>
              <li>
                Wrong octave? Coaching tells you to raise or drop — then try again.
              </li>
            </ol>

            {!showRange ? (
              <div className="onboard-range-cta">
                <p className="onboard-soft">Optional: quick range check to narrow flashcards to notes you can sing.</p>
                <button
                  type="button"
                  className="btn-game"
                  data-testid="onboard-range-start"
                  onClick={() => setShowRange(true)}
                >
                  Range check
                </button>
              </div>
            ) : (
              <div className="onboard-range" data-testid="onboard-range">
                <button
                  type="button"
                  className="btn-game"
                  disabled={listening !== null}
                  data-testid="onboard-range-low"
                  onClick={() => void startListen('low')}
                >
                  {listening === 'low' ? 'Listening…' : lowMidi !== null ? `Low: ${formatPitchName(lowMidi)}` : 'Sing lowest'}
                </button>
                <button
                  type="button"
                  className="btn-game"
                  disabled={listening !== null}
                  data-testid="onboard-range-high"
                  onClick={() => void startListen('high')}
                >
                  {listening === 'high' ? 'Listening…' : highMidi !== null ? `High: ${formatPitchName(highMidi)}` : 'Sing highest'}
                </button>
                {listenHint && <p className="onboard-soft">{listenHint}</p>}
                {(lowMidi !== null || highMidi !== null) && (
                  <p className="onboard-soft">
                    Pool will use the overlap of {VOICE_PARTS[partId].label} (
                    {pitchFromMidi(VOICE_PARTS[partId].minMidi).name}–
                    {pitchFromMidi(VOICE_PARTS[partId].maxMidi).name}) and your sung range.
                  </p>
                )}
              </div>
            )}

            <div className="onboard-actions">
              <button type="button" className="btn-game" onClick={() => setStep('mic')}>
                Back
              </button>
              <button
                type="button"
                className="btn-game primary"
                data-testid="onboard-finish"
                onClick={finish}
              >
                {reopen ? 'Save' : 'Start practicing'}
              </button>
              {!reopen && (
                <button
                  type="button"
                  className="btn-game ghost"
                  data-testid="onboard-skip"
                  onClick={finish}
                >
                  <SkipForward size={16} /> Skip intro
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
