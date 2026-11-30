import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { createMicDetector } from '../../lib/pitch/micDetector'
import { ensureAudioRunning } from '../../lib/audio/synth'

/** Level meter for Settings → Test mic. */
export function MicTestMeter() {
  const [active, setActive] = useState(false)
  const [level, setLevel] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const detectorRef = useRef<ReturnType<typeof createMicDetector> | null>(null)
  const rafRef = useRef(0)

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current)
      detectorRef.current?.stop()
    }
  }, [])

  const stop = () => {
    cancelAnimationFrame(rafRef.current)
    detectorRef.current?.stop()
    detectorRef.current = null
    setActive(false)
    setLevel(0)
    setNote(null)
  }

  const start = async () => {
    setError(null)
    stop()
    await ensureAudioRunning()
    const detector = createMicDetector((sample) => {
      setNote(sample.midi !== null ? String(Math.round(sample.midi)) : null)
    })
    detectorRef.current = detector
    try {
      await detector.start()
      setActive(true)
      const tick = () => {
        const rms = detector.getRmsLevel()
        // Map soft RMS to 0–100 display
        const pct = Math.min(100, Math.round(Math.sqrt(rms) * 420))
        setLevel(pct)
        rafRef.current = requestAnimationFrame(tick)
      }
      rafRef.current = requestAnimationFrame(tick)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mic test failed')
      setActive(false)
    }
  }

  return (
    <div className="mic-test" data-testid="mic-test">
      <div className="mic-test-head">
        <span>Test mic</span>
        {!active ? (
          <button type="button" className="btn-game" onClick={() => void start()} data-testid="mic-test-start">
            <Mic size={14} /> Start
          </button>
        ) : (
          <button type="button" className="btn-game" onClick={stop} data-testid="mic-test-stop">
            <Square size={14} /> Stop
          </button>
        )}
      </div>
      <div className="mic-test-track" aria-label="Microphone level" aria-valuenow={level} role="meter" aria-valuemin={0} aria-valuemax={100}>
        <div className="mic-test-fill" style={{ width: `${level}%` }} />
      </div>
      {note && active && <p className="mic-test-note">Hearing MIDI ~{note}</p>}
      {error && <p className="mic-test-error">{error}</p>}
    </div>
  )
}
