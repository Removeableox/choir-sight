import { classifyMicError, isMicApiSupported, isSecureMicContext } from '../mic/context'
import { MidiMedianSmoother, RMS_NOISE_FLOOR } from './smoothing'
import { detectPitchYin } from './yin'

export type MicPermissionState =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'error'
  | 'unsupported'
  | 'insecure'
  | 'no-device'

export interface PitchSample {
  frequency: number | null
  midi: number | null
  probability: number
  timestamp: number
  rms?: number
}

export interface MicDetector {
  start: () => Promise<void>
  stop: () => void
  getLatest: () => PitchSample
  getPermission: () => MicPermissionState
  getError: () => string | null
  getRmsLevel: () => number
  resumeAudio: () => Promise<void>
}

/**
 * Live microphone pitch detector using AnalyserNode + YIN.
 * Tuned for 65–1200 Hz with RMS noise gate + median smoothing.
 */
export function createMicDetector(
  onSample?: (sample: PitchSample) => void,
  options: { rmsFloor?: number; medianWindow?: number } = {},
): MicDetector {
  const rmsFloor = options.rmsFloor ?? RMS_NOISE_FLOOR
  const smoother = new MidiMedianSmoother(options.medianWindow ?? 5)

  let audioCtx: AudioContext | null = null
  let stream: MediaStream | null = null
  let analyser: AnalyserNode | null = null
  let source: MediaStreamAudioSourceNode | null = null
  let raf = 0
  let permission: MicPermissionState = 'idle'
  let error: string | null = null
  let latestRms = 0
  let latest: PitchSample = {
    frequency: null,
    midi: null,
    probability: 0,
    timestamp: 0,
    rms: 0,
  }

  // Light EMA on top of median for needle calm
  let emaMidi: number | null = null

  const tick = () => {
    if (!analyser || !audioCtx) return
    const buf = new Float32Array(analyser.fftSize)
    analyser.getFloatTimeDomainData(buf)

    let rms = 0
    for (let i = 0; i < buf.length; i++) rms += buf[i]! * buf[i]!
    rms = Math.sqrt(rms / buf.length)
    latestRms = rms

    if (rms < rmsFloor) {
      smoother.reset()
      emaMidi = null
      latest = {
        frequency: null,
        midi: null,
        probability: 0,
        timestamp: performance.now(),
        rms,
      }
      onSample?.(latest)
      raf = requestAnimationFrame(tick)
      return
    }

    const result = detectPitchYin(buf, {
      sampleRate: audioCtx.sampleRate,
      minFreq: 65,
      maxFreq: 1200,
      threshold: 0.15,
    })

    if (result.frequency && result.probability > 0.7 && result.midi !== null) {
      const med = smoother.push(result.midi)
      if (med !== null) {
        emaMidi = emaMidi === null ? med : emaMidi * 0.55 + med * 0.45
      }
      latest = {
        frequency: result.frequency,
        midi: emaMidi,
        probability: result.probability,
        timestamp: performance.now(),
        rms,
      }
    } else {
      latest = {
        frequency: result.frequency,
        midi: emaMidi,
        probability: result.probability,
        timestamp: performance.now(),
        rms,
      }
    }

    onSample?.(latest)
    raf = requestAnimationFrame(tick)
  }

  return {
    async start() {
      if (stream) return
      permission = 'requesting'
      error = null

      if (!isSecureMicContext()) {
        permission = 'insecure'
        error = classifyMicError(new Error('insecure')).message
        throw new Error(error)
      }
      if (!isMicApiSupported()) {
        permission = 'unsupported'
        error = classifyMicError(new Error('unsupported')).message
        throw new Error(error)
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        audioCtx = new AudioContext()
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume()
        }
        analyser = audioCtx.createAnalyser()
        analyser.fftSize = 4096
        analyser.smoothingTimeConstant = 0
        source = audioCtx.createMediaStreamSource(stream)
        source.connect(analyser)
        permission = 'granted'
        raf = requestAnimationFrame(tick)
      } catch (e) {
        const classified = classifyMicError(e)
        if (classified.kind === 'denied') permission = 'denied'
        else if (classified.kind === 'no-device') permission = 'no-device'
        else if (classified.kind === 'unsupported') permission = 'unsupported'
        else if (classified.kind === 'insecure') permission = 'insecure'
        else permission = 'error'
        error = classified.message
        stream = null
        throw e
      }
    },
    async resumeAudio() {
      if (audioCtx && audioCtx.state === 'suspended') {
        await audioCtx.resume()
      }
    },
    stop() {
      cancelAnimationFrame(raf)
      raf = 0
      source?.disconnect()
      analyser?.disconnect()
      stream?.getTracks().forEach((t) => t.stop())
      void audioCtx?.close()
      source = null
      analyser = null
      stream = null
      audioCtx = null
      smoother.reset()
      emaMidi = null
      latestRms = 0
    },
    getLatest: () => latest,
    getPermission: () => permission,
    getError: () => error,
    getRmsLevel: () => latestRms,
  }
}
