import { describe, expect, it } from 'vitest'
import { classifyMicError } from './context'

describe('classifyMicError', () => {
  it('treats NotAllowedError DOMException as denied', () => {
    const err = new DOMException('Permission denied', 'NotAllowedError')
    expect(classifyMicError(err).kind).toBe('denied')
  })

  it('treats plain Error named NotAllowedError as denied (Playwright-style)', () => {
    const err = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    expect(classifyMicError(err).kind).toBe('denied')
    expect(classifyMicError(err).message).toMatch(/steps below/i)
  })

  it('treats permission denied message as denied', () => {
    expect(classifyMicError(new Error('Permission denied')).kind).toBe('denied')
  })
})
