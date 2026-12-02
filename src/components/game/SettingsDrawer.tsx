import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { SELECTABLE_KEYS, KEYS } from '../../lib/music/keys'
import type { KeyId, ModeId, PartId } from '../../lib/music/types'
import { PART_ORDER, PART_RANGE_HINTS, VOICE_PARTS } from '../../lib/music/parts'
import { MicTestMeter } from './MicTestMeter'

const GOAL_PRESETS = [5, 10, 15, 20]

interface SettingsDrawerProps {
  distractor: boolean
  setDistractor: (v: boolean) => void
  distractorVolume: number
  setDistractorVolume: (v: number) => void
  showChordLabel: boolean
  setShowChordLabel: (v: boolean) => void
  autoTonic: boolean
  setAutoTonic: (v: boolean) => void
  showNoteName: boolean
  setShowNoteName: (v: boolean) => void
  chromatic: boolean
  setChromatic: (v: boolean) => void
  adaptive?: boolean
  setAdaptive?: (v: boolean) => void
  mode: ModeId
  setMode?: (v: ModeId) => void
  keyId?: KeyId
  setKeyId?: (v: KeyId) => void
  phraseLength?: 4 | 6
  setPhraseLength?: (v: 4 | 6) => void
  preferredPart?: PartId
  setPreferredPart?: (p: PartId) => void
  freePlay?: boolean
  allowChromatic: boolean
  dailyGoalMinutes?: number
  onSetDailyGoal?: (minutes: number) => void
  onResetProgress?: () => void
  onHelp?: () => void
  onClose: () => void
}

