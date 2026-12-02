/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { musicXmlToSatb, notesForPartRange, satbReadsAgree } from './musicxmlParts'

const dir = dirname(fileURLToPath(import.meta.url))

function load(name: string): string {
  return readFileSync(join(dir, 'fixtures', name), 'utf8')
}

describe('musicXmlToSatb', () => {
  it('reads a grand-staff hymn as SATB from chorded staves', () => {
    const score = musicXmlToSatb(load('satb-clean.musicxml'))
    expect(score).not.toBeNull()
    expect(score!.layout).toBe('grand-staff-satb')
    expect(score!.byPart.soprano.length).toBeGreaterThanOrEqual(8)
    expect(score!.byPart.alto.length).toBeGreaterThanOrEqual(8)
    expect(score!.byPart.tenor.length).toBeGreaterThanOrEqual(8)
    expect(score!.byPart.bass.length).toBeGreaterThanOrEqual(8)
    // First column of the synthetic hymn: S D5, A B4, T G3, B G2
    const first = score!.events[0]!
    expect(first.parts.soprano).toBe(74) // D5
    expect(first.parts.alto).toBe(71) // B4
    expect(first.parts.tenor).toBe(55) // G3
    expect(first.parts.bass).toBe(43) // G2
    expect(score!.rangeFit).toBeGreaterThan(0.7)
    expect(score!.sections.some((s) => s.id === 'whole')).toBe(true)
  })

  it('rejects sparse / non-SATB MusicXML', () => {
    const tiny = `<?xml version="1.0"?><score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><staff>1</staff></note>
      </measure></part>
    </score-partwise>`
    expect(musicXmlToSatb(tiny)).toBeNull()
  })

  it('rejects an unbalanced angled short-page read instead of guessing counts', () => {
    // Fixture captured from satb-angled.png: 4 measures / 14 beats / 8 bass
    // vs the same piece straight-on at 3 / 12 / 12. Refuse to practice that.
    expect(musicXmlToSatb(load('satb-angled.musicxml'))).toBeNull()
  })

  it('rejects a piano grand-staff study that is not four choir parts', () => {
    expect(musicXmlToSatb(load('grand-staff.musicxml'))).toBeNull()
  })

  it('accepts a real Adeste Fideles SATB hymn read', () => {
    const score = musicXmlToSatb(load('adeste.musicxml'))
    expect(score).not.toBeNull()
    expect(score!.byPart.bass.length).toBeGreaterThanOrEqual(8)
    expect(score!.layout).toBe('grand-staff-satb')
  })

  it('accepts a real Genevan four-voice texture', () => {
    const score = musicXmlToSatb(load('genevan.musicxml'))
    expect(score).not.toBeNull()
    expect(score!.events.every((e) => Object.keys(e.parts).length === 4)).toBe(true)
  })

  it('treats identical SATB reads as agreeing', () => {
    const score = musicXmlToSatb(load('satb-clean.musicxml'))!
    expect(satbReadsAgree(score, score)).toBe(true)
    const flipped = structuredClone(score)
    flipped.byPart.bass = flipped.byPart.bass.map((n) => ({ ...n, midi: n.midi + 12 }))
    expect(satbReadsAgree(score, flipped)).toBe(false)
  })

  it('slices notes for a section range', () => {
    const score = musicXmlToSatb(load('satb-clean.musicxml'))!
    const mid = Math.floor(score.events.length / 2)
    const bass = notesForPartRange(score, 'bass', 0, mid)
    expect(bass.every((n) => n.eventIndex < mid)).toBe(true)
    expect(bass.length).toBeGreaterThan(0)
  })
})
