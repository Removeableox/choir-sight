import { VOICE_PARTS } from '../music/parts'
import type { PartId } from '../music/types'
import type { ScoreDocument, ScoreEvent, ScoreNote } from './types'
import { suggestSections } from './sections'

const PART_IDS: PartId[] = ['soprano', 'alto', 'tenor', 'bass']

const NAME_TO_PART: Record<string, PartId> = {
  soprano: 'soprano',
  sopranos: 'soprano',
  sop: 'soprano',
  s: 'soprano',
  alto: 'alto',
  altos: 'alto',
  a: 'alto',
  tenor: 'tenor',
  tenors: 'tenor',
  t: 'tenor',
  bass: 'bass',
  basses: 'bass',
  baritone: 'bass',
  baritones: 'bass',
  bari: 'bass',
  b: 'bass',
}

function isAccompanimentName(name: string | null | undefined): boolean {
  if (!name) return false
  return /piano|organ|keyboard|harmonium|accomp|reduction|continuo/i.test(name)
}

function stripNs(tag: string): string {
  const i = tag.indexOf('}')
  return i >= 0 ? tag.slice(i + 1) : tag
}

function localName(el: Element): string {
  return stripNs(el.tagName)
}

function childrenNamed(parent: Element, name: string): Element[] {
  return [...parent.children].filter((c) => localName(c) === name)
}

function firstNamed(parent: Element, name: string): Element | null {
  return childrenNamed(parent, name)[0] ?? null
}

function textOf(parent: Element | null, name: string): string | null {
  if (!parent) return null
  const el = firstNamed(parent, name)
  return el?.textContent?.trim() || null
}

function midiFromPitch(pitchEl: Element): number | null {
  const step = textOf(pitchEl, 'step')
  const octaveRaw = textOf(pitchEl, 'octave')
  if (!step || octaveRaw == null) return null
  const octave = Number(octaveRaw)
  if (!Number.isFinite(octave)) return null
  const alterRaw = textOf(pitchEl, 'alter')
  const alter = alterRaw != null ? Number(alterRaw) : 0
  const pcMap: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
  const pc = pcMap[step.toUpperCase()]
  if (pc == null) return null
  return (octave + 1) * 12 + pc + (Number.isFinite(alter) ? alter : 0)
}

function partFromName(name: string | null | undefined): PartId | null {
  if (!name) return null
  const key = name.trim().toLowerCase().replace(/[^a-z]/g, '')
  return NAME_TO_PART[key] ?? null
}

function inPartRange(part: PartId, midi: number): boolean {
  const p = VOICE_PARTS[part]
  // Allow a little stretch beyond the practice range for hymn writing.
  return midi >= p.minMidi - 2 && midi <= p.maxMidi + 2
}

function assignStaffPair(midis: number[], upper: PartId, lower: PartId): Partial<Record<PartId, number>> {
  const sorted = [...midis].sort((a, b) => b - a)
  const out: Partial<Record<PartId, number>> = {}
  if (sorted.length === 0) return out
  if (sorted.length === 1) {
    const m = sorted[0]!
    const upperFit = inPartRange(upper, m)
    const lowerFit = inPartRange(lower, m)
    if (upperFit && !lowerFit) out[upper] = m
    else if (lowerFit && !upperFit) out[lower] = m
    else if (Math.abs(m - VOICE_PARTS[upper].minMidi) < Math.abs(m - VOICE_PARTS[lower].maxMidi))
      out[upper] = m
    else out[lower] = m
    return out
  }
  out[upper] = sorted[0]
  out[lower] = sorted[sorted.length - 1]
  return out
}

interface RawNote {
  midi: number | null
  staff: number
  isChord: boolean
  isRest: boolean
  duration: number
  measure: number
}

