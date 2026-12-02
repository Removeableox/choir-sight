import { describe, expect, it } from 'vitest'
import { isPlausibleScoreTitle, normalizeScoreTitle } from './extractTitle'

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

describe('isPlausibleScoreTitle', () => {
  it('accepts hymn titles and rejects OCR shards', () => {
    expect(isPlausibleScoreTitle('O Come, All Ye Faithful')).toBe(true)
    expect(isPlausibleScoreTitle('Adeste Fideles')).toBe(true)
    expect(isPlausibleScoreTitle('Fl ed Ob')).toBe(false)
    expect(isPlausibleScoreTitle('© Come')).toBe(false)
    expect(isPlausibleScoreTitle('« 1 rr rr wn rr rr 171')).toBe(false)
  })
})
