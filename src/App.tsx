import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { StaffNotation } from './components/StaffNotation'
import { PitchMeter } from './components/PitchMeter'
import { usePracticeSession } from './hooks/usePracticeSession'
import { SELECTABLE_KEYS, KEYS } from './lib/music/keys'
import { PART_ORDER, VOICE_PARTS } from './lib/music/parts'
import type { KeyId, PartId } from './lib/music/types'

function keyLabel(id: KeyId): string {
  if (id === 'random') return 'Random Key'
  return KEYS[id].label
}

export default function App() {
  const s = usePracticeSession()
  const part = VOICE_PARTS[s.partId]

  const staffPitches =
    s.mode === 'phrase' && s.phrase.length > 0
      ? s.phrase.map((n) => n.pitch)
      : [s.currentPitch]

  const highlights =
    s.mode === 'phrase'
      ? staffPitches.map((_, i) => {
          if (i < s.phraseIndex) return 'locked' as const
          if (i === s.phraseIndex) return s.locked ? ('locked' as const) : ('active' as const)
          return 'none' as const
        })
      : [s.locked ? ('locked' as const) : ('active' as const)]

  return (
    <div className="app-shell min-h-screen">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--ink-muted)]">
              Choir practice
            </p>
            <h1 className="font-display text-4xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
              Choir Sight
            </h1>
            <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-[var(--ink-soft)]">
              Instantaneous clef-reading in key — hold your part against the choir.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--ink-soft)]">
            <Stat label="Done" value={String(s.stats.completed)} />
            <Stat label="Streak" value={String(s.stats.streak)} />
            <Stat
              label="Avg lock"
              value={s.stats.avgLockSec > 0 ? `${s.stats.avgLockSec.toFixed(1)}s` : '—'}
            />
            <Stat label="Octave slips" value={String(s.stats.octaveSlips)} />
          </div>
        </header>

        <section className="panel space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3">
              <Label>Voice part</Label>
              <div className="flex flex-wrap gap-2" role="group" aria-label="SATB part selector">
                {PART_ORDER.map((id) => (
                  <PartButton
                    key={id}
                    id={id}
                    active={s.partId === id}
                    onClick={() => s.setPartId(id)}
                  />
                ))}
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                {part.label} · {clefLabel(part.clef)} · {rangeLabel(part.id)}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:w-[28rem]">
              <div>
                <Label>Key</Label>
                <select
                  className="control mt-1.5 w-full"
                  value={s.keyId}
                  onChange={(e) => s.setKeyId(e.target.value as KeyId)}
                  aria-label="Key signature"
                >
                  {SELECTABLE_KEYS.map((id) => (
                    <option key={id} value={id}>
                      {keyLabel(id)}
                    </option>
                  ))}
                </select>
                {s.keyId === 'random' && (
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    Now: {s.resolvedKey.label}
                  </p>
                )}
              </div>
              <div>
                <Label>Mode</Label>
                <div className="mt-1.5 flex gap-2">
                  <ToggleChip
                    active={s.mode === 'single'}
                    onClick={() => s.setMode('single')}
                  >
                    Single note
                  </ToggleChip>
                  <ToggleChip
                    active={s.mode === 'phrase'}
                    onClick={() => s.setMode('phrase')}
                  >
                    Phrase
                  </ToggleChip>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--rule)] pt-4">
            {s.mode === 'single' && (
              <label className="inline-flex items-center gap-2 text-sm text-[var(--ink-soft)]">
                <input
                  type="checkbox"
                  checked={s.chromatic}
                  onChange={(e) => s.setChromatic(e.target.checked)}
                  className="accent-[var(--ink)]"
                />
                Chromatic
              </label>
            )}
            {s.mode === 'phrase' && (
              <div className="flex items-center gap-2 text-sm text-[var(--ink-soft)]">
                <span>Length</span>
                <ToggleChip
                  active={s.phraseLength === 4}
                  onClick={() => s.setPhraseLength(4)}
                >
                  4
                </ToggleChip>
                <ToggleChip
                  active={s.phraseLength === 6}
                  onClick={() => s.setPhraseLength(6)}
                >
                  6
                </ToggleChip>
              </div>
            )}
            <label className="inline-flex items-center gap-2 text-sm text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={s.distractor}
                onChange={(e) => s.setDistractor(e.target.checked)}
                className="accent-[var(--ink)]"
                data-testid="distractor-toggle"
              />
              3-Part Choir Distractor
            </label>
            {s.distractor && (
              <>
                <label className="inline-flex items-center gap-2 text-sm text-[var(--ink-soft)]">
                  Volume
                  <input
                    type="range"
                    min={0.05}
                    max={0.6}
                    step={0.01}
                    value={s.distractorVolume}
                    onChange={(e) => s.setDistractorVolume(Number(e.target.value))}
                    className="w-24 accent-[var(--ink)]"
                    aria-label="Distractor volume"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[var(--ink-soft)]">
                  <input
                    type="checkbox"
                    checked={s.showChordLabel}
                    onChange={(e) => s.setShowChordLabel(e.target.checked)}
                    className="accent-[var(--ink)]"
                  />
                  Chord label
                </label>
              </>
            )}
          </div>

          {s.distractor && (
            <p
              className="rounded-md bg-[var(--amber-soft)] px-3 py-2 text-sm text-[var(--amber-ink)]"
              data-testid="headphones-tip"
            >
              Headphones recommended — speaker audio can bleed into the mic and confuse pitch
              detection. Your {part.label.toLowerCase()} part is muted; sing against the other three
              voices.
            </p>
          )}
        </section>

        <section className="panel relative overflow-hidden p-3 sm:p-6">
          <div className="pointer-events-none absolute inset-0 paper-grain" aria-hidden />
          <div className="relative">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.16em] text-[var(--ink-muted)]">
                {s.resolvedKey.label}
                {s.mode === 'phrase' && (
                  <span>
                    {' '}
                    · note {Math.min(s.phraseIndex + 1, staffPitches.length)}/{staffPitches.length}
                  </span>
                )}
              </p>
              {s.distractor && s.showChordLabel && s.currentChord && (
                <p
                  className="rounded border border-[var(--rule)] bg-[var(--paper)] px-2 py-0.5 font-display text-lg text-[var(--ink)]"
                  data-testid="chord-label"
                >
                  {s.currentChord.label}
                </p>
              )}
            </div>
            <StaffNotation
              pitches={staffPitches}
              clef={part.clef}
              keyDef={s.resolvedKey}
              activeIndex={s.mode === 'phrase' ? s.phraseIndex : 0}
              highlights={highlights}
            />
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="panel space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap gap-2">
              <ActionButton onClick={() => void s.playKey()} title="Space">
                Play Key / Tonic
              </ActionButton>
              <ActionButton onClick={() => void s.playHint()} title="H">
                Play Hint
              </ActionButton>
              {s.mode === 'phrase' && (
                <ActionButton onClick={() => void s.replayPhraseHint()}>
                  Replay Phrase Hint
                </ActionButton>
              )}
              {s.distractor && (
                <ActionButton onClick={() => void s.replayChoir()} title="R">
                  Replay Choir
                </ActionButton>
              )}
              <ActionButton onClick={s.nextCard} title="N / →" variant="ghost">
                Skip / Next
              </ActionButton>
            </div>
            <p className="text-xs text-[var(--ink-muted)]">
              Shortcuts: Space tonic · H hint · R choir · N / → next
              {s.assistedThisCard ? ' · assisted' : ''}
            </p>
          </div>

          <div className="panel space-y-4 p-4 sm:p-5">
            {!s.micEnabled ? (
              <div className="space-y-3">
                <p className="text-sm text-[var(--ink-soft)]">
                  Enable the microphone for octave-strict pitch detection. Hold each target within
                  ±35¢ for about half a second to lock in.
                </p>
                <ActionButton onClick={() => void s.enableMic()} data-testid="enable-mic">
                  Enable microphone
                </ActionButton>
                {s.micError && (
                  <p className="text-sm text-[var(--crimson)]" role="alert">
                    {s.micError}
                  </p>
                )}
              </div>
            ) : (
              <PitchMeter
                centsOff={s.centsOff}
                detectedName={s.detectedName}
                targetName={s.activeTarget.name}
                holdProgress={s.holdProgress}
                octaveSlip={s.octaveSlip}
                coaching={s.coaching}
                locked={s.locked}
                micActive={s.micPermission === 'granted'}
              />
            )}
            {s.micPermission === 'denied' && (
              <p className="text-sm text-[var(--crimson)]">
                Mic blocked. Check browser site settings and reload.
              </p>
            )}
          </div>
        </section>

        <footer className="pb-6 text-center text-xs text-[var(--ink-muted)]">
          Built for choir sight-singing — stay in your octave, hold your part.
        </footer>
      </div>
    </div>
  )
}

