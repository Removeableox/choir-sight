/** Friendly copy for auth/OAuth errors returned on the app URL (hash or query). */

const FRIENDLY: Array<{ match: RegExp; message: string }> = [
  {
    match: /provider is not enabled|unsupported provider/i,
    message:
      'Google sign-in isn’t enabled for this app yet. Use a magic link or email + password instead.',
  },
  {
    match: /access_denied/i,
    message: 'Sign-in was cancelled. You can try again or continue as a guest.',
  },
  {
    match: /otp_expired|flow_state.*expired|email link is invalid or has expired/i,
    message: 'That sign-in link expired. Request a new magic link and try again.',
  },
  {
    match: /server_error|unexpected_failure/i,
    message: 'Sign-in hit a temporary problem. Please try again in a moment.',
  },
]

export function friendlyAuthErrorMessage(raw: string, fallback?: string): string {
  const text = raw.trim()
  if (!text && !fallback) return 'Sign-in didn’t complete. Please try again.'
  for (const row of FRIENDLY) {
    if (text && row.match.test(text)) return row.message
    if (fallback && row.match.test(fallback)) return row.message
  }
  const out = (fallback || text || 'Sign-in didn’t complete. Please try again.').trim()
  return out.length > 180 ? `${out.slice(0, 177)}…` : out
}

export interface AuthRedirectError {
  error: string
  errorCode?: string
  errorDescription?: string
  message: string
}

/**
 * Read OAuth / magic-link error params from the current URL (query or hash),
 * return a friendly message, and strip those params from the address bar.
 */
export function consumeAuthRedirectError(
  loc: Pick<Location, 'href' | 'hash' | 'search'> = window.location,
): AuthRedirectError | null {
  const url = new URL(loc.href)
  const hashParams = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash)
  const fromHash = hashParams.get('error') || hashParams.get('error_code')
  const fromQuery = url.searchParams.get('error') || url.searchParams.get('error_code')
  if (!fromHash && !fromQuery) return null

  const source = fromHash ? hashParams : url.searchParams
  const error = source.get('error') || source.get('error_code') || 'auth_error'
  const errorCode = source.get('error_code') || undefined
  const errorDescription = source.get('error_description') || undefined
  const decodedDescription = errorDescription
    ? decodeURIComponent(errorDescription.replace(/\+/g, ' '))
    : ''
  const raw = [error, errorCode, decodedDescription].filter(Boolean).join(' — ')
  const message = friendlyAuthErrorMessage(raw, decodedDescription || error)

  for (const key of ['error', 'error_code', 'error_description', 'error_uri', 'state']) {
    url.searchParams.delete(key)
    hashParams.delete(key)
  }
  const nextHash = hashParams.toString()
  url.hash = nextHash ? `#${nextHash}` : ''
  if (typeof history !== 'undefined' && history.replaceState) {
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }

  return { error, errorCode, errorDescription: decodedDescription || undefined, message }
}
