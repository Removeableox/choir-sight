import { LOCK_CENTS_TOLERANCE } from '../lib/music/matching'

interface PitchMeterProps {
  centsOff: number | null
  detectedName: string | null
  targetName: string
  /** When false, hide the letter name so sight-reading isn't spoiled. */
  revealTargetName: boolean
  holdProgress: number
  octaveSlip: boolean
  coaching: string | null
  locked: boolean
  micActive: boolean
}

export function PitchMeter({
  centsOff,
  detectedName,
  targetName,
  revealTargetName,
  holdProgress,
  octaveSlip,
  coaching,
  locked,
  micActive,
}: PitchMeterProps) {
  const clamped = centsOff === null ? 0 : Math.max(-50, Math.min(50, centsOff))
  const needle = ((clamped + 50) / 100) * 100
  const inTune = centsOff !== null && Math.abs(centsOff) <= LOCK_CENTS_TOLERANCE

  let statusColor = 'var(--ink-muted)'
  if (locked) statusColor = 'var(--emerald)'
  else if (octaveSlip) statusColor = 'var(--amber)'
  else if (centsOff !== null && !inTune) statusColor = 'var(--crimson)'
  else if (inTune) statusColor = 'var(--emerald)'

  const targetLabel = revealTargetName ? targetName : '•••'

  return (
    <div className="pitch-meter space-y-3" data-testid="pitch-meter">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            Detected
          </p>
          <p
            className="font-display text-2xl text-[var(--ink)] tabular-nums"
            data-testid="detected-note"
          >
            {micActive ? detectedName ?? '—' : 'Mic off'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            Target
          </p>
          <p
            className="font-display text-2xl text-[var(--ink)] tabular-nums tracking-wider"
            data-testid="target-note"
            aria-label={revealTargetName ? `Target ${targetName}` : 'Target hidden'}
          >
            {targetLabel}
          </p>
        </div>
      </div>

      <div className="relative h-3 rounded-full bg-[var(--paper-deep)] ring-1 ring-[var(--rule)]">
        <div
          className="absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 bg-[var(--ink-muted)]/40"
          aria-hidden
        />
        <div
          className="absolute top-1/2 h-4 w-4 -translate-y-1/2 -translate-x-1/2 rounded-full border-2 border-[var(--paper)] shadow-sm transition-[left,background-color] duration-75"
          style={{
            left: `${needle}%`,
            backgroundColor: statusColor,
            opacity: centsOff === null ? 0.35 : 1,
          }}
          aria-hidden
        />
      </div>
      <div className="flex justify-between text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
        <span>−50¢</span>
        <span>In tune</span>
        <span>+50¢</span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--paper-deep)]">
        <div
          className="h-full rounded-full transition-[width,background-color] duration-100"
          style={{
            width: `${Math.round(holdProgress * 100)}%`,
            backgroundColor: locked ? 'var(--emerald)' : inTune ? 'var(--emerald)' : 'var(--ink-muted)',
          }}
          role="progressbar"
          aria-valuenow={Math.round(holdProgress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Hold-to-lock progress"
        />
      </div>

      {coaching && (
        <p
          className="rounded-md bg-[var(--amber-soft)] px-3 py-2 text-sm text-[var(--amber-ink)]"
          role="status"
          data-testid="octave-coaching"
        >
          {coaching}
        </p>
      )}
      {locked && (
        <p className="text-sm font-medium text-[var(--emerald)]" role="status" data-testid="locked-in">
          Locked in · {targetName}
        </p>
      )}
    </div>
  )
}
