import type { AttemptSample } from '../mastery/types'

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'guest' | 'error'

export interface QueuedAttempt {
  clientId: string
  sample: AttemptSample
  createdAt: number
  tries: number
  lastError?: string
}

const QUEUE_KEY = 'choir-sight-sync-queue-v1'

export function newClientId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `c-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function loadQueue(): QueuedAttempt[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as QueuedAttempt[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveQueue(queue: QueuedAttempt[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
  } catch {
    /* quota */
  }
}

/** Enqueue with client UUID dedupe. */
export function enqueueAttempt(
  queue: QueuedAttempt[],
  sample: AttemptSample,
  clientId = newClientId(),
): QueuedAttempt[] {
  if (queue.some((q) => q.clientId === clientId)) return queue
  return [
    ...queue,
    {
      clientId,
      sample,
      createdAt: Date.now(),
      tries: 0,
    },
  ]
}

export function removeAttempts(queue: QueuedAttempt[], clientIds: string[]): QueuedAttempt[] {
  const drop = new Set(clientIds)
  return queue.filter((q) => !drop.has(q.clientId))
}

export function markAttemptFailed(queue: QueuedAttempt[], clientId: string, error: string): QueuedAttempt[] {
  return queue.map((q) =>
    q.clientId === clientId ? { ...q, tries: q.tries + 1, lastError: error } : q,
  )
}

/** Exponential backoff delay in ms based on tries. */
export function backoffMs(tries: number): number {
  return Math.min(60_000, 500 * 2 ** Math.min(Math.max(0, tries), 7))
}

export function dedupeByClientId(items: QueuedAttempt[]): QueuedAttempt[] {
  const seen = new Set<string>()
  const out: QueuedAttempt[] = []
  for (const item of items) {
    if (seen.has(item.clientId)) continue
    seen.add(item.clientId)
    out.push(item)
  }
  return out
}
