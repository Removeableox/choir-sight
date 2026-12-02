/** Browser / environment checks for microphone practice. */

export type MicEnvironmentIssue =
  | 'unsupported'
  | 'insecure'
  | 'no-device'
  | 'denied'
  | 'ios-silent'
  | null

export function isSecureMicContext(): boolean {
  if (typeof window === 'undefined') return true
  if (window.isSecureContext) return true
  // localhost is usually treated as secure; keep an explicit check
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
}

export function isMicApiSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function' &&
    typeof window !== 'undefined' &&
    typeof window.AudioContext !== 'undefined'
  )
}

export function isLikelyIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const webkit = /WebKit/.test(ua)
  const chrome = /CriOS|Chrome|FxiOS/.test(ua)
  return iOS && webkit && !chrome
}

export function micDeniedHelp(): { title: string; steps: string[] } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return {
      title: 'Enable the microphone in Safari',
      steps: [
        'Open Settings → Safari → Camera & Microphone Access (or Settings → Choir Sight if installed).',
        'Allow Microphone for this site.',
        'Return here and tap Enable microphone again.',
        'If the page was opened from a file or an insecure link, open it from https:// instead.',
      ],
    }
  }
  if (/Android/i.test(ua) && /Chrome/i.test(ua)) {
    return {
      title: 'Enable the microphone in Chrome',
      steps: [
        'Tap the lock / tune icon left of the address bar.',
        'Set Microphone to Allow.',
        'Reload the page, then tap Enable microphone again.',
      ],
    }
  }
  if (/Firefox/i.test(ua)) {
    return {
      title: 'Enable the microphone in Firefox',
      steps: [
        'Click the permissions icon in the address bar.',
        'Remove the blocked microphone permission, then Allow when prompted.',
        'Reload and tap Enable microphone again.',
      ],
    }
  }
  return {
    title: 'Enable the microphone in your browser',
    steps: [
      'Click the lock / site settings icon in the address bar.',
      'Allow Microphone for this site.',
      'Reload the page and tap Enable microphone again.',
    ],
  }
}

export function classifyMicError(err: unknown): {
  kind: 'denied' | 'no-device' | 'unsupported' | 'insecure' | 'error'
  message: string
} {
  const name = err instanceof Error ? err.name : ''
  const message = err instanceof Error ? err.message : ''

  // Classify the thrown error first (getUserMedia already ran — API exists).
  // DOMException and plain Error (e.g. Playwright mocks) both carry these names.
  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    /permission\s*denied/i.test(message)
  ) {
    return {
      kind: 'denied',
      message: 'Microphone access was denied. Use the steps below to re-enable it, then try again.',
    }
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      kind: 'no-device',
      message: 'No microphone was found. Plug in a mic or check system sound settings, then try again.',
    }
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return {
      kind: 'error',
      message: 'The microphone is busy or unavailable. Close other apps using it, then try again.',
    }
  }

  if (!isSecureMicContext() || /insecure/i.test(message)) {
    return {
      kind: 'insecure',
      message:
        'Microphone needs a secure context (https:// or localhost). Open the hosted app instead of an insecure http:// link.',
    }
  }
  if (!isMicApiSupported() || /unsupported/i.test(message)) {
    return {
      kind: 'unsupported',
      message: 'This browser cannot access the microphone. Try the latest Safari, Chrome, or Firefox.',
    }
  }

  return {
    kind: 'error',
    message: message || 'Could not access the microphone.',
  }
}
