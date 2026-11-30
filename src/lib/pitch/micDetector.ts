import { detectPitchYin } from './yin'

export type MicPermissionState = 'idle' | 'requesting' | 'granted' | 'denied' | 'error'

export interface PitchSample {
  frequency: number | null
  midi: number | null
  probability: number
  timestamp: number
}

export interface MicDetector {
  start: () => Promise<void>
  stop: () => void
  getLatest: () => PitchSample
  getPermission: () => MicPermissionState
  getError: () => string | null
}

/**
 * Live microphone pitch detector using AnalyserNode + YIN.
 * Tuned for 65–1200 Hz (bass through soprano).
 */
export function createMicDetector(
  onSample?: (sample: PitchSample) => void,
): MicDetector {
  let audioCtx: AudioContext | null = null
  let stream: MediaStream | null = null
  let analyser: AnalyserNode | null = null
  let source: MediaStreamAudioSourceNode | null = null
  let raf = 0
  let permission: MicPermissionState = 'idle'
  let error: string | null = null
  let latest: PitchSample = {
    frequency: null,
    midi: null,
    probability: 0,
    timestamp: 0,
  }

  // Smooth midi with a light exponential average when confident
  let smoothMidi: number | null = null

  const tick = () => {
    if (!analyser || !audioCtx) return
    const buf = new Float32Array(analyser.fftSize)
    analyser.getFloatTimeDomainData(buf)

    // RMS gate — ignore silence
    let rms = 0
    for (let i = 0; i < buf.length; i++) rms += buf[i]! * buf[i]!
    rms = Math.sqrt(rms / buf.length)

    if (rms < 0.008) {
      smoothMidi = null
      latest = { frequency: null, midi: null, probability: 0, timestamp: performance.now() }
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
      smoothMidi =
        smoothMidi === null ? result.midi : smoothMidi * 0.65 + result.midi * 0.35
      latest = {
        frequency: result.frequency,
        midi: smoothMidi,
        probability: result.probability,
        timestamp: performance.now(),
      }
    } else {
      latest = {
        frequency: result.frequency,
        midi: result.midi,
        probability: result.probability,
        timestamp: performance.now(),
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
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        audioCtx = new AudioContext()
        analyser = audioCtx.createAnalyser()
        // Large buffer helps low bass periods (F2 ≈ 87 Hz → period ~500 samples @ 44.1k)
        analyser.fftSize = 4096
        analyser.smoothingTimeConstant = 0
        source = audioCtx.createMediaStreamSource(stream)
        source.connect(analyser)
        permission = 'granted'
        raf = requestAnimationFrame(tick)
      } catch (e) {
        permission = e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'error'
        error =
          permission === 'denied'
            ? 'Microphone access was denied. Enable it in your browser settings to practice with pitch detection.'
            : e instanceof Error
              ? e.message
              : 'Could not access the microphone.'
        stream = null
        throw e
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
      smoothMidi = null
    },
    getLatest: () => latest,
    getPermission: () => permission,
    getError: () => error,
  }
}
