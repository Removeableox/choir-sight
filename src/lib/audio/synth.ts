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

/** Per-part gain so soprano isn't piercing against lower voices. */
function partGainWeight(part: PartId): number {
  switch (part) {
    case 'soprano':
      return 0.72
    case 'alto':
      return 0.9
    case 'tenor':
      return 1.0
    case 'bass':
      return 1.05
  }
}

/**
 * Warm Rhodes / organ-pad voice: filtered saw + triangle blend,
 * gentle attack/release, low-pass to keep choir soft.
 */
function softPadVoice(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  start: number,
  duration: number,
  gainLevel: number,
  options: { attack?: number; release?: number } = {},
): void {
  const attack = options.attack ?? 0.08
  const release = options.release ?? 0.18
  const master = ctx.createGain()
  master.gain.setValueAtTime(0.0001, start)
  master.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainLevel), start + attack)
  const sustainEnd = Math.max(start + attack + 0.05, start + duration - release)
  master.gain.setValueAtTime(Math.max(0.0002, gainLevel), sustainEnd)
  master.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  master.connect(destination)

  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  // Soften highs especially for higher pitches
  const cutoff = Math.min(2400, Math.max(700, frequency * 4.2))
  filter.frequency.setValueAtTime(cutoff, start)
  filter.Q.value = 0.7
  filter.connect(master)

  const partials: Array<{ type: OscillatorType; ratio: number; amp: number }> = [
    { type: 'triangle', ratio: 1, amp: 0.42 },
    { type: 'sawtooth', ratio: 1, amp: 0.18 },
    { type: 'sine', ratio: 1, amp: 0.35 },
    { type: 'sine', ratio: 2, amp: 0.1 },
    { type: 'sine', ratio: 3, amp: 0.04 },
  ]

  for (const p of partials) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = p.type
    osc.frequency.setValueAtTime(frequency * p.ratio, start)
    g.gain.value = p.amp
    osc.connect(g)
    g.connect(filter)
    osc.start(start)
    osc.stop(start + duration + 0.05)
  }
}

interface SustainedVoice {
  oscs: OscillatorNode[]
  gains: GainNode[]
  filter: BiquadFilterNode
  master: GainNode
}

/**
 * Hands-free sustained choir: soft fade-in, crossfade chord changes,
 * and mute/pause without abrupt cuts.
 */
export class SustainedChoir {
  private bus: GainNode | null = null
  private voices: SustainedVoice[] = []
  private muted = false
  private volume = 0.28
  private playing = false

  async start(
    chord: HarmonizedChord,
    userPart: PartId,
    volume = 0.28,
  ): Promise<void> {
    const ctx = await ensureAudioRunning()
    this.volume = volume
    if (!this.bus) {
      this.bus = ctx.createGain()
      this.bus.gain.value = this.muted ? 0.0001 : 1
      this.bus.connect(ctx.destination)
    }
    await this.transitionTo(chord, userPart, volume, true)
    this.playing = true
  }

  async transitionTo(
    chord: HarmonizedChord,
    userPart: PartId,
    volume = this.volume,
    softAttack = false,
  ): Promise<void> {
    const ctx = await ensureAudioRunning()
    if (!this.bus) {
      this.bus = ctx.createGain()
      this.bus.gain.value = this.muted ? 0.0001 : 1
      this.bus.connect(ctx.destination)
    }
    this.volume = volume
    const now = ctx.currentTime
    const fadeOut = 0.12
    const fadeIn = softAttack ? 0.22 : 0.16

    // Fade out existing voices
    for (const v of this.voices) {
      try {
        v.master.gain.cancelScheduledValues(now)
        v.master.gain.setValueAtTime(Math.max(0.0001, v.master.gain.value), now)
        v.master.gain.exponentialRampToValueAtTime(0.0001, now + fadeOut)
        for (const osc of v.oscs) {
          osc.stop(now + fadeOut + 0.05)
        }
      } catch {
        /* already stopped */
      }
    }
    this.voices = []

    const parts = otherParts(userPart)
    const base = volume / Math.max(1, parts.length)

    for (const part of parts) {
      const freq = midiToFrequency(chord.voices[part].midi)
      const level = base * partGainWeight(part)
      const master = ctx.createGain()
      master.gain.setValueAtTime(0.0001, now)
      master.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), now + fadeIn)
      master.connect(this.bus)

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = Math.min(2200, Math.max(650, freq * 4))
      filter.Q.value = 0.65
      filter.connect(master)

      const oscs: OscillatorNode[] = []
      const gains: GainNode[] = []
      const partials: Array<{ type: OscillatorType; ratio: number; amp: number }> = [
        { type: 'triangle', ratio: 1, amp: 0.4 },
        { type: 'sawtooth', ratio: 1, amp: 0.16 },
        { type: 'sine', ratio: 1, amp: 0.38 },
        { type: 'sine', ratio: 2, amp: 0.09 },
      ]
      for (const p of partials) {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = p.type
        osc.frequency.value = freq * p.ratio
        g.gain.value = p.amp
        osc.connect(g)
        g.connect(filter)
        osc.start(now)
        oscs.push(osc)
        gains.push(g)
      }
      this.voices.push({ oscs, gains, filter, master })
    }
    this.playing = true
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    const ctx = sharedCtx
    if (!ctx || !this.bus) return
    const now = ctx.currentTime
    this.bus.gain.cancelScheduledValues(now)
    this.bus.gain.setValueAtTime(Math.max(0.0001, this.bus.gain.value), now)
    this.bus.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 1, now + 0.12)
  }

  setVolume(volume: number): void {
    this.volume = volume
  }

  isPlaying(): boolean {
    return this.playing && this.voices.length > 0
  }

  isMuted(): boolean {
    return this.muted
  }

  stop(fade = 0.15): void {
    const ctx = sharedCtx
    if (!ctx) {
      this.voices = []
      this.playing = false
      return
    }
    const now = ctx.currentTime
    for (const v of this.voices) {
      try {
        v.master.gain.cancelScheduledValues(now)
        v.master.gain.setValueAtTime(Math.max(0.0001, v.master.gain.value), now)
        v.master.gain.exponentialRampToValueAtTime(0.0001, now + fade)
        for (const osc of v.oscs) osc.stop(now + fade + 0.05)
      } catch {
        /* ignore */
      }
    }
    this.voices = []
    this.playing = false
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

/** One-shot choir chord (Replay Choir). */
export async function playChoirChord(
  chord: HarmonizedChord,
  userPart: PartId,
  volume = 0.28,
  duration = 1.6,
): Promise<void> {
  const ctx = await ensureAudioRunning()
  const now = ctx.currentTime + 0.02
  const parts = otherParts(userPart)
  const perVoice = volume / Math.max(1, parts.length)
  for (const part of parts) {
    const pitch = chord.voices[part]
    softPadVoice(
      ctx,
      ctx.destination,
      midiToFrequency(pitch.midi),
      now,
      duration,
      perVoice * partGainWeight(part),
      { attack: 0.1, release: 0.25 },
    )
  }
}

/** Play a full phrase of choir chords. */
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
        perVoice * partGainWeight(part),
        { attack: 0.08, release: 0.2 },
      )
    }
    t += noteDuration
  }
}

/** Soft success chime. */
export async function playSuccessChime(volume = 0.25): Promise<void> {
  const ctx = await ensureAudioRunning()
  const now = ctx.currentTime + 0.01
  const freqs = [523.25, 659.25, 783.99]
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

export { partGainWeight }
