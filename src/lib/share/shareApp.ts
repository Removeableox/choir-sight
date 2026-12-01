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

/** Clipboard with execCommand fallback for desktop browsers that block navigator.clipboard. */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // fall through
    }
  }
  if (typeof document === 'undefined') return false
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.left = '0'
    ta.style.width = '1px'
    ta.style.height = '1px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export async function shareApp(): Promise<'shared' | 'copied' | 'failed'> {
  const url = appShareUrl()
  const payload = `${SHARE_TEXT}\n${url}`
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url })
      return 'shared'
    } catch (e) {
      // User canceled the sheet — don't fall through to a scary error.
      if (e instanceof DOMException && e.name === 'AbortError') return 'failed'
      // Desktop Chrome may expose share() but reject — copy instead.
    }
  }
  const copied = await copyText(payload)
  return copied ? 'copied' : 'failed'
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
  const copied = await copyText(text)
  return copied ? 'copied' : 'failed'
}
