import { Cloud, CloudOff, Loader2, User } from 'lucide-react'
import type { SyncStatus } from '../../lib/sync/queue'

export function SyncIndicator({ status }: { status: SyncStatus }) {
  let label = 'Guest'
  let Icon = User
  let testId = 'sync-guest'
  if (status === 'synced') {
    label = 'Synced'
    Icon = Cloud
    testId = 'sync-synced'
  } else if (status === 'syncing') {
    label = 'Syncing'
    Icon = Loader2
    testId = 'sync-syncing'
  } else if (status === 'offline') {
    label = 'Offline'
    Icon = CloudOff
    testId = 'sync-offline'
  }

  return (
    <span
      className={`sync-chip sync-${status}`}
      data-testid={testId}
      title={label}
      aria-label={`Sync status: ${label}`}
    >
      <Icon size={14} className={status === 'syncing' ? 'spin' : undefined} aria-hidden />
      <span>{label}</span>
    </span>
  )
}