function collectRawNotes(xml: string): {
  title: string | null
  notesByPartId: Map<string, RawNote[]>
  partNames: Map<string, string>
  stavesDeclared: number
} {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) {
    throw new Error('Could not read the score file')
  }

  const title =
    doc.querySelector('work-title')?.textContent?.trim() ||
    doc.querySelector('movement-title')?.textContent?.trim() ||
    null

  const partNames = new Map<string, string>()
  for (const sp of doc.querySelectorAll('score-part')) {
    const id = sp.getAttribute('id') || ''
    const name = sp.querySelector('part-name')?.textContent?.trim() || ''
    if (id) partNames.set(id, name)
  }

  const notesByPartId = new Map<string, RawNote[]>()
  let stavesDeclared = 1

  for (const partEl of doc.querySelectorAll('part')) {
    const pid = partEl.getAttribute('id') || 'P1'
    const list: RawNote[] = []
    let divisions = 1
    for (const measureEl of partEl.querySelectorAll(':scope > measure')) {
      const measureNum = Number(measureEl.getAttribute('number') || list.length + 1)
      for (const child of measureEl.children) {
        const tag = localName(child)
        if (tag === 'attributes') {
          const div = textOf(child, 'divisions')
          if (div) divisions = Math.max(1, Number(div) || 1)
          const staves = textOf(child, 'staves')
          if (staves) stavesDeclared = Math.max(stavesDeclared, Number(staves) || 1)
          continue
        }
        if (tag !== 'note') continue
        const durationRaw = textOf(child, 'duration')
        const duration = durationRaw != null ? Number(durationRaw) / divisions : 1
        const staff = Number(textOf(child, 'staff') || '1')
        const isChord = !!firstNamed(child, 'chord')
        const isRest = !!firstNamed(child, 'rest')
        const pitchEl = firstNamed(child, 'pitch')
        const midi = pitchEl && !isRest ? midiFromPitch(pitchEl) : null
        list.push({
          midi,
          staff,
          isChord,
          isRest,
          duration: Number.isFinite(duration) && duration > 0 ? duration : 1,
          measure: Number.isFinite(measureNum) ? measureNum : 1,
        })
      }
    }
    notesByPartId.set(pid, list)
  }

  return { title, notesByPartId, partNames, stavesDeclared }
}

function eventsFromGrandStaff(raw: RawNote[]): ScoreEvent[] {
  const events: ScoreEvent[] = []
  let i = 0
  while (i < raw.length) {
    const start = raw[i]!
    // A new column starts on a non-chord note (usually staff 1).
    if (start.isChord) {
      i += 1
      continue
    }
    const staff1: number[] = []
    const staff2: number[] = []
    let duration = start.duration
    let measure = start.measure
    // Consume this note + following chords / other-staff notes until next non-chord on staff 1
    // or a non-chord that clearly starts a new column after we already saw staff 2.
    let sawStaff2 = false
    let j = i
    while (j < raw.length) {
      const n = raw[j]!
      if (j > i && !n.isChord && n.staff === 1 && sawStaff2) break
      if (j > i && !n.isChord && n.staff === 1 && staff1.length > 0 && !sawStaff2 && staff2.length === 0) {
        // Consecutive staff-1 non-chords without bass — treat as new columns.
        break
      }
      if (!n.isRest && n.midi != null) {
        if (n.staff <= 1) staff1.push(n.midi)
        else staff2.push(n.midi)
      }
      if (n.staff >= 2) sawStaff2 = true
      if (j === i) {
        duration = n.duration
        measure = n.measure
      }
      j += 1
      // After collecting staff1 chord tones, keep reading staff2 chord group
      if (sawStaff2 && j < raw.length) {
        const peek = raw[j]!
        if (!peek.isChord && peek.staff === 1) break
      }
    }
    const parts = {
      ...assignStaffPair(staff1, 'soprano', 'alto'),
      ...assignStaffPair(staff2, 'tenor', 'bass'),
    }
    if (Object.keys(parts).length > 0) {
      events.push({ measure, durationBeats: duration, parts })
    }
    i = Math.max(j, i + 1)
  }
  return events
}

