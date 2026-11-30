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
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-3 py-4 sm:gap-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--ink-muted)] sm:text-[11px]">
              Choir practice
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
              Choir Sight
            </h1>
            <p className="mt-0.5 max-w-xl text-[13px] leading-snug text-[var(--ink-soft)] sm:mt-1 sm:text-[15px] sm:leading-relaxed">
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

        <section className="panel space-y-3 p-3 sm:space-y-4 sm:p-5" data-testid="controls-panel">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
            <div className="space-y-2 sm:space-y-3">
              <Label>Voice part</Label>
              <div className="flex flex-wrap gap-1.5 sm:gap-2" role="group" aria-label="SATB part selector">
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
                <div className="relative mt-1.5">
                  <select
                    className="control key-select w-full"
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
                  <span className="key-chevron" aria-hidden>
                    ▾
                  </span>
                </div>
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

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--rule)] pt-3">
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
                onChange={(e) => {
                  s.setDistractor(e.target.checked)
                  if (e.target.checked) s.setHeadphonesDismissed(false)
                }}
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
            <label className="inline-flex items-center gap-2 text-sm text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={s.autoTonic}
                onChange={(e) => s.setAutoTonic(e.target.checked)}
                className="accent-[var(--ink)]"
              />
              Auto tonic on key change
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={s.showNoteName}
                onChange={(e) => s.setShowNoteName(e.target.checked)}
                className="accent-[var(--ink)]"
                data-testid="show-note-name"
              />
              Show note name
            </label>
          </div>

          {s.distractor && !s.headphonesDismissed && (
            <div
              className="headphones-pill flex items-center gap-2"
              data-testid="headphones-tip"
              role="status"
            >
              <span className="min-w-0 flex-1 text-[12px] leading-snug sm:text-sm">
                Headphones recommended — your part is muted in the choir
              </span>
              <button
                type="button"
                className="shrink-0 rounded px-1.5 py-0.5 text-[var(--amber-ink)] hover:bg-[var(--paper)]"
                aria-label="Dismiss headphones tip"
                onClick={() => s.setHeadphonesDismissed(true)}
              >
                ×
              </button>
            </div>
          )}
        </section>

        <section className="panel relative overflow-hidden px-2 py-3 sm:p-6" data-testid="staff-panel">
          <div className="pointer-events-none absolute inset-0 paper-grain" aria-hidden />
          <div className="relative">
            <div className="mb-1 flex items-center justify-between gap-3 sm:mb-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] sm:text-xs">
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
                  className="rounded border border-[var(--rule)] bg-[var(--paper)] px-2 py-0.5 font-display text-base text-[var(--ink)] sm:text-lg"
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
              layout={s.mode === 'phrase' ? 'phrase' : 'single'}
            />
          </div>
        </section>

        <section className="grid gap-3 sm:gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="panel space-y-3 p-3 sm:space-y-4 sm:p-5" data-testid="actions-panel">
            <div className="flex flex-wrap gap-2">
              <ActionButton
                onClick={() => void s.playKey()}
                title="Space"
                variant="accent"
                data-testid="play-tonic"
              >
                <IconTone /> Play Key / Tonic
              </ActionButton>
              <ActionButton onClick={() => void s.playHint()} title="H" variant="ghost">
                <IconHint /> Play Hint
              </ActionButton>
              {s.mode === 'phrase' && (
                <ActionButton onClick={() => void s.replayPhraseHint()} variant="ghost">
                  <IconReplay /> Replay Phrase
                </ActionButton>
              )}
              {s.distractor && (
                <>
                  <ActionButton
                    onClick={() => void s.replayChoir()}
                    title="R"
                    variant="ghost"
                    data-testid="replay-choir"
                  >
                    <IconChoir /> Replay Choir
                  </ActionButton>
                  <ActionButton
                    onClick={() => s.setChoirMuted(!s.choirMuted)}
                    variant="ghost"
                    data-testid="mute-choir"
                    aria-pressed={s.choirMuted}
                  >
                    {s.choirMuted ? <IconUnmute /> : <IconMute />}{' '}
                    {s.choirMuted ? 'Unmute Choir' : 'Mute Choir'}
                  </ActionButton>
                </>
              )}
              <ActionButton onClick={s.nextCard} title="N / →" variant="ghost">
                <IconNext /> Skip / Next
              </ActionButton>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)] sm:text-xs">
              Shortcuts: Space tonic · H hint · R choir · N / → next
              {s.assistedThisCard ? ' · assisted' : ''}
            </p>
          </div>

          <div className="panel space-y-3 p-3 sm:space-y-4 sm:p-5" data-testid="mic-panel">
            {!s.showMicPanel ? (
              <div className="space-y-3">
                <p className="text-sm text-[var(--ink-soft)]">
                  Enable the microphone for octave-strict pitch detection. Hold each target within
                  ±35¢ for about half a second to lock in.
                </p>
                <ActionButton
                  onClick={() => void s.enableMic()}
                  data-testid="enable-mic"
                  variant="solid"
                >
                  Enable microphone
                </ActionButton>
                {s.micError && (
                  <p className="text-sm text-[var(--crimson)]" role="alert">
                    {s.micError}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--emerald)]">
                    Mic live
                  </p>
                  {s.micEnabled && (
                    <button
                      type="button"
                      className="text-xs text-[var(--ink-muted)] underline-offset-2 hover:underline"
                      onClick={s.disableMic}
                    >
                      Turn off
                    </button>
                  )}
                </div>
                <PitchMeter
                  centsOff={s.centsOff}
                  detectedName={s.detectedName}
                  targetName={s.activeTarget.name}
                  revealTargetName={
                    s.showNoteName || s.locked || s.assistedThisCard
                  }
                  holdProgress={s.holdProgress}
                  octaveSlip={s.octaveSlip}
                  coaching={s.coaching}
                  locked={s.locked}
                  micActive={s.micPermission === 'granted' || s.showMicPanel}
                />
              </div>
            )}
            {s.micPermission === 'denied' && (
              <p className="text-sm text-[var(--crimson)]">
                Mic blocked. Check browser site settings and reload.
              </p>
            )}
          </div>
        </section>

        <footer className="pb-4 text-center text-xs text-[var(--ink-muted)] sm:pb-6">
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
    <div className="min-w-[3.75rem] sm:min-w-[4.5rem]">
      <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">{label}</p>
      <p className="font-display text-lg text-[var(--ink)] tabular-nums sm:text-xl">{value}</p>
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
      className={`rounded-md px-2.5 py-1.5 text-sm font-medium transition sm:px-3 sm:py-2 ${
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
  variant = 'ghost',
  ...rest
}: {
  children: ReactNode
  onClick: () => void
  title?: string
  variant?: 'solid' | 'accent' | 'ghost'
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls =
    variant === 'solid'
      ? 'btn-solid'
      : variant === 'accent'
        ? 'btn-accent'
        : 'btn-ghost'
  return (
    <button type="button" onClick={onClick} title={title} className={cls} {...rest}>
      {children}
    </button>
  )
}

function IconTone() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="inline">
      <path d="M4 12V5l8-2v7" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="4" cy="12" r="2" fill="currentColor" />
      <circle cx="12" cy="10" r="2" fill="currentColor" />
    </svg>
  )
}

function IconHint() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="inline">
      <path
        d="M8 2a4.5 4.5 0 0 0-2.5 8.2V12h5v-1.8A4.5 4.5 0 0 0 8 2Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M6.5 13.5h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function IconReplay() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="inline">
      <path
        d="M3 8a5 5 0 1 0 1.5-3.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path d="M3 3.5V6.5H6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function IconChoir() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="inline">
      <path d="M2 11c1.5-3 3-4.5 6-4.5S12.5 8 14 11" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4 8c1-2 2-3 4-3s3 1 4 3" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

function IconMute() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="inline">
      <path d="M3 6h3l4-3v10l-4-3H3V6Z" stroke="currentColor" strokeWidth="1.3" />
      <path d="M13 6l-3 4M10 6l3 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function IconUnmute() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="inline">
      <path d="M3 6h3l4-3v10l-4-3H3V6Z" stroke="currentColor" strokeWidth="1.3" />
      <path d="M12 6.5c.8.7.8 2.3 0 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function IconNext() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="inline">
      <path d="M3 8h8M8 4l4 4-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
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
