import { describe, expect, it } from 'vitest'
import { randomSeeded } from './generator'
import { KEYS } from './keys'
import { getPart } from './parts'
import {
  describeLineMotions,
  generateSingableLine,
  leanLabel,
  motionLabel,
} from './singableLine'
import type { PartId } from './types'

describe('generateSingableLine', () => {
  it('stays in range, diatonic, no unisons, stable start/end', () => {
    const rng = randomSeeded(42)
    for (const partId of ['bass', 'soprano'] as PartId[]) {
      const part = getPart(partId)
      for (const lean of ['steps', 'mixed', 'jumps'] as const) {
        for (const length of [3, 4, 5] as const) {
          const line = generateSingableLine(partId, KEYS.C, { length, lean, rng })
          expect(line.length).toBe(length)
          for (let i = 0; i < line.length; i++) {
            const n = line[i]!
            expect(n.pitch.midi).toBeGreaterThanOrEqual(part.minMidi)
            expect(n.pitch.midi).toBeLessThanOrEqual(part.maxMidi)
            expect(KEYS.C.scalePcs).toContain(n.pitch.pitchClass)
            if (i > 0) {
              expect(n.pitch.midi).not.toBe(line[i - 1]!.pitch.midi)
            }
          }
          expect([1, 3, 5]).toContain(line[0]!.degree)
          expect([1, 3, 5]).toContain(line[line.length - 1]!.degree)
        }
      }
    }
  })

  it('steps lean keeps most motions as steps', () => {
    const rng = randomSeeded(99)
    let steps = 0
    let total = 0
    for (let i = 0; i < 40; i++) {
      const line = generateSingableLine('bass', KEYS.G, { length: 4, lean: 'steps', rng })
      const motions = describeLineMotions(line).filter((m) => m.kind)
      for (const m of motions) {
        total += 1
        if (m.kind === 'step') steps += 1
      }
    }
    expect(steps / total).toBeGreaterThan(0.75)
  })

  it('jumps lean places at least one jump most of the time', () => {
    const rng = randomSeeded(7)
    let withJump = 0
    for (let i = 0; i < 30; i++) {
      const line = generateSingableLine('soprano', KEYS.C, { length: 4, lean: 'jumps', rng })
      if (describeLineMotions(line).some((m) => m.kind === 'jump')) withJump += 1
    }
    expect(withJump).toBeGreaterThanOrEqual(24)
  })

  it('mixed lean is mostly stepwise and never opens as jump-only', () => {
    const rng = randomSeeded(21)
    let steps = 0
    let total = 0
    let allJumpLines = 0
    for (let i = 0; i < 50; i++) {
      const line = generateSingableLine('bass', KEYS.C, { length: 3, lean: 'mixed', rng })
      const motions = describeLineMotions(line).filter((m) => m.kind)
      const jumpCount = motions.filter((m) => m.kind === 'jump').length
      if (jumpCount === motions.length) allJumpLines += 1
      for (const m of motions) {
        total += 1
        if (m.kind === 'step') steps += 1
      }
    }
    expect(steps / total).toBeGreaterThan(0.55)
    expect(allJumpLines).toBe(0)
  })

  it('builds a plain-language motion label', () => {
    const line = generateSingableLine('bass', KEYS.C, {
      length: 3,
      lean: 'mixed',
      rng: randomSeeded(1),
    })
    const label = motionLabel(line)
    expect(label.length).toBeGreaterThan(3)
    expect(label).toMatch(/Step|Jump/)
    expect(leanLabel('mixed')).toBe('Mixed')
  })
})