function eventsFromNamedParts(
  notesByPartId: Map<string, RawNote[]>,
  partNames: Map<string, string>,
): ScoreEvent[] | null {
  const mapped = new Map<PartId, RawNote[]>()
  for (const [id, name] of partNames) {
    const part = partFromName(name)
    if (!part) continue
    const notes = notesByPartId.get(id)
    if (notes) mapped.set(part, notes)
  }
  if (mapped.size < 4) return null

  // Build columns by measure, walking each part’s non-chord notes in order.
  const measures = new Set<number>()
  for (const part of PART_IDS) {
    for (const n of mapped.get(part) ?? []) measures.add(n.measure)
  }
  const orderedMeasures = [...measures].sort((a, b) => a - b)
  const events: ScoreEvent[] = []

  for (const measure of orderedMeasures) {
    const queues: Record<PartId, RawNote[]> = {
      soprano: (mapped.get('soprano') ?? []).filter((n) => n.measure === measure && !n.isRest && n.midi != null),
      alto: (mapped.get('alto') ?? []).filter((n) => n.measure === measure && !n.isRest && n.midi != null),
      tenor: (mapped.get('tenor') ?? []).filter((n) => n.measure === measure && !n.isRest && n.midi != null),
      bass: (mapped.get('bass') ?? []).filter((n) => n.measure === measure && !n.isRest && n.midi != null),
    }
    for (const part of PART_IDS) {
      queues[part] = queues[part].filter((n) => !n.isChord)
    }
    const len = Math.max(...PART_IDS.map((p) => queues[p].length), 0)
    for (let i = 0; i < len; i++) {
      const parts: Partial<Record<PartId, number>> = {}
      let duration = 1
      for (const part of PART_IDS) {
        const n = queues[part][i]
        if (n?.midi != null) {
          parts[part] = n.midi
          duration = n.duration
        }
      }
      if (Object.keys(parts).length) {
        events.push({ measure, durationBeats: duration, parts })
      }
    }
  }

  return events.length ? events : null
}

function buildByPart(events: ScoreEvent[]): Record<PartId, ScoreNote[]> {
  const byPart: Record<PartId, ScoreNote[]> = {
    soprano: [],
    alto: [],
    tenor: [],
    bass: [],
  }
  events.forEach((ev, eventIndex) => {
    for (const part of PART_IDS) {
      const midi = ev.parts[part]
      if (midi == null) continue
      byPart[part].push({
        midi,
        durationBeats: ev.durationBeats,
        measure: ev.measure,
        eventIndex,
      })
    }
  })
  return byPart
}

function rangeFit(byPart: Record<PartId, ScoreNote[]>): number {
  let ok = 0
  let total = 0
  for (const part of PART_IDS) {
    for (const n of byPart[part]) {
      total += 1
      if (inPartRange(part, n.midi)) ok += 1
    }
  }
  return total === 0 ? 0 : ok / total
}

function medianMidi(notes: ScoreNote[]): number | null {
  if (!notes.length) return null
  const sorted = notes.map((n) => n.midi).sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]!
}

/**
 * Choir stacking check: bass should sit below tenor below alto below soprano
 * (medians). Catches octave-flip guesses that hand a singer the wrong line.
 */
export function voiceStackingOk(byPart: Record<PartId, ScoreNote[]>): boolean {
  const S = medianMidi(byPart.soprano)
  const A = medianMidi(byPart.alto)
  const T = medianMidi(byPart.tenor)
  const B = medianMidi(byPart.bass)
  if (S == null || A == null || T == null || B == null) return false
  // Allow a little overlap between adjacent parts, but not a flipped octave.
  if (B > T + 3) return false
  if (T > A + 3) return false
  if (A > S + 3) return false
  if (B > A) return false
  if (B > S - 5) return false
  return true
}

