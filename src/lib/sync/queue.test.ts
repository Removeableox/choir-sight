import { describe, expect, it } from 'vitest'
import {
  backoffMs,
  dedupeByClientId,
  enqueueAttempt,
  removeAttempts,
  type QueuedAttempt,
} from './queue'
import type { AttemptSample } from '../mastery/types'

const sample: AttemptSample = {
  part: 'soprano',
  clef: 'treble',
  keyId: 'C',
  midiTarget: 60,
  midiSung: 60,
  octaveError: false,
  centsError: 0,
  timeToLockMs: 800,
  result: 'locked',
  mode: 'free',
  choirOn: false,
  phrasePosition: null,
}

describe('sync queue', () => {
  it('dedupes by client UUID on enqueue', () => {
    let q: QueuedAttempt[] = []
    q = enqueueAttempt(q, sample, 'same-id')
    q = enqueueAttempt(q, sample, 'same-id')
    expect(q).toHaveLength(1)
  })

  it('dedupeByClientId keeps first occurrence', () => {
    const q = dedupeByClientId([
      { clientId: 'a', sample, createdAt: 1, tries: 0 },
      { clientId: 'a', sample, createdAt: 2, tries: 1 },
      { clientId: 'b', sample, createdAt: 3, tries: 0 },
    ])
    expect(q.map((x) => x.clientId)).toEqual(['a', 'b'])
    expect(q[0]?.tries).toBe(0)
  })

  it('removeAttempts drops synced ids', () => {
    const q = enqueueAttempt([], sample, 'x')
    expect(removeAttempts(q, ['x'])).toEqual([])
  })

  it('backoff grows with tries', () => {
    expect(backoffMs(0)).toBe(500)
    expect(backoffMs(3)).toBeGreaterThan(backoffMs(1))
    expect(backoffMs(20)).toBe(60_000)
  })
})
