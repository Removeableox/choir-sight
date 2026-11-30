/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AuthModal } from '../../components/game/AuthModal'

vi.mock('../../lib/auth/AuthContext', () => ({
  useAuth: () => ({
    signInWithPassword: vi.fn(),
    signUpWithPassword: vi.fn(),
    signInWithMagicLink: vi.fn(),
    signInWithGoogle: vi.fn(),
  }),
}))

vi.mock('../../config', () => ({
  isSupabaseConfigured: () => false,
  enableGoogle: false,
}))

describe('AuthModal guest fallback', () => {
  it('shows a compact centered card when Supabase is not configured', () => {
    const { container } = render(<AuthModal onClose={() => {}} onToast={() => {}} />)
    expect(screen.getByTestId('auth-guest')).toBeTruthy()
    expect(screen.getByText(/Accounts coming soon/i)).toBeTruthy()
    expect(container.querySelector('.auth-guest-card')).toBeTruthy()
    expect(container.querySelector('.modal-backdrop')).toBeTruthy()
    expect(container.querySelector('.drawer')).toBeNull()
  })
})
