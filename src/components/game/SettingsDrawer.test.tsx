/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsDrawer } from './SettingsDrawer'

const base = {
  distractor: false,
  setDistractor: vi.fn(),
  distractorVolume: 0.3,
  setDistractorVolume: vi.fn(),
  showChordLabel: true,
  setShowChordLabel: vi.fn(),
  autoTonic: true,
  setAutoTonic: vi.fn(),
  showNoteName: false,
  setShowNoteName: vi.fn(),
  chromatic: false,
  setChromatic: vi.fn(),
  mode: 'single' as const,
  allowChromatic: true,
  onClose: vi.fn(),
}

describe('SettingsDrawer a11y', () => {
  it('closes on Escape and focuses the close control on open', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<SettingsDrawer {...base} onClose={onClose} />)
    const close = screen.getByTestId('settings-close')
    expect(document.activeElement).toBe(close)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('closes on backdrop click', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<SettingsDrawer {...base} onClose={onClose} />)
    await user.click(screen.getByTestId('settings-drawer'))
    expect(onClose).toHaveBeenCalled()
  })
})
