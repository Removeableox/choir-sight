import { afterEach, describe, expect, it, vi } from 'vitest'
import { consumeAuthRedirectError, friendlyAuthErrorMessage } from './authRedirectErrors'

describe('auth redirect errors', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maps unsupported provider to a friendly message', () => {
    expect(
      friendlyAuthErrorMessage('validation_failed — Unsupported provider: provider is not enabled'),
    ).toMatch(/Google sign-in isn’t enabled/i)
  })

  it('consumes hash error params and cleans the URL', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('history', { ...history, replaceState, state: null })
    const loc = {
      href: 'https://removeableox.github.io/choir-sight/#error=access_denied&error_code=access_denied&error_description=User+denied',
      hash: '#error=access_denied&error_code=access_denied&error_description=User+denied',
      search: '',
    }
    const result = consumeAuthRedirectError(loc)
    expect(result?.message).toMatch(/cancelled/i)
    expect(replaceState).toHaveBeenCalled()
    const cleaned = String(replaceState.mock.calls[0]?.[2] ?? '')
    expect(cleaned).not.toMatch(/error=/)
  })

  it('consumes query error params', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('history', { ...history, replaceState, state: null })
    const loc = {
      href: 'https://removeableox.github.io/choir-sight/?error=server_error&error_description=Boom',
      hash: '',
      search: '?error=server_error&error_description=Boom',
    }
    const result = consumeAuthRedirectError(loc)
    expect(result?.message).toMatch(/temporary problem/i)
    expect(replaceState).toHaveBeenCalled()
  })
})
