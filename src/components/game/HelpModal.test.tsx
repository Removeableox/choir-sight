/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HelpModal } from './HelpModal'

describe('HelpModal copy', () => {
  it('names Eastern time without America/Toronto', () => {
    render(<HelpModal onClose={vi.fn()} onReplayOnboarding={vi.fn()} />)
    const body = screen.getByTestId('help-modal').textContent ?? ''
    expect(body).not.toMatch(/America\/Toronto/)
    expect(body).toMatch(/Eastern/i)
  })
})
