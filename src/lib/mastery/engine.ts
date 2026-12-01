import { formatPitchName } from '../music/pitch'
import { VOICE_PARTS } from '../music/parts'
import { describeStaffPosition, staffZoneFromPosition } from '../music/staffPosition'
import type { PartId } from '../music/types'
import type {
  AttemptSample,
  IntervalMasteryCell,
  KeyMasteryCell,
  MasteryState,
  PitchMasteryCell,
  StaffZone,
  WeakSpotItem,
  ZoneMasteryCell,
} from './types'

const MASTERY_STORAGE = 'choir-sight-mastery-v1'
const HALF_LIFE_MS = 1000 * 60 * 60 * 24 * 14 // 14 days

export function emptyMastery(): MasteryState {
  return { byPitch: {}, byKey: {}, byZone: {}, byInterval: {} }
}

/** Drop practiceSync / non-mastery keys so they never paint as heatmap cells. */
export function stripPracticeSync(state: MasteryState | null | undefined): MasteryState {
  if (!state) return emptyMastery()
  return {
    byPitch: state.byPitch ?? {},
    byKey: state.byKey ?? {},
    byZone: state.byZone ?? {},
    byInterval: state.byInterval ?? {},
  }
}

export function loadMastery(): MasteryState {
  try {
    const raw = localStorage.getItem(MASTERY_STORAGE)
    if (!raw) return emptyMastery()
    const parsed = JSON.parse(raw) as MasteryState
    return stripPracticeSync(parsed)
  } catch {
    return emptyMastery()
  }
}

export function saveMastery(state: MasteryState): void {
  try {
    localStorage.setItem(MASTERY_STORAGE, JSON.stringify(state))
  } catch {
    /* quota */
  }
}

export function pitchKey(part: PartId, midi: number): string {
  return `${part}:${midi}`
}

export function staffZoneFor(part: PartId, midi: number): StaffZone {
  const clef = VOICE_PARTS[part].clef
  return staffZoneFromPosition(describeStaffPosition(clef, midi))
}

/** Plain-language staff position for a part's sounding pitch. */
export function staffPositionLabel(part: PartId, midi: number): string {
  return describeStaffPosition(VOICE_PARTS[part].clef, midi).label
}

function recencyWeight(lastTs: number, now: number): number {
  const age = Math.max(0, now - lastTs)
  return Math.pow(0.5, age / HALF_LIFE_MS)
}

function computeMastery(opts: {
  attempts: number
  hits: number
  slips: number
  sumLockMs: number
  lastTs: number
  now: number
}): number {
  if (opts.attempts === 0) return 0.35
  const accuracy = opts.hits / opts.attempts
  const slipRate = opts.slips / opts.attempts
  const avgLock = opts.hits > 0 ? opts.sumLockMs / opts.hits : 3000
  const speed = Math.max(0, 1 - avgLock / 5000)
  const base = accuracy * 0.55 + (1 - slipRate) * 0.3 + speed * 0.15
  const rec = 0.65 + 0.35 * recencyWeight(opts.lastTs, opts.now)
  return Math.max(0, Math.min(1, base * rec))
}

function bumpPitch(
  cell: PitchMasteryCell | undefined,
  sample: AttemptSample,
  now: number,
): PitchMasteryCell {
  const hit = sample.result !== 'skipped' && !sample.octaveError && sample.timeToLockMs !== null
  const slip = sample.octaveError
  const next: PitchMasteryCell = cell ?? {
    part: sample.part,
    midi: sample.midiTarget,
    attempts: 0,
    hits: 0,
    slips: 0,
    sumLockMs: 0,
    lastTs: now,
    mastery: 0.35,
  }
  next.attempts += 1
  if (hit) {
    next.hits += 1
    next.sumLockMs += sample.timeToLockMs ?? 0
  }
  if (slip) next.slips += 1
  next.lastTs = now
  next.mastery = computeMastery({
    attempts: next.attempts,
    hits: next.hits,
    slips: next.slips,
    sumLockMs: next.sumLockMs,
    lastTs: next.lastTs,
    now,
  })
  return next
}

function bumpGeneric<T extends { attempts: number; hits: number; slips: number; lastTs: number; mastery: number }>(
  cell: T,
  sample: AttemptSample,
  now: number,
): T {
  const hit = sample.result !== 'skipped' && !sample.octaveError && sample.timeToLockMs !== null
  cell.attempts += 1
  if (hit) cell.hits += 1
  if (sample.octaveError) cell.slips += 1
  cell.lastTs = now
  cell.mastery = computeMastery({
    attempts: cell.attempts,
    hits: cell.hits,
    slips: cell.slips,
    sumLockMs: hit ? (sample.timeToLockMs ?? 2000) * cell.hits : 0,
    lastTs: cell.lastTs,
    now,
  })
  return cell
}

