export function appShareUrl(): string {
  if (typeof window === 'undefined') return 'https://example.com/choir-sight'
  // Prefer the canonical page URL; strip hash/query noise for sharing.
  const url = new URL(window.location.href)
  url.hash = ''
  url.search = ''
  return url.toString()
}

export const SHARE_TITLE = 'Choir Sight — Hold Your Part'
export const SHARE_TEXT =
  'Sight-read your choir part, lock the pitch, and survive the distractor choir. On-device mic — nothing uploaded.'

export async function shareApp(): Promise<'shared' | 'copied' | 'failed'> {
  const url = appShareUrl()
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'failed'
      // fall through to clipboard
    }
  }
  try {
    await navigator.clipboard.writeText(`${SHARE_TEXT}\n${url}`)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export async function shareDailyResult(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Choir Sight Daily', text })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'failed'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