export function SettingsDrawer(props: SettingsDrawerProps) {
  const [customGoal, setCustomGoal] = useState(String(props.dailyGoalMinutes ?? 10))
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null
    const focusTarget =
      closeBtnRef.current ??
      dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
    focusTarget?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        props.onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openerRef.current?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount/unmount only
  }, [])

  return (
    <div
      className="modal-backdrop"
      data-testid="settings-drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose()
      }}
    >
      <div
        ref={dialogRef}
        className="modal-card panel-game settings-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-label="Settings"
      >
        <div className="modal-head">
          <h2 id={titleId}>Settings</h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="icon-btn"
            onClick={props.onClose}
            aria-label="Close settings"
            data-testid="settings-close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="drawer-body">
          {props.setPreferredPart && props.preferredPart && (
            <label className="toggle-row">
              <span>Voice part</span>
              <select
                value={props.preferredPart}
                onChange={(e) => props.setPreferredPart?.(e.target.value as PartId)}
                className="drawer-select"
                aria-label="Preferred voice part"
                data-testid="settings-part"
              >
                {PART_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {VOICE_PARTS[id].label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {props.preferredPart && (
            <p className="settings-hint">{PART_RANGE_HINTS[props.preferredPart]}</p>
          )}

          {props.onSetDailyGoal && (
            <div className="goal-editor settings-goal" data-testid="daily-goal-settings">
              <p className="goal-editor-label">Daily practice goal</p>
              <p className="settings-hint">
                Streaks count days you hit this time goal. Changing it mid-day keeps today’s practice.
              </p>
              <div className="goal-presets">
                {GOAL_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`btn-game btn-slim ${(props.dailyGoalMinutes ?? 10) === m ? 'primary' : ''}`}
                    data-testid={`goal-preset-${m}`}
                    onClick={() => {
                      props.onSetDailyGoal?.(m)
                      setCustomGoal(String(m))
                    }}
                  >
                    {m} min
                  </button>
                ))}
              </div>
              <label className="goal-custom">
                <span>Custom (minutes)</span>
                <div className="goal-custom-row">
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={customGoal}
                    onChange={(e) => setCustomGoal(e.target.value)}
                    data-testid="goal-custom-input"
                    aria-label="Custom daily goal in minutes"
                  />
                  <button
                    type="button"
                    className="btn-game primary btn-slim"
                    data-testid="edit-daily-goal"
                    onClick={() => {
                      const n = Number(customGoal)
                      if (!Number.isFinite(n) || n < 1) return
                      props.onSetDailyGoal?.(Math.round(n))
                    }}
                  >
                    Save
                  </button>
                </div>
              </label>
            </div>
          )}

          <MicTestMeter />

          {props.freePlay && props.setMode && props.setKeyId && (
            <>
              <label className="toggle-row">
                <span>Mode</span>
                <select
                  value={props.mode}
                  onChange={(e) => props.setMode?.(e.target.value as ModeId)}
                  className="drawer-select"
                >
                  <option value="single">Single note</option>
                  <option value="phrase">Phrase</option>
                </select>
              </label>
              <label className="toggle-row">
                <span>Key</span>
                <select
                  value={props.keyId}
                  onChange={(e) => props.setKeyId?.(e.target.value as KeyId)}
                  className="drawer-select"
                  aria-label="Key signature"
                >
                  {SELECTABLE_KEYS.map((id) => (
                    <option key={id} value={id}>
                      {id === 'random' ? 'Random Key' : KEYS[id].label}
                    </option>
                  ))}
                </select>
              </label>
              {props.mode === 'phrase' && props.setPhraseLength && (
                <label className="toggle-row">
                  <span>Phrase length</span>
                  <select
                    value={props.phraseLength ?? 4}
                    onChange={(e) =>
                      props.setPhraseLength?.(Number(e.target.value) as 4 | 6)
                    }
                    className="drawer-select"
                  >
                    <option value={4}>4</option>
                    <option value={6}>6</option>
                  </select>
                </label>
              )}
            </>
          )}
          <label className="toggle-row">
            <span>3-Part Choir Distractor</span>
            <input
              type="checkbox"
              checked={props.distractor}
              onChange={(e) => props.setDistractor(e.target.checked)}
              data-testid="distractor-toggle"
            />
          </label>
          {props.distractor && (
            <label className="toggle-row">
              <span>Distractor volume</span>
              <input
                type="range"
                min={0.05}
                max={0.6}
                step={0.01}
                value={props.distractorVolume}
                onChange={(e) => props.setDistractorVolume(Number(e.target.value))}
                aria-label="Distractor volume"
              />
            </label>
          )}
          <label className="toggle-row">
            <span>Chord label</span>
            <input
              type="checkbox"
              checked={props.showChordLabel}
              onChange={(e) => props.setShowChordLabel(e.target.checked)}
            />
          </label>
          <label className="toggle-row">
            <span>Auto tonic on key change</span>
            <input
              type="checkbox"
              checked={props.autoTonic}
              onChange={(e) => props.setAutoTonic(e.target.checked)}
            />
          </label>
          <label className="toggle-row">
            <span>Show note name</span>
            <input
              type="checkbox"
              checked={props.showNoteName}
              onChange={(e) => props.setShowNoteName(e.target.checked)}
              data-testid="show-note-name"
            />
          </label>
          {props.setAdaptive && (
            <label className="toggle-row">
              <span>Adaptive weak-spot weighting</span>
              <input
                type="checkbox"
                checked={props.adaptive ?? true}
                onChange={(e) => props.setAdaptive?.(e.target.checked)}
                data-testid="adaptive-toggle"
              />
            </label>
          )}
          {props.allowChromatic && props.mode === 'single' && (
            <label className="toggle-row">
              <span>Chromatic</span>
              <input
                type="checkbox"
                checked={props.chromatic}
                onChange={(e) => props.setChromatic(e.target.checked)}
              />
            </label>
          )}
          {props.onHelp && (
            <button type="button" className="btn-game" onClick={props.onHelp} data-testid="settings-help">
              Help &amp; welcome
            </button>
          )}
          {props.onResetProgress && (
            <div className="reset-progress">
              <p className="reset-hint">Clear XP, levels, trophies, and daily streak.</p>
              <button
                type="button"
                className="btn-game danger"
                data-testid="reset-progress"
                onClick={() => {
                  if (
                    window.confirm(
                      'Reset all progress? This clears XP, stars, trophies, and unlocks.',
                    )
                  ) {
                    props.onResetProgress?.()
                    props.onClose()
                  }
                }}
              >
                Reset progress
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
