import { describe, expect, it, vi } from 'vitest'
import { performFlush, SYNC_ERROR_HINT, syncErrorFromHttpStatus } from './flush'
import { enqueueAttempt, type QueuedAttempt } from './queue'
import type { AttemptSample } from '../mastery/types'

const sample: AttemptSample = {
  part: 'bass',
  clef: 'bass',
  keyId: 'C',
  midiTarget: 48,
  midiSung: 48,
  octaveError: false,
  centsError: 0,
  timeToLockMs: 700,
  result: 'locked',
  mode: 'free',
  choirOn: false,
  phrasePosition: null,
}

describe('performFlush', () => {
  it('sets error and keeps the queue when progress upsert returns 403', async () => {
    let stored: QueuedAttempt[] = enqueueAttempt([], sample, 'client-a')
    const upsertProgress = vi.fn(async () => {
      throw syncErrorFromHttpStatus(403, 'permission denied for table progress')
    })
    const upsertAttempts = vi.fn(async () => [] as string[])

    const result = await performFlush({
      online: true,
      loadQueue: () => stored,
      saveQueue: (q) => {
        stored = q
      },
      upsertProgress,
      upsertAttempts,
    })

    expect(result.status).toBe('error')
    expect(result.errorMessage).toMatch(/permission denied|Couldn't save/i)
    expect(result.queue).toHaveLength(1)
    expect(result.queue[0]?.clientId).toBe('client-a')
    expect(stored).toHaveLength(1)
    expect(upsertAttempts).not.toHaveBeenCalled()
  })

  it('keeps attempts and marks tries when attempts upsert returns 403', async () => {
    let stored: QueuedAttempt[] = enqueueAttempt([], sample, 'client-b')
    const result = await performFlush({
      online: true,
      loadQueue: () => stored,
      saveQueue: (q) => {
        stored = q
      },
      upsertProgress: async () => {},
      upsertAttempts: async () => {
        throw syncErrorFromHttpStatus(403, 'permission denied for table attempts')
      },
      now: () => Date.now() + 60_000,
    })

    expect(result.status).toBe('error')
    expect(result.queue).toHaveLength(1)
    expect(result.queue[0]?.tries).toBe(1)
    expect(result.queue[0]?.lastError).toMatch(/403|permission denied|Couldn't save/i)
    expect(stored[0]?.tries).toBe(1)
  })

  it('only reports synced after confirmed successful writes', async () => {
    let stored: QueuedAttempt[] = enqueueAttempt([], sample, 'client-c')
    const result = await performFlush({
      online: true,
      loadQueue: () => stored,
      saveQueue: (q) => {
        stored = q
      },
      upsertProgress: async () => {},
      upsertAttempts: async (ready) => ready.map((r) => r.clientId),
      now: () => Date.now() + 60_000,
    })

    expect(result.status).toBe('synced')
    expect(result.queue).toHaveLength(0)
    expect(stored).toHaveLength(0)
  })

  it('exposes a stable user-facing hint', () => {
    expect(SYNC_ERROR_HINT).toBe("Couldn't save to your account, retrying")
  })
})
