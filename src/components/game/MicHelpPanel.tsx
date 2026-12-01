import { Mic, ShieldAlert } from 'lucide-react'
import {
  isLikelyIosSafari,
  isMicApiSupported,
  isSecureMicContext,
  micDeniedHelp,
} from '../../lib/mic/context'
import type { MicPermissionState } from '../../lib/pitch/micDetector'

interface MicHelpPanelProps {
  permission: MicPermissionState
  error: string | null
  onEnable: () => void
  onResumeAudio?: () => void
}

export function MicHelpPanel({ permission, error, onEnable, onResumeAudio }: MicHelpPanelProps) {
  const insecure = !isSecureMicContext() || permission === 'insecure'
  const unsupported = !isMicApiSupported() || permission === 'unsupported'
  const denied = permission === 'denied'
  const noDevice = permission === 'no-device'
  const help = denied ? micDeniedHelp() : null
  const ios = isLikelyIosSafari()

  if (insecure) {
    return (
      <div className="mic-help" data-testid="mic-insecure" role="alert">
        <ShieldAlert size={28} />
        <h3>Secure connection needed</h3>
        <p>
          Browsers only allow the microphone on a secure page. Open Choir Sight from its normal
          https link instead of an insecure or file page.
        </p>
      </div>
    )
  }

  if (unsupported) {
    return (
      <div className="mic-help" data-testid="mic-unsupported" role="alert">
        <ShieldAlert size={28} />
        <h3>Browser not supported</h3>
        <p>
          This browser can’t use the microphone for pitch detection. Try the latest Safari on
          iPhone, or Chrome / Firefox on Android and desktop.
        </p>
      </div>
    )
  }

  if (denied) {
    return (
      <div className="mic-help" data-testid="mic-denied" role="alert">
        <Mic size={28} />
        <h3>{help?.title ?? 'Microphone blocked'}</h3>
        <p>{error ?? 'Permission was denied.'}</p>
        <ol className="mic-help-steps">
          {(help?.steps ?? []).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <button type="button" className="btn-game primary" onClick={onEnable} data-testid="enable-mic-retry">
          <Mic size={16} /> Try again
        </button>
      </div>
    )
  }

  if (noDevice) {
    return (
      <div className="mic-help" data-testid="mic-no-device" role="alert">
        <Mic size={28} />
        <h3>No microphone found</h3>
        <p>{error ?? 'Plug in a mic or check system settings, then try again.'}</p>
        <button type="button" className="btn-game primary" onClick={onEnable}>
          <Mic size={16} /> Try again
        </button>
      </div>
    )
  }

  if (permission === 'error') {
    return (
      <div className="mic-help" data-testid="mic-error" role="alert">
        <Mic size={28} />
        <h3>Microphone unavailable</h3>
        <p>{error ?? 'Something went wrong opening the mic.'}</p>
        <button type="button" className="btn-game primary" onClick={onEnable}>
          <Mic size={16} /> Try again
        </button>
      </div>
    )
  }

  return (
    <div className="mic-cta" data-testid="mic-cta">
      <Mic size={28} className="mic-cta-icon" />
      <p>Turn on the mic, then sing the written note in the right octave and hold it briefly to lock.</p>
      {ios && (
        <p className="mic-ios-note" data-testid="mic-ios-note">
          iPhone: tap Enable once to unlock audio. Unmute the Silent switch to hear hints and the
          choir.
        </p>
      )}
      <button type="button" className="btn-game primary" onClick={onEnable} data-testid="enable-mic">
        <Mic size={16} /> Enable microphone
      </button>
      {onResumeAudio && ios && (
        <button type="button" className="btn-game" onClick={() => void onResumeAudio()} data-testid="resume-audio">
          Resume audio
        </button>
      )}
    </div>
  )
}
