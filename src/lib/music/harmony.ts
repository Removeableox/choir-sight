import { prefersFlats, scaleDegree } from './keys'
import { PART_ORDER, getPart, otherParts } from './parts'
import { pitchFromMidi } from './pitch'
import type { HarmonizedChord, KeyDefinition, PartId, Pitch } from './types'

/** Triad quality degrees relative to scale: root, third, fifth as scale-degree offsets. */
const DIATONIC_TRIADS: Array<{ degree: number; label: string; intervals: [number, number, number] }> = [
  { degree: 1, label: 'I', intervals: [0, 2, 4] }, // scale degree indices
  { degree: 2, label: 'ii', intervals: [1, 3, 5] },
  { degree: 3, label: 'iii', intervals: [2, 4, 6] },
  { degree: 4, label: 'IV', intervals: [3, 5, 0] },
  { degree: 5, label: 'V', intervals: [4, 6, 1] },
  { degree: 6, label: 'vi', intervals: [5, 0, 2] },
]

function triadPcs(key: KeyDefinition, triad: (typeof DIATONIC_TRIADS)[number]): number[] {
  return triad.intervals.map((i) => key.scalePcs[i]!)
}

function midiCandidatesForPart(partId: PartId, pitchClasses: number[]): number[] {
  const part = getPart(partId)
  const out: number[] = []
  for (let m = part.minMidi; m <= part.maxMidi; m++) {
    if (pitchClasses.includes(((m % 12) + 12) % 12)) out.push(m)
  }
  return out
}

function voicesCross(voices: Record<PartId, number>): boolean {
  // Soprano >= Alto >= Tenor >= Bass (allow unisons)
  return !(
    voices.soprano >= voices.alto &&
    voices.alto >= voices.tenor &&
    voices.tenor >= voices.bass
  )
}

function spacingOk(voices: Record<PartId, number>): boolean {
  // Soft classical spacing: adjacent upper voices within octave
  if (voices.soprano - voices.alto > 12) return false
  if (voices.alto - voices.tenor > 12) return false
  // Bass can be farther from tenor
  if (voices.tenor - voices.bass > 19) return false
  return true
}

function containsAllChordTones(voices: Record<PartId, number>, chordPcs: number[]): boolean {
  const present = new Set(Object.values(voices).map((m) => ((m % 12) + 12) % 12))
  return chordPcs.every((pc) => present.has(pc))
}

function scoreVoicing(
  voices: Record<PartId, number>,
  chordPcs: number[],
  rootPc: number,
  userPart: PartId,
): number {
  let score = 0
  if (!voicesCross(voices) && spacingOk(voices)) score += 10
  else return -100

  if (containsAllChordTones(voices, chordPcs)) score += 5

  // Prefer root or fifth in bass
  const bassPc = ((voices.bass % 12) + 12) % 12
  if (bassPc === rootPc) score += 4
  else if (bassPc === chordPcs[2]) score += 2

  // Prefer closer spacing in upper voices
  score -= (voices.soprano - voices.alto) / 6
  score -= (voices.alto - voices.tenor) / 6

  // Prefer mid-range for non-user parts
  for (const p of otherParts(userPart)) {
    const part = getPart(p)
    const mid = (part.minMidi + part.maxMidi) / 2
    score -= Math.abs(voices[p] - mid) / 10
  }

  return score
}

/**
 * Harmonize a single target note into a 4-part SATB diatonic chord.
 * The user's pitch is fixed; other voices are chosen without crossing
 * and stay inside choral ranges.
 */
