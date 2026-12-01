import { LogIn, LogOut, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../lib/auth/AuthContext'
import { SyncIndicator } from './SyncIndicator'

interface ProfileChipProps {
  onSignIn: () => void
  onToast: (text: string, tone?: 'info' | 'error' | 'success') => void
}

export function ProfileChip({ onSignIn, onToast }: ProfileChipProps) {
  const auth = useAuth()
  const [open, setOpen] = useState(false)
  const initial = (auth.displayName || 'G').slice(0, 1).toUpperCase()

  return (
    <div className="profile-wrap">
      {/* One account control: sync chip only when signed in (avoids Guest + Guest). */}
      {auth.user ? (
        <SyncIndicator status={auth.syncStatus} detail={auth.syncDetail} />
      ) : null}
      <button
        type="button"
        className="profile-chip"
        data-testid="profile-chip"
        aria-label={auth.user ? `Account ${auth.displayName}` : 'Sign in as guest — tap to create an account'}
        onClick={() => (auth.user ? setOpen((v) => !v) : onSignIn())}
      >
        <span className="profile-avatar" aria-hidden>
          {initial}
        </span>
        <span className="profile-name">{auth.user ? auth.displayName : 'Guest'}</span>
        {!auth.user && <LogIn size={14} aria-hidden />}
      </button>
      {open && auth.user && (
        <div className="profile-menu panel-game" role="menu" data-testid="profile-menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void auth.signOut()
              setOpen(false)
              onToast('Signed out — guest mode on this device', 'info')
            }}
          >
            <LogOut size={14} /> Sign out
          </button>
          <button
            type="button"
            role="menuitem"
            className="danger"
            data-testid="delete-account"
            onClick={() => {
              if (
                window.confirm(
                  'Delete your account data? This permanently clears progress saved to this account.',
                )
              ) {
                void auth.deleteAccount().then((err) => {
                  setOpen(false)
                  onToast(err ?? 'Account data deleted', err ? 'error' : 'success')
                })
              }
            }}
          >
            <Trash2 size={14} /> Delete account
          </button>
        </div>
      )}
    </div>
  )
}