/** Record one attempt into mastery state (immutable). */
export function recordAttempt(state: MasteryState, sample: AttemptSample): MasteryState {
  const now = sample.ts ?? Date.now()
  const next: MasteryState = {
    byPitch: { ...state.byPitch },
    byKey: { ...state.byKey },
    byZone: { ...state.byZone },
    byInterval: { ...state.byInterval },
  }

  const pk = pitchKey(sample.part, sample.midiTarget)
  next.byPitch[pk] = bumpPitch(next.byPitch[pk], sample, now)

  const keyId = sample.keyId || 'C'
  const keyCell: KeyMasteryCell = next.byKey[keyId] ?? {
    keyId,
    attempts: 0,
    hits: 0,
    slips: 0,
    lastTs: now,
    mastery: 0.35,
  }
  next.byKey[keyId] = bumpGeneric({ ...keyCell }, sample, now)

  const zone = staffZoneFor(sample.part, sample.midiTarget)
  const zk = `${sample.part}:${zone}`
  const zoneCell: ZoneMasteryCell = next.byZone[zk] ?? {
    part: sample.part,
    zone,
    attempts: 0,
    hits: 0,
    slips: 0,
    lastTs: now,
    mastery: 0.35,
  }
  next.byZone[zk] = bumpGeneric({ ...zoneCell }, sample, now)

  if (sample.prevMidi != null) {
    const semis = Math.abs(sample.midiTarget - sample.prevMidi)
    if (semis > 0 && semis <= 12) {
      const ik = String(semis)
      const intervalCell: IntervalMasteryCell = next.byInterval[ik] ?? {
        semis,
        attempts: 0,
        hits: 0,
        slips: 0,
        lastTs: now,
        mastery: 0.35,
      }
      next.byInterval[ik] = bumpGeneric({ ...intervalCell }, sample, now)
    }
  }

  return next
}

export function mergeMastery(a: MasteryState, b: MasteryState): MasteryState {
  a = stripPracticeSync(a)
  b = stripPracticeSync(b)
  const out = emptyMastery()
  const mergePitch = (x?: PitchMasteryCell, y?: PitchMasteryCell) => {
    if (!x) return y!
    if (!y) return x
    const attempts = x.attempts + y.attempts
    const hits = x.hits + y.hits
    const slips = x.slips + y.slips
    const sumLockMs = x.sumLockMs + y.sumLockMs
    const lastTs = Math.max(x.lastTs, y.lastTs)
    const mastery = computeMastery({ attempts, hits, slips, sumLockMs, lastTs, now: Date.now() })
    return { ...x, attempts, hits, slips, sumLockMs, lastTs, mastery }
  }
  for (const k of new Set([...Object.keys(a.byPitch), ...Object.keys(b.byPitch)])) {
    out.byPitch[k] = mergePitch(a.byPitch[k], b.byPitch[k])
  }
  for (const k of new Set([...Object.keys(a.byKey), ...Object.keys(b.byKey)])) {
    const x = a.byKey[k]
    const y = b.byKey[k]
    if (!x) out.byKey[k] = y!
    else if (!y) out.byKey[k] = x
    else {
      const attempts = x.attempts + y.attempts
      const hits = x.hits + y.hits
      const slips = x.slips + y.slips
      const lastTs = Math.max(x.lastTs, y.lastTs)
      out.byKey[k] = {
        ...x,
        attempts,
        hits,
        slips,
        lastTs,
        mastery: computeMastery({ attempts, hits, slips, sumLockMs: 0, lastTs, now: Date.now() }),
      }
    }
  }
  for (const k of new Set([...Object.keys(a.byZone), ...Object.keys(b.byZone)])) {
    const x = a.byZone[k]
    const y = b.byZone[k]
    if (!x) out.byZone[k] = y!
    else if (!y) out.byZone[k] = x
    else {
      const attempts = x.attempts + y.attempts
      const hits = x.hits + y.hits
      const slips = x.slips + y.slips
      const lastTs = Math.max(x.lastTs, y.lastTs)
      out.byZone[k] = {
        ...x,
        attempts,
        hits,
        slips,
        lastTs,
        mastery: computeMastery({ attempts, hits, slips, sumLockMs: 0, lastTs, now: Date.now() }),
      }
    }
  }
  for (const k of new Set([...Object.keys(a.byInterval), ...Object.keys(b.byInterval)])) {
    const x = a.byInterval[k]
    const y = b.byInterval[k]
    if (!x) out.byInterval[k] = y!
    else if (!y) out.byInterval[k] = x
    else {
      const attempts = x.attempts + y.attempts
      const hits = x.hits + y.hits
      const slips = x.slips + y.slips
      const lastTs = Math.max(x.lastTs, y.lastTs)
      out.byInterval[k] = {
        ...x,
        attempts,
        hits,
        slips,
        lastTs,
        mastery: computeMastery({ attempts, hits, slips, sumLockMs: 0, lastTs, now: Date.now() }),
      }
    }
  }
  return out
}

