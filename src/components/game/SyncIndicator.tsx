import { useState } from 'react'
import { AlertTriangle, Cloud, CloudOff, Loader2, User } from 'lucide-react'
import { SYNC_ERROR_HINT } from '../../lib/sync/flush'
import type { SyncStatus } from '../../lib/sync/queue'

const LABELS: Record<SyncStatus, string> = {
  guest: 'Guest',
  synced: 'Synced',
  syncing: 'Syncing',
  offline: 'Offline',
  error: 'Not synced',
}

const HINTS: Record<SyncStatus, string> = {
  guest: 'Playing as guest — progress stays on this device',
  synced: 'All changes saved to your account',
  syncing: 'Saving to your account…',
  offline: 'Offline — changes will sync when you’re back online',
  error: SYNC_ERROR_HINT,
}

export function SyncIndicator({
  status,
  detail,
}: {
  status: SyncStatus
  detail?: string | null
}) {
  const [open, setOpen] = useState(false)
  const label = LABELS[status]
  const hint = detail?.trim() || HINTS[status]
  const Icon =
    status === 'synced'
      ? Cloud
      : status === 'syncing'
        ? Loader2
        : status === 'offline'
          ? CloudOff
          : status === 'error'
            ? AlertTriangle
            : User
  const testId =
    status === 'synced'
      ? 'sync-synced'
      : status === 'syncing'
        ? 'sync-syncing'
        : status === 'offline'
          ? 'sync-offline'
          : status === 'error'
            ? 'sync-error'
            : 'sync-guest'

  return (
    <button
      type="button"
      className={`sync-chip sync-${status}`}
      data-testid={testId}
      title={hint}
      aria-label={`Sync status: ${label}. ${hint}`}
      aria-expanded={open}
      onClick={() => setOpen((v) => !v)}
      onBlur={() => setOpen(false)}
    >
      <Icon size={14} className={status === 'syncing' ? 'spin' : undefined} aria-hidden />
      <span>{label}</span>
      {open ? (
        <span className="sync-tip" role="tooltip" data-testid="sync-tip">
          {hint}
        </span>
      ) : null}
    </button>
  )
}
