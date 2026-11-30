import { useState } from 'react'
import { KeyRound, Mail, X } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthContext'
import { enableGoogle, isSupabaseConfigured } from '../../config'

interface AuthModalProps {
  onClose: () => void
  onToast: (text: string, tone?: 'info' | 'error' | 'success') => void
}

type Tab = 'magic' | 'password' | 'signup'

export function AuthModal({ onClose, onToast }: AuthModalProps) {
  const auth = useAuth()
  const [tab, setTab] = useState<Tab>('magic')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  if (!isSupabaseConfigured()) {
    return (
      <div className="modal-backdrop" data-testid="auth-modal">
        <div className="modal-card panel-game auth-guest-card" role="dialog" aria-label="Sign in">
          <div className="modal-head">
            <h2>Accounts coming soon</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
          <p className="settings-hint">
            Supabase keys are not configured in this build. Keep practicing as a guest — progress
            stays on this device. When keys are added, you can sign in and sync across phones.
          </p>
          <button type="button" className="btn-game primary" onClick={onClose} data-testid="auth-guest">
            Continue as guest
          </button>
        </div>
      </div>
    )
  }

  const submit = async () => {
    setBusy(true)
    if (tab === 'magic') {
      const err = await auth.signInWithMagicLink(email.trim())
      setBusy(false)
      if (err) {
        onToast(err, 'error')
        return
      }
      onToast('Check your email for the magic link.', 'success')
      return
    }

    const result =
      tab === 'password'
        ? await auth.signInWithPassword(email.trim(), password)
        : await auth.signUpWithPassword(email.trim(), password, name.trim() || undefined)
    setBusy(false)
    if (result.error) {
      onToast(result.error, 'error')
      return
    }
    const merge = result.merge
    if (merge) {
      // Resolves to success or failure — never leaves a hanging "merging…" toast.
      onToast(merge.message, merge.ok ? 'success' : 'error')
    } else {
      onToast('Signed in', 'success')
    }
    onClose()
  }

  return (
    <div className="drawer-backdrop" data-testid="auth-modal">
      <aside className="drawer panel-game" role="dialog" aria-label="Sign in">
        <div className="modal-head">
          <h2>Sign in</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close sign in">
            <X size={18} />
          </button>
        </div>
        <div className="drawer-body auth-body">
          <div className="auth-tabs" role="tablist">
            <button type="button" className={tab === 'magic' ? 'on' : ''} onClick={() => setTab('magic')}>
              Magic link
            </button>
            <button
              type="button"
              className={tab === 'password' ? 'on' : ''}
              onClick={() => setTab('password')}
            >
              Password
            </button>
            <button type="button" className={tab === 'signup' ? 'on' : ''} onClick={() => setTab('signup')}>
              Sign up
            </button>
          </div>
          {tab === 'signup' && (
            <label className="auth-field">
              <span>Display name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
          )}
          <label className="auth-field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              data-testid="auth-email"
            />
          </label>
          {tab !== 'magic' && (
            <label className="auth-field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                data-testid="auth-password"
              />
            </label>
          )}
          <button
            type="button"
            className="btn-game primary"
            disabled={busy || !email}
            onClick={() => void submit()}
            data-testid="auth-submit"
          >
            {tab === 'magic' ? (
              <>
                <Mail size={16} /> Send magic link
              </>
            ) : (
              <>
                <KeyRound size={16} /> {tab === 'signup' ? 'Create account' : 'Sign in'}
              </>
            )}
          </button>
          {enableGoogle ? (
            <>
              <button
                type="button"
                className="btn-game"
                disabled={busy}
                onClick={() => void auth.signInWithGoogle().then((e) => e && onToast(e, 'error'))}
                data-testid="auth-google"
              >
                Continue with Google
              </button>
              <p className="settings-hint">
                Google sign-in uses your Pages redirect URL. Guest progress merges on first sign-in
                (max XP, best stars, longest streak).
              </p>
            </>
          ) : (
            <p className="settings-hint">
              Guest progress merges on first sign-in (max XP, best stars, longest streak).
            </p>
          )}
        </div>
      </aside>
    </div>
  )
}