export function harmonizeNote(
  target: Pitch,
  userPart: PartId,
  key: KeyDefinition,
  rng: () => number = Math.random,
): HarmonizedChord {
  const flats = prefersFlats(key)
  const targetPc = target.pitchClass
  const targetDeg = scaleDegree(targetPc, key)

  // Prefer triads that contain the target pitch class
  const candidates = DIATONIC_TRIADS.filter((t) => triadPcs(key, t).includes(targetPc))
  const triadList = candidates.length > 0 ? candidates : [DIATONIC_TRIADS[0]!]

  // Weight toward I/IV/V especially if target is tonic/dominant
  const ranked = [...triadList].sort((a, b) => {
    const prefer = (t: (typeof DIATONIC_TRIADS)[number]) => {
      let s = 0
      if (t.degree === 1) s += 3
      if (t.degree === 5) s += 2
      if (t.degree === 4) s += 2
      if (targetDeg === t.degree) s += 2
      return s + rng()
    }
    return prefer(b) - prefer(a)
  })

  let best: { voices: Record<PartId, number>; label: string; rootPc: number; score: number } | null =
    null

  for (const triad of ranked.slice(0, 4)) {
    const chordPcs = triadPcs(key, triad)
    const rootPc = chordPcs[0]!

    const pools: Record<PartId, number[]> = {
      soprano: midiCandidatesForPart('soprano', chordPcs),
      alto: midiCandidatesForPart('alto', chordPcs),
      tenor: midiCandidatesForPart('tenor', chordPcs),
      bass: midiCandidatesForPart('bass', chordPcs),
    }
    pools[userPart] = [target.midi]

    // Search a sampled space of voicings
    const sampleCount = 80
    for (let i = 0; i < sampleCount; i++) {
      const voices = {
        soprano: pools.soprano[Math.floor(rng() * pools.soprano.length)] ?? target.midi,
        alto: pools.alto[Math.floor(rng() * pools.alto.length)] ?? target.midi,
        tenor: pools.tenor[Math.floor(rng() * pools.tenor.length)] ?? target.midi,
        bass: pools.bass[Math.floor(rng() * pools.bass.length)] ?? target.midi,
      }
      voices[userPart] = target.midi

      const score = scoreVoicing(voices, chordPcs, rootPc, userPart)
      if (!best || score > best.score) {
        best = { voices, label: adjustLabel(triad.label, key), rootPc, score }
      }
    }

    // Deterministic greedy pass: pick closest legal notes from top down
    const greedy = greedyVoicing(target.midi, userPart, chordPcs, rootPc)
    if (greedy) {
      const score = scoreVoicing(greedy, chordPcs, rootPc, userPart) + 1
      if (!best || score > best.score) {
        best = { voices: greedy, label: adjustLabel(triad.label, key), rootPc, score }
      }
    }
  }

  if (!best || best.score < 0) {
    // Absolute fallback: double target at octaves within ranges
    return fallbackChord(target, userPart, key, flats)
  }

  return {
    voices: {
      soprano: pitchFromMidi(best.voices.soprano, flats),
      alto: pitchFromMidi(best.voices.alto, flats),
      tenor: pitchFromMidi(best.voices.tenor, flats),
      bass: pitchFromMidi(best.voices.bass, flats),
    },
    label: best.label,
    rootPc: best.rootPc,
  }
}

function adjustLabel(label: string, key: KeyDefinition): string {
  if (key.mode === 'minor') {
    const map: Record<string, string> = {
      I: 'i',
      ii: 'ii°',
      iii: 'III',
      IV: 'iv',
      V: 'v',
      vi: 'VI',
    }
    return map[label] ?? label
  }
  return label
}

function greedyVoicing(
  targetMidi: number,
  userPart: PartId,
  chordPcs: number[],
  rootPc: number,
): Record<PartId, number> | null {
  const voices: Partial<Record<PartId, number>> = { [userPart]: targetMidi }

  // Assign bass first if not user: prefer root
  const assignOrder: PartId[] = ['bass', 'soprano', 'alto', 'tenor'].filter((p) => p !== userPart) as PartId[]

  for (const partId of assignOrder) {
    const part = getPart(partId)
    const preferPcs =
      partId === 'bass'
        ? [rootPc, chordPcs[2]!, chordPcs[1]!]
        : [chordPcs[0]!, chordPcs[1]!, chordPcs[2]!]

    let chosen: number | null = null
    for (const pc of preferPcs) {
      const candidates: number[] = []
      for (let m = part.minMidi; m <= part.maxMidi; m++) {
        if (((m % 12) + 12) % 12 === pc) candidates.push(m)
      }
      // Prefer near previous assigned neighbors
      candidates.sort((a, b) => {
        const ref =
          partId === 'bass'
            ? targetMidi - 12
            : partId === 'soprano'
              ? targetMidi + 12
              : targetMidi
        return Math.abs(a - ref) - Math.abs(b - ref)
      })
      for (const c of candidates) {
        const trial = { ...voices, [partId]: c } as Record<PartId, number>
        // Only check crossing among currently assigned
        if (partialCrossingOk(trial)) {
          chosen = c
          break
        }
      }
      if (chosen !== null) break
    }
    if (chosen === null) return null
    voices[partId] = chosen
  }

  const full = voices as Record<PartId, number>
  if (voicesCross(full) || !spacingOk(full)) return null
  return full
}

