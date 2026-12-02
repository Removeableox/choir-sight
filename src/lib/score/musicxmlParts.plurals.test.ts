/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest'
import { parseMusicXmlSatb } from './musicxmlParts'

const namedPlurals = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list>
    <score-part id="P1"><part-name>Sopranos</part-name></score-part>
    <score-part id="P2"><part-name>Altos</part-name></score-part>
    <score-part id="P3"><part-name>Tenors</part-name></score-part>
    <score-part id="P4"><part-name>Basses</part-name></score-part>
  </part-list>
  ${['P1', 'P2', 'P3', 'P4']
    .map(
      (id, i) => `
  <part id="${id}">
    <measure number="1">
      <attributes><divisions>1</divisions></attributes>
      <note><pitch><step>${['G', 'E', 'C', 'C'][i]}</step><octave>${[5, 4, 4, 3][i]}</octave></pitch><duration>1</duration></note>
      <note><pitch><step>${['A', 'F', 'D', 'D'][i]}</step><octave>${[5, 4, 4, 3][i]}</octave></pitch><duration>1</duration></note>
      <note><pitch><step>${['B', 'G', 'E', 'E'][i]}</step><octave>${[4, 4, 4, 3][i]}</octave></pitch><duration>1</duration></note>
      <note><pitch><step>${['C', 'A', 'F', 'F'][i]}</step><octave>${[5, 4, 3, 3][i]}</octave></pitch><duration>1</duration></note>
    </measure>
    <measure number="2">
      <note><pitch><step>${['G', 'E', 'C', 'C'][i]}</step><octave>${[5, 4, 4, 3][i]}</octave></pitch><duration>1</duration></note>
      <note><pitch><step>${['A', 'F', 'D', 'D'][i]}</step><octave>${[5, 4, 4, 3][i]}</octave></pitch><duration>1</duration></note>
      <note><pitch><step>${['B', 'G', 'E', 'E'][i]}</step><octave>${[4, 4, 4, 3][i]}</octave></pitch><duration>1</duration></note>
      <note><pitch><step>${['C', 'A', 'F', 'F'][i]}</step><octave>${[5, 4, 3, 3][i]}</octave></pitch><duration>1</duration></note>
    </measure>
  </part>`,
    )
    .join('')}
</score-partwise>`

const pianoOnly = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions><staves>2</staves></attributes>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>E</step><octave>5</octave></pitch><duration>1</duration><chord/><staff>1</staff></note>
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>1</duration><staff>2</staff></note>
      <note><pitch><step>G</step><octave>3</octave></pitch><duration>1</duration><chord/><staff>2</staff></note>
    </measure>
  </part>
</score-partwise>`

describe('plural voice names and accompaniment', () => {
  it('maps Sopranos/Altos/Tenors/Basses to SATB', () => {
    const parsed = parseMusicXmlSatb(namedPlurals)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.score.layout).toBe('named-parts')
    expect(parsed.score.byPart.bass.length).toBeGreaterThanOrEqual(4)
  })

  it('refuses sparse piano-only pages (not a choir practice line)', () => {
    const parsed = parseMusicXmlSatb(pianoOnly)
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(['no_choir', 'not_satb', 'too_sparse']).toContain(parsed.reason)
  })
})
