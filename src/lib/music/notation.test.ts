import { describe, expect, it } from 'vitest'
import { KEYS } from './keys'
import { pitchToVexKey, vexClef, vexKeySignature } from './notation'
import { VOICE_PARTS } from './parts'
import { pitchFromName } from './pitch'

describe('notation helpers', () => {
  it('maps clefs including tenor treble 8vb', () => {
    expect(vexClef('bass')).toEqual({ clef: 'bass', octaveShift: 0 })
    expect(vexClef('treble')).toEqual({ clef: 'treble', octaveShift: 0 })
    expect(vexClef('treble8vb')).toEqual({
      clef: 'treble',
      annotation: '8vb',
      octaveShift: -1,
    })
    expect(VOICE_PARTS.tenor.clef).toBe('treble8vb')
  })

  it('maps key signatures for major and minor keys', () => {
    expect(vexKeySignature(KEYS.C)).toBe('C')
    expect(vexKeySignature(KEYS.A)).toBe('A')
    expect(vexKeySignature(KEYS.Eb)).toBe('Eb')
    expect(vexKeySignature(KEYS.Bb)).toBe('Bb')
    expect(vexKeySignature(KEYS.Am)).toBe('Am')
    expect(vexKeySignature(KEYS.Em)).toBe('Em')
    expect(vexKeySignature(KEYS.Gm)).toBe('Gm')
  })

  it('writes tenor pitches an octave higher for 8vb clef', () => {
    const c3 = pitchFromName('C3')
    expect(pitchToVexKey(c3, 'treble8vb', KEYS.C)).toBe('c/4')
    const g3 = pitchFromName('G3')
    expect(pitchToVexKey(g3, 'treble8vb', KEYS.C)).toBe('g/4')
  })

  it('uses flat spellings in flat keys and sharp in sharp keys', () => {
    const bb3 = pitchFromName('Bb3')
    expect(pitchToVexKey(bb3, 'bass', KEYS.F)).toBe('bb/3')
    const fs4 = pitchFromName('F#4')
    expect(pitchToVexKey(fs4, 'treble', KEYS.G)).toBe('f#/4')
  })

  it('keeps sounding pitch for bass/treble without octave shift', () => {
    expect(pitchToVexKey(pitchFromName('F2'), 'bass', KEYS.C)).toBe('f/2')
    expect(pitchToVexKey(pitchFromName('G5'), 'treble', KEYS.C)).toBe('g/5')
  })

  it('places D3 on the middle line of the bass staff (G2 B2 D3 F3 A3)', () => {
    expect(pitchToVexKey(pitchFromName('D3'), 'bass', KEYS.C)).toBe('d/3')
  })
})