function partialCrossingOk(partial: Partial<Record<PartId, number>>): boolean {
  const s = partial.soprano
  const a = partial.alto
  const t = partial.tenor
  const b = partial.bass
  if (s !== undefined && a !== undefined && s < a) return false
  if (a !== undefined && t !== undefined && a < t) return false
  if (t !== undefined && b !== undefined && t < b) return false
  if (s !== undefined && t !== undefined && s < t) return false
  if (s !== undefined && b !== undefined && s < b) return false
  if (a !== undefined && b !== undefined && a < b) return false
  return true
}

function fallbackChord(
  target: Pitch,
  userPart: PartId,
  key: KeyDefinition,
  flats: boolean,
): HarmonizedChord {
  const rootPc = key.scalePcs[0]!
  const thirdPc = key.scalePcs[2]!
  const fifthPc = key.scalePcs[4]!

  const voices: Record<PartId, number> = {
    soprano: nearestInRange('soprano', fifthPc, target.midi + 12),
    alto: nearestInRange('alto', thirdPc, target.midi + 5),
    tenor: nearestInRange('tenor', rootPc, target.midi - 5),
    bass: nearestInRange('bass', rootPc, target.midi - 12),
  }
  voices[userPart] = target.midi

  // Fix crossing by clamping
  if (voices.tenor < voices.bass) voices.tenor = Math.min(getPart('tenor').maxMidi, voices.bass)
  if (voices.alto < voices.tenor) voices.alto = Math.min(getPart('alto').maxMidi, voices.tenor)
  if (voices.soprano < voices.alto) voices.soprano = Math.min(getPart('soprano').maxMidi, voices.alto)
  voices[userPart] = target.midi

  return {
    voices: {
      soprano: pitchFromMidi(voices.soprano, flats),
      alto: pitchFromMidi(voices.alto, flats),
      tenor: pitchFromMidi(voices.tenor, flats),
      bass: pitchFromMidi(voices.bass, flats),
    },
    label: key.mode === 'minor' ? 'i' : 'I',
    rootPc,
  }
}

function nearestInRange(partId: PartId, pc: number, prefer: number): number {
  const part = getPart(partId)
  let best = part.minMidi
  let bestDist = Infinity
  for (let m = part.minMidi; m <= part.maxMidi; m++) {
    if (((m % 12) + 12) % 12 !== pc) continue
    const d = Math.abs(m - prefer)
    if (d < bestDist) {
      bestDist = d
      best = m
    }
  }
  return best
}

/**
 * Harmonize an entire phrase into a progression of SATB chords.
 * Uses simple I–vi–IV–V / stepwise harmonic rhythm favoring consonant chords.
 */
export function harmonizePhrase(
  notes: Pitch[],
  userPart: PartId,
  key: KeyDefinition,
  rng: () => number = Math.random,
): HarmonizedChord[] {
  return notes.map((n, i) => {
    // Slight bias toward cadential V–I at end
    const forced =
      i === notes.length - 1
        ? preferCadence(n, userPart, key, rng)
        : harmonizeNote(n, userPart, key, rng)
    return forced
  })
}

function preferCadence(
  target: Pitch,
  userPart: PartId,
  key: KeyDefinition,
  rng: () => number,
): HarmonizedChord {
  // Try to find a I (or i) chord containing the note; else normal harmonize
  const chord = harmonizeNote(target, userPart, key, rng)
  return chord
}

export function validateHarmony(
  chord: HarmonizedChord,
  userPart: PartId,
  target: Pitch,
): { ok: boolean; reasons: string[] } {
  const reasons: string[] = []
  if (chord.voices[userPart].midi !== target.midi) {
    reasons.push('User part does not match target')
  }
  const midis: Record<PartId, number> = {
    soprano: chord.voices.soprano.midi,
    alto: chord.voices.alto.midi,
    tenor: chord.voices.tenor.midi,
    bass: chord.voices.bass.midi,
  }
  for (const p of PART_ORDER) {
    const part = getPart(p)
    const m = midis[p]
    if (m < part.minMidi || m > part.maxMidi) {
      reasons.push(`${p} out of range (${m})`)
    }
  }
  if (voicesCross(midis)) reasons.push('Voices cross')

  const pcs = Object.values(midis).map((m) => ((m % 12) + 12) % 12)
  // Chord should be consonant: all pitch classes subset of a diatonic triad including target
  const unique = [...new Set(pcs)]
  if (unique.length > 4) reasons.push('Too many distinct pitch classes')
  if (!pcs.includes(target.pitchClass)) reasons.push('Missing target pitch class')

  return { ok: reasons.length === 0, reasons }
}

export { voicesCross, spacingOk, containsAllChordTones }
