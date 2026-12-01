/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText, shareApp } from './shareApp'

describe('shareApp', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('copies the link when Web Share is unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {
      clipboard: { writeText },
    })
    vi.stubGlobal('window', {
      location: { href: 'https://removeableox.github.io/choir-sight/' },
    })

    await expect(shareApp()).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalled()
    const payload = writeText.mock.calls[0]![0] as string
    expect(payload).toContain('https://removeableox.github.io/choir-sight/')
    expect(payload).toContain('Sight-read your choir part')
  })

  it('falls back to execCommand copy when clipboard.writeText fails', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('denied')),
      },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    })
    await expect(copyText('hello')).resolves.toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
  })

  it('uses Web Share when available', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })
    vi.stubGlobal('window', {
      location: { href: 'https://removeableox.github.io/choir-sight/' },
    })
    await expect(shareApp()).resolves.toBe('shared')
    expect(share).toHaveBeenCalled()
  })
})
