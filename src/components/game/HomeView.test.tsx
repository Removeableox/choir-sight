/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CAMPAIGN_LEVELS } from '../../lib/game/campaign'
import { defaultProgress } from '../../lib/game/progress'
import { HomeView } from './HomeView'

vi.mock('../../lib/share/shareApp', () => ({
  shareApp: vi.fn(async () => 'copied' as const),
}))

function renderHome(
  overrides: Partial<Parameters<typeof HomeView>[0]> = {},
) {
  const onFree = vi.fn()
  const onWeakSpots = vi.fn()
  const onStats = vi.fn()
  const onTrophies = vi.fn()
  const onShare = vi.fn()
  const onHelp = vi.fn()
  const onAbout = vi.fn()
  const onSettings = vi.fn()
  const onDaily = vi.fn()
  const onStartLevel = vi.fn()
  const onToggleUnlockAll = vi.fn()
  const onDismissGoalNotice = vi.fn()

  const props = {
    progress: defaultProgress('tenor'),
    levels: CAMPAIGN_LEVELS,
    isUnlocked: (id: number) => id === 1,
    onStartLevel,
    onDaily,
    onFree,
    onWeakSpots,
    onStats,
    onTrophies,
    onSettings,
    onHelp,
    onAbout,
    onToggleUnlockAll,
    onDismissGoalNotice,
    ...overrides,
  }

  const utils = render(<HomeView {...props} />)
  return {
    ...utils,
    onFree,
    onWeakSpots,
    onStats,
    onTrophies,
    onShare,
    onHelp,
    onAbout,
    onSettings,
    onDaily,
  }
}

describe('HomeView action gallery', () => {
  it('renders gallery cards and no stacked hub rows', () => {
    const onLines = vi.fn()
    renderHome({ onLines, onSheet: vi.fn() })
    expect(screen.getByTestId('home-gallery')).toBeTruthy()
    expect(screen.getByTestId('gallery-practice')).toBeTruthy()
    expect(screen.getByTestId('gallery-tools')).toBeTruthy()
    expect(screen.queryByTestId('hub-rows')).toBeNull()
    expect(screen.queryByTestId('daily-goal-card')).toBeNull()

    for (const id of [
      'free-practice',
      'steps-jumps',
      'sing-from-score',
      'weak-spots',
      'open-stats',
      'open-trophies',
      'share-app',
      'open-help',
      'open-about',
      'open-settings-home',
    ]) {
      expect(screen.getByTestId(id)).toBeTruthy()
    }

    expect(screen.getByTestId('free-practice').className).toMatch(/gallery-card--practice/)
    expect(screen.getByTestId('open-settings-home').className).toMatch(/gallery-card--tool/)

    expect(screen.getByRole('heading', { name: 'Hold Your Part' })).toBeTruthy()
    expect(screen.getByTestId('daily-feature')).toBeTruthy()
    expect(screen.getByTestId('level-map')).toBeTruthy()
    expect(screen.getByTestId('unlock-all').getAttribute('aria-pressed')).toBe('false')
  })

  it('navigates each gallery card to the right action', async () => {
    const user = userEvent.setup()
    const onLines = vi.fn()
    const {
      onFree,
      onWeakSpots,
      onStats,
      onTrophies,
      onHelp,
      onAbout,
      onSettings,
    } = renderHome({ onLines })

    await user.click(screen.getByTestId('free-practice'))
    expect(onFree).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('steps-jumps'))
    expect(onLines).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('weak-spots'))
    expect(onWeakSpots).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('open-stats'))
    expect(onStats).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('open-trophies'))
    expect(onTrophies).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('open-help'))
    expect(onHelp).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('open-about'))
    expect(onAbout).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('open-settings-home'))
    expect(onSettings).toHaveBeenCalledTimes(1)
  })

  it('fresh guest does not say Looking good for weak spots', () => {
    renderHome({ progress: defaultProgress('soprano') })
    expect(screen.getByTestId('weak-spots').textContent).not.toMatch(/Looking good/i)
    expect(screen.getByTestId('weak-spots').textContent).toMatch(/Need a few locks/i)
  })

  it('does not surface America/Toronto in the daily date line', () => {
    renderHome()
    expect(screen.getByTestId('daily-date').textContent).not.toMatch(/America\/Toronto/i)
  })
})
