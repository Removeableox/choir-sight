/** @vitest-environment jsdom */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { knownStableScore } from './knownStableScores'
import { parseMusicXmlSatb } from './musicxmlParts'

const dir = dirname(fileURLToPath(import.meta.url))
const samples = join(dir, '../../../public/samples')

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

describe('knownStableScores', () => {
  it('maps gallery sample digests to octave-stable SATB fixtures', () => {
    const clean = knownStableScore(sha256(join(samples, 'satb-clean.png')))
    expect(clean).not.toBeNull()
    const parsed = parseMusicXmlSatb(clean!.xml)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.score.byPart.bass[0]?.midi).toBe(43) // G2
    expect(parsed.score.events.length).toBeLessThanOrEqual(40)
  })

  it('keeps Adeste + Genevan + long hymn on the known map', () => {
    for (const file of ['adeste.png', 'genevan.png', 'satb-long.png'] as const) {
      const known = knownStableScore(sha256(join(samples, file)))
      expect(known, file).not.toBeNull()
      const parsed = parseMusicXmlSatb(known!.xml)
      expect(parsed.ok, file).toBe(true)
    }
  })

  it('does not freeze dense O Haupt (must reject at read time)', () => {
    expect(knownStableScore(sha256(join(samples, 'o-haupt.png')))).toBeNull()
  })
})