/** Absolute register check for hymn-style grand-staff SATB. */
export function hymnRegistersOk(byPart: Record<PartId, ScoreNote[]>): boolean {
  const S = medianMidi(byPart.soprano)
  const B = medianMidi(byPart.bass)
  if (S == null || B == null) return false
  // Bass should not sit around mid-staff treble territory.
  if (B > 55) return false // above G3
  // Soprano should clear the bass by roughly an octave-ish.
  if (S - B < 10) return false
  return true
}

/** True when two SATB reads agree closely enough to practice (octave-strict). */
export function satbReadsAgree(
  a: ScoreDocument,
  b: ScoreDocument,
): boolean {
  for (const part of PART_IDS) {
    const left = a.byPart[part].map((n) => n.midi)
    const right = b.byPart[part].map((n) => n.midi)
    if (!midiSequencesAgree(left, right)) return false
  }
  return true
}

function midiSequencesAgree(a: number[], b: number[]): boolean {
  if (!a.length || !b.length) return false
  const lenSlack = Math.max(1, Math.floor(Math.max(a.length, b.length) * 0.15))
  if (Math.abs(a.length - b.length) > lenSlack) return false
  const n = Math.min(a.length, b.length)
  let bad = 0
  for (let i = 0; i < n; i++) {
    const d = Math.abs(a[i]! - b[i]!)
    // Octave-strict: more than a semitone of drift counts as disagreement.
    if (d > 1) bad += 1
  }
  return bad / n <= 0.12
}

export type SatbParseFailure = 'not_satb' | 'no_choir' | 'unstable' | 'too_sparse'

export type SatbParseResult =
  | { ok: true; score: ScoreDocument }
  | { ok: false; reason: SatbParseFailure }

/**
 * Turn MusicXML into a confident SATB score, or a typed reject reason.
 * Piano grand-staff pages and unstable angled reads are refused — we do not guess.
 */
