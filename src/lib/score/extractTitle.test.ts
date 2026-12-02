import { describe, expect, it } from 'vitest'
import { normalizeScoreTitle } from './extractTitle'

describe('normalizeScoreTitle', () => {
  it('rewrites a leading © (serif O OCR glitch) to O', () => {
    expect(normalizeScoreTitle('© Come, All Ye Faithful')).toBe('O Come, All Ye Faithful')
    expect(normalizeScoreTitle('©Come, All Ye Faithful')).toBe('O Come, All Ye Faithful')
    expect(normalizeScoreTitle('Ⓒ Come, All Ye Faithful')).toBe('O Come, All Ye Faithful')
  })

  it('leaves a correct title alone', () => {
    expect(normalizeScoreTitle('O Come, All Ye Faithful')).toBe('O Come, All Ye Faithful')
  })
})
