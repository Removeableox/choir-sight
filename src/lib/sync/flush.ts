import {
  backoffMs,
  dedupeByClientId,
  markAttemptFailed,
  removeAttempts,
  type QueuedAttempt,
  type SyncStatus,
} from './queue'

export const SYNC_ERROR_HINT = "Couldn't save to your account, retrying"

export interface FlushDeps {
  online: boolean
  loadQueue: () => QueuedAttempt[]
  saveQueue: (queue: QueuedAttempt[]) => void
  /** Persist progress/mastery. Must throw on failure (e.g. 403). */
  upsertProgress: () => Promise<void>
  /** Upsert ready attempts; return clientIds that were confirmed saved. Throws on failure. */
  upsertAttempts: (ready: QueuedAttempt[]) => Promise<string[]>
  now?: () => number
}

export interface FlushResult {
  status: Extract<SyncStatus, 'synced' | 'error' | 'offline'>
  queue: QueuedAttempt[]
  errorMessage?: string
}

/**
 * Offline-first flush: write progress, then drain the attempt queue.
 * On any write failure keep queued items, bump tries, and return status 'error'.
 * Only returns 'synced' after every attempted write succeeds.
 */
export async function performFlush(deps: FlushDeps): Promise<FlushResult> {
  if (!deps.online) {
    return { status: 'offline', queue: deps.loadQueue() }
  }

  const now = deps.now ?? Date.now
  let queue = dedupeByClientId(deps.loadQueue())

  try {
    await deps.upsertProgress()
  } catch (e) {
    const msg = e instanceof Error ? e.message : SYNC_ERROR_HINT
    deps.saveQueue(queue)
    return { status: 'error', queue, errorMessage: msg || SYNC_ERROR_HINT }
  }

  const ready = queue.filter((item) => now() >= item.createdAt + backoffMs(item.tries))
  if (ready.length === 0) {
    deps.saveQueue(queue)
    return { status: 'synced', queue }
  }

  try {
    const syncedIds = await deps.upsertAttempts(ready)
    queue = removeAttempts(queue, syncedIds)
    deps.saveQueue(queue)
    return { status: 'synced', queue }
  } catch (e) {
    const msg = e instanceof Error ? e.message : SYNC_ERROR_HINT
    for (const item of ready) {
      queue = markAttemptFailed(queue, item.clientId, msg)
    }
    deps.saveQueue(queue)
    return { status: 'error', queue, errorMessage: msg || SYNC_ERROR_HINT }
  }
}

export function syncErrorFromHttpStatus(status: number, bodyMessage?: string): Error {
  const detail = bodyMessage?.trim() || `HTTP ${status}`
  return new Error(`${SYNC_ERROR_HINT} (${detail})`)
}