export function describeWeakSpot(item: WeakSpotItem): string {
  return item.label
}

/** Build trait clauses (slip / slow / miss) that actually apply. */
export function weakSpotTraits(opts: {
  attempts: number
  hits: number
  slipRate: number
  avgLockMs: number | null
}): string[] {
  const traits: string[] = []
  if (opts.slipRate >= 0.25) {
    traits.push(`slips up an octave ${Math.round(opts.slipRate * 100)}% of the time`)
  }
  if (opts.avgLockMs !== null && opts.avgLockMs > 2200) {
    traits.push(`slow (avg ${(opts.avgLockMs / 1000).toFixed(1)}s)`)
  }
  const hitRate = opts.attempts > 0 ? opts.hits / opts.attempts : 1
  if (opts.attempts >= 2 && hitRate < 0.45 && opts.slipRate < 0.25) {
    traits.push(`misses often (${Math.round(hitRate * 100)}% clean)`)
  }
  return traits
}

export function formatWeakSpotLabel(headline: string, traits: string[]): string {
  if (traits.length === 0) return headline
  return `${headline} — ${traits.join('; ')}`
}

export function topWeakSpots(state: MasteryState, limit = 8): WeakSpotItem[] {
  state = stripPracticeSync(state)
  const items: WeakSpotItem[] = []
  for (const cell of Object.values(state.byPitch)) {
    if (cell.attempts < 2) continue
    const slipRate = cell.slips / cell.attempts
    const avgLockMs = cell.hits > 0 ? cell.sumLockMs / cell.hits : null
    const weakness = 1 - cell.mastery
    const weight = weakness * (0.6 + 0.4 * Math.min(1, cell.attempts / 8))
    const zone = staffZoneFor(cell.part, cell.midi)
    const name = formatPitchName(cell.midi)
    const position = staffPositionLabel(cell.part, cell.midi)
    const headline = `${name}, ${position}`
    const traits = weakSpotTraits({
      attempts: cell.attempts,
      hits: cell.hits,
      slipRate,
      avgLockMs,
    })
    items.push({
      id: pitchKey(cell.part, cell.midi),
      kind: 'pitch',
      part: cell.part,
      midi: cell.midi,
      zone,
      mastery: cell.mastery,
      slipRate,
      avgLockMs,
      weight,
      headline,
      traits: traits.join('; '),
      label: formatWeakSpotLabel(headline, traits),
    })
  }
  return items.sort((a, b) => b.weight - a.weight).slice(0, limit)
}

/** Adaptive pool weights: lower mastery → higher pick weight. Exploration share keeps strong notes alive. */
export function adaptiveWeights(
  midis: number[],
  part: PartId,
  state: MasteryState,
  opts: { exploration?: number } = {},
): number[] {
  const exploration = opts.exploration ?? 0.18
  if (midis.length === 0) return []
  const raw = midis.map((m) => {
    const cell = state.byPitch[pitchKey(part, m)]
    const mastery = cell?.mastery ?? 0.4
    const weakness = 1.05 - mastery
    return Math.max(0.05, weakness)
  })
  const sum = raw.reduce((a, b) => a + b, 0) || 1
  const focused = raw.map((w) => w / sum)
  const uniform = 1 / midis.length
  return focused.map((w) => w * (1 - exploration) + uniform * exploration)
}

export function pickWeighted(midis: number[], weights: number[], rng = Math.random): number {
  let r = rng()
  let acc = 0
  for (let i = 0; i < midis.length; i++) {
    acc += weights[i] ?? 0
    if (r <= acc) return midis[i]!
  }
  return midis[midis.length - 1]!
}

export function weakSpotDrillMidis(state: MasteryState, part: PartId, count = 8): number[] {
  const spots = topWeakSpots(state, 12).filter((s) => s.kind === 'pitch' && s.part === part && s.midi != null)
  const midis = spots.map((s) => s.midi!)
  if (midis.length >= count) return midis.slice(0, count)
  // Pad with mid-range part notes
  const partDef = VOICE_PARTS[part]
  for (let m = partDef.minMidi; m <= partDef.maxMidi && midis.length < count; m++) {
    if (!midis.includes(m)) midis.push(m)
  }
  return midis.slice(0, count)
}