export function parseMusicXmlSatb(xml: string): SatbParseResult {
  const { title, notesByPartId, partNames, stavesDeclared } = collectRawNotes(xml)

  let events: ScoreEvent[] | null = null
  let layout: ScoreDocument['layout'] | null = null

  // Named SATB (incl. plurals) wins. Piano/organ part names are ignored here so
  // accompaniment never becomes a sung line when real choir parts are labeled.
  const named = eventsFromNamedParts(notesByPartId, partNames)
  if (named && named.length >= 4) {
    events = named
    layout = 'named-parts'
  } else {
    const labeled = [...partNames.values()]
    const nonAccomp = labeled.filter((n) => n.trim() && !isAccompanimentName(n))
    const choirish = nonAccomp.filter((n) =>
      /voice|soprano|alto|tenor|bass|choir|cantus|altus|bassus/i.test(n),
    )

    // Open score with several unlabeled “Voice” parts — refuse rather than invent SATB.
    if (choirish.length >= 2) {
      return { ok: false, reason: 'not_satb' }
    }

    // Hymn-style closed score: densest part is often named Piano but carries SATB
    // chords on two staves. Keep that path. True piano etudes still fail later gates.
    const primary =
      [...notesByPartId.entries()].sort((a, b) => b[1].length - a[1].length)[0]?.[1] ?? []
    const staffSet = new Set(primary.map((n) => n.staff))
    if ((stavesDeclared >= 2 || staffSet.size >= 2) && primary.length >= 8) {
      events = eventsFromGrandStaff(primary)
      layout = 'grand-staff-satb'
    } else if (
      labeled.length > 0 &&
      labeled.every((n) => isAccompanimentName(n) || !n.trim())
    ) {
      // Only accompaniment parts, and not a usable two-staff hymn reduction.
      return { ok: false, reason: 'no_choir' }
    }
  }

  if (!events || !layout || events.length < 4) {
    return { ok: false, reason: events && events.length > 0 ? 'too_sparse' : 'not_satb' }
  }

  const byPart = buildByPart(events)
  const counts = PART_IDS.map((p) => byPart[p].length)
  // Need all four parts present with a few notes each.
  if (counts.some((c) => c < 4)) return { ok: false, reason: 'too_sparse' }
  const maxC = Math.max(...counts)
  const minC = Math.min(...counts)
  // Wildly unbalanced parts usually means a bad staff split — refuse to guess.
  if (minC > 0 && maxC / minC > 2.8) return { ok: false, reason: 'unstable' }

  const fit = rangeFit(byPart)
  if (fit < 0.6) return { ok: false, reason: 'not_satb' }

  // Octave / stacking sanity: medians must stay S ≥ A ≥ T ≥ B.
  // A flipped octave on one staff often puts “bass” above tenor — refuse that guess.
  if (!voiceStackingOk(byPart)) return { ok: false, reason: 'unstable' }

  // Grand-staff hymns sit in choir registers. A “bass” median up near C4 usually
  // means the reader flipped an octave — refuse rather than hand Caleb the wrong line.
  if (layout === 'grand-staff-satb' && !hymnRegistersOk(byPart)) {
    return { ok: false, reason: 'unstable' }
  }

  const measureCount = Math.max(...events.map((e) => e.measure), 1)
  const fullFour = events.filter(
    (e) =>
      e.parts.soprano != null &&
      e.parts.alto != null &&
      e.parts.tenor != null &&
      e.parts.bass != null,
  ).length
  const fullFourRatio = fullFour / events.length
  const avgParts =
    events.reduce((n, e) => n + Object.keys(e.parts).length, 0) / events.length

  // Piano etudes and single-line + accompaniment often land as sparse columns
  // (avg ~1.8 parts). Real SATB hymns keep ~3–4 voices sounding together.
  if (layout === 'grand-staff-satb' && avgParts < 2.5) {
    return { ok: false, reason: 'not_satb' }
  }
  if (layout === 'grand-staff-satb' && fullFourRatio < 0.3 && avgParts < 3.2) {
    return { ok: false, reason: 'not_satb' }
  }

  // Short pages must be tightly balanced. Angled photos of a clean 3-measure
  // hymn often invent a 4th measure and drop a voice (e.g. 13/13/8/8) — reject
  // those rather than practice the wrong count. Do not lower the bar just to
  // accept a photo; real hymns like Adeste (~0.69 full-four) still pass.
  const shortPage = measureCount <= 6 || events.length <= 20
  if (shortPage) {
    if (minC > 0 && maxC / minC > 1.35) return { ok: false, reason: 'unstable' }
    if (fullFourRatio < 0.65) return { ok: false, reason: 'unstable' }
  }

  const sections = suggestSections(events.length, measureCount, events)

  return {
    ok: true,
    score: {
      title,
      events,
      byPart,
      sections,
      layout,
      rangeFit: fit,
      measureCount,
    },
  }
}

/** Turn MusicXML into SATB events, or null when the layout is not confident. */
export function musicXmlToSatb(xml: string): ScoreDocument | null {
  const parsed = parseMusicXmlSatb(xml)
  return parsed.ok ? parsed.score : null
}

/** Notes for one part inside an event range (for practice queues). */
export function notesForPartRange(
  score: ScoreDocument,
  partId: PartId,
  start: number,
  end: number,
): ScoreNote[] {
  return score.byPart[partId].filter((n) => n.eventIndex >= start && n.eventIndex < end)
}

/** Other-part midis at an event (for choir distractor). */
export function distractorMidisAt(
  score: ScoreDocument,
  eventIndex: number,
  userPart: PartId,
): number[] {
  const ev = score.events[eventIndex]
  if (!ev) return []
  return PART_IDS.filter((p) => p !== userPart)
    .map((p) => ev.parts[p])
    .filter((m): m is number => m != null)
}