function Label({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
      {children}
    </p>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-[4.5rem]">
      <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">{label}</p>
      <p className="font-display text-xl text-[var(--ink)] tabular-nums">{value}</p>
    </div>
  )
}

function PartButton({
  id,
  active,
  onClick,
}: {
  id: PartId
  active: boolean
  onClick: () => void
}) {
  const part = VOICE_PARTS[id]
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={`part-${id}`}
      className={`rounded-md px-3 py-2 text-sm font-medium transition ${
        active
          ? 'bg-[var(--ink)] text-[var(--paper)]'
          : 'bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:bg-[var(--rule)]'
      }`}
      aria-pressed={active}
    >
      {part.label}
    </button>
  )
}

function ToggleChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md px-3 py-1.5 text-sm transition ${
        active
          ? 'bg-[var(--ink)] text-[var(--paper)]'
          : 'bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:bg-[var(--rule)]'
      }`}
      aria-pressed={active}
    >
      {children}
    </button>
  )
}

function ActionButton({
  children,
  onClick,
  title,
  variant = 'solid',
  ...rest
}: {
  children: ReactNode
  onClick: () => void
  title?: string
  variant?: 'solid' | 'ghost'
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={
        variant === 'solid'
          ? 'rounded-md bg-[var(--ink)] px-3 py-2 text-sm font-medium text-[var(--paper)] transition hover:opacity-90'
          : 'rounded-md border border-[var(--rule)] bg-transparent px-3 py-2 text-sm font-medium text-[var(--ink-soft)] transition hover:bg-[var(--paper-deep)]'
      }
      {...rest}
    >
      {children}
    </button>
  )
}

function clefLabel(clef: string): string {
  if (clef === 'bass') return 'Bass clef'
  if (clef === 'treble8vb') return 'Treble 8vb'
  return 'Treble clef'
}

function rangeLabel(id: PartId): string {
  const map: Record<PartId, string> = {
    bass: 'F2–D4',
    tenor: 'C3–G4',
    alto: 'G3–D5',
    soprano: 'C4–G5',
  }
  return map[id]
}
