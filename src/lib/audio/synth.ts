import { midiToFrequency } from '../music/pitch'
import type { HarmonizedChord, PartId, Pitch } from '../music/types'
import { otherParts } from '../music/parts'

let sharedCtx: AudioContext | null = null

export function getAudioContext(): AudioContext {
  if (!sharedCtx) {
    sharedCtx = new AudioContext()
  }
  return sharedCtx
}

export async function ensureAudioRunning(): Promise<AudioContext> {
  const ctx = getAudioContext()
  if (ctx.state === 'suspended') {
    await ctx.resume()
  }
  return ctx
}

function softPadVoice(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  start: number,
  duration: number,
  gainLevel: number,
): void {
  const master = ctx.createGain()
  master.gain.setValueAtTime(0, start)
  master.gain.linearRampToValueAtTime(gainLevel, start + 0.06)
  master.gain.setValueAtTime(gainLevel, start + duration - 0.12)
  master.gain.linearRampToValueAtTime(0, start + duration)
  master.connect(destination)

  // Warm EP / choir-ish pad: sine + soft triangle + quiet 5th harmonic
  const partials: Array<{ type: OscillatorType; ratio: number; amp: number }> = [
    { type: 'sine', ratio: 1, amp: 0.55 },
    { type: 'triangle', ratio: 1, amp: 0.22 },
    { type: 'sine', ratio: 2, amp: 0.12 },
    { type: 'sine', ratio: 3, amp: 0.06 },
  ]

  for (const p of partials) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = p.type
    osc.frequency.setValueAtTime(frequency * p.ratio, start)
    g.gain.value = p.amp
    osc.connect(g)
    g.connect(master)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  }
}

function pianoTone(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  start: number,
  duration: number,
  gainLevel: number,
): void {
  const master = ctx.createGain()
  master.gain.setValueAtTime(0, start)
  master.gain.linearRampToValueAtTime(gainLevel, start + 0.02)
  master.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainLevel * 0.15), start + duration * 0.7)
  master.gain.linearRampToValueAtTime(0, start + duration)
  master.connect(destination)

  for (const [ratio, amp] of [
    [1, 0.7],
    [2, 0.2],
    [3, 0.08],
  ] as const) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequency * ratio
    g.gain.value = amp
    osc.connect(g)
    g.connect(master)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  }
}

/** Play tonic reference: warm I–V–I cadence in the part's octave. */
export async function playTonicCadence(tonicMidi: number, volume = 0.35): Promise<void> {
  const ctx = await ensureAudioRunning()
  const now = ctx.currentTime + 0.02
  const root = midiToFrequency(tonicMidi)
  const fifth = midiToFrequency(tonicMidi + 7)
  pianoTone(ctx, ctx.destination, root, now, 0.35, volume)
  pianoTone(ctx, ctx.destination, fifth, now + 0.38, 0.3, volume * 0.9)
  pianoTone(ctx, ctx.destination, root, now + 0.72, 0.55, volume)
}

/** Play a single pitch hint. */
export async function playPitchHint(pitch: Pitch, volume = 0.4): Promise<void> {
  const ctx = await ensureAudioRunning()
  const now = ctx.currentTime + 0.02
  pianoTone(ctx, ctx.destination, midiToFrequency(pitch.midi), now, 0.7, volume)
}

/** Play a phrase sequentially. */
export async function playPhraseHint(pitches: Pitch[], volume = 0.38): Promise<void> {
  const ctx = await ensureAudioRunning()
  let t = ctx.currentTime + 0.02
  for (const p of pitches) {
    pianoTone(ctx, ctx.destination, midiToFrequency(p.midi), t, 0.42, volume)
    t += 0.45
  }
}

/** Play the other three SATB parts as a soft choir pad chord. */
export async function playChoirChord(
  chord: HarmonizedChord,
  userPart: PartId,
  volume = 0.28,
  duration = 1.4,
): Promise<void> {
  const ctx = await ensureAudioRunning()
  const now = ctx.currentTime + 0.02
  const parts = otherParts(userPart)
  const perVoice = volume / Math.max(1, parts.length)
  for (const part of parts) {
    const pitch = chord.voices[part]
    softPadVoice(ctx, ctx.destination, midiToFrequency(pitch.midi), now, duration, perVoice)
  }
}

/** Play a full phrase of choir chords, advancing with the phrase tempo. */
export async function playChoirPhrase(
  chords: HarmonizedChord[],
  userPart: PartId,
  volume = 0.28,
  noteDuration = 0.85,
): Promise<void> {
  const ctx = await ensureAudioRunning()
  let t = ctx.currentTime + 0.02
  const parts = otherParts(userPart)
  const perVoice = volume / Math.max(1, parts.length)
  for (const chord of chords) {
    for (const part of parts) {
      softPadVoice(
        ctx,
        ctx.destination,
        midiToFrequency(chord.voices[part].midi),
        t,
        noteDuration * 0.95,
        perVoice,
      )
    }
    t += noteDuration
  }
}

/** Soft success chime. */
export async function playSuccessChime(volume = 0.25): Promise<void> {
  const ctx = await ensureAudioRunning()
  const now = ctx.currentTime + 0.01
  const freqs = [523.25, 659.25, 783.99] // C5 E5 G5
  freqs.forEach((f, i) => {
    pianoTone(ctx, ctx.destination, f, now + i * 0.06, 0.35, volume * (1 - i * 0.15))
  })
}

/** Best tonic MIDI inside a part's comfortable range for key grounding. */
export function tonicMidiForPart(
  tonicPc: number,
  minMidi: number,
  maxMidi: number,
): number {
  const mid = (minMidi + maxMidi) / 2
  let best = minMidi
  let bestDist = Infinity
  for (let m = minMidi; m <= maxMidi; m++) {
    if (((m % 12) + 12) % 12 !== tonicPc) continue
    const d = Math.abs(m - mid)
    if (d < bestDist) {
      bestDist = d
      best = m
    }
  }
  return best
}
