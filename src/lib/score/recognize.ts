import {
  extractPrintedTitle,
  isPlausibleScoreTitle,
  normalizeScoreTitle,
} from './extractTitle'
import { imageLooksSharpAndClear } from './imageSharpness'
import { parseMusicXmlSatb, satbReadsAgree } from './musicxmlParts'
import { rejectCopy } from './rejectCopy'
import type { ScoreDocument, ScoreReadResult, RejectReason } from './types'

export type RecognizeProgress = {
  stage: string
  done: number
  total: number
}

type HomrRecognizer = {
  recognizePage: (
    page: Blob,
    options?: {
      ocr?: boolean
      onProgress?: (p: { stage: string; done: number; total: number }) => void
      signal?: AbortSignal
    },
  ) => Promise<{
    ok: boolean
    error?: string
    musicXml?: string
    log?: string
    staves?: readonly unknown[]
  }>
  dispose: () => Promise<void>
  backend: string
}

let recognizerPromise: Promise<HomrRecognizer> | null = null

/** Cache identical uploads in-session so a re-upload never flips the pitch line. */
const acceptCache = new Map<string, ScoreDocument>()

async function blobSha256(image: Blob): Promise<string> {
  const buf = await image.arrayBuffer()
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const dig = await crypto.subtle.digest('SHA-256', buf)
    return [...new Uint8Array(dig)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Fallback: length + simple checksum (tests / odd hosts).
  const bytes = new Uint8Array(buf)
  let sum = 0
  for (let i = 0; i < bytes.length; i += 17) sum = (sum + bytes[i]!) >>> 0
  return `fallback-${bytes.length}-${sum}`
}

function preferBackend(): 'webgpu' | 'wasm' {
  // Prefer wasm for score OMR: more deterministic across reloads than WebGPU.
  // Playwright / webdriver also has a GPU object with no adapter.
  return 'wasm'
}

async function getRecognizer(): Promise<HomrRecognizer> {
  if (!recognizerPromise) {
    recognizerPromise = (async () => {
      const { createRecognizer } = await import('homr-web')
      const baseUrl = new URL('models/', window.location.href).href
      const recognizer = await Promise.race([
        createRecognizer({
          baseUrl,
          prefer: preferBackend(),
        }),
        new Promise<never>((_, reject) => {
          window.setTimeout(
            () => reject(new Error('Score reader took too long to start')),
            90_000,
          )
        }),
      ])
      return recognizer
    })().catch((err) => {
      recognizerPromise = null
      throw err
    })
  }
  return recognizerPromise
}

async function engineReject(
  result: Awaited<ReturnType<HomrRecognizer['recognizePage']>>,
  image: Blob,
): Promise<ScoreReadResult> {
  const err = result.error ?? 'engine_failed'
  if (err === 'not_music') {
    return { ok: false, reason: 'not_music', ...rejectCopy('not_music') }
  }
  if (err === 'bad_input') {
    return { ok: false, reason: 'bad_input', ...rejectCopy('bad_input') }
  }
  if (err === 'cancelled' || err === 'timeout') {
    return { ok: false, reason: 'blurry', ...rejectCopy('blurry') }
  }
  const log = String(result.log ?? '')
  if (/no noteheads|no staff/i.test(log)) {
    return { ok: false, reason: 'not_music', ...rejectCopy('not_music') }
  }
  // Sharp scan that still failed → dense/crowded layout, not a shaky photo.
  if (await imageLooksSharpAndClear(image)) {
    return { ok: false, reason: 'too_dense', ...rejectCopy('too_dense') }
  }
  return { ok: false, reason: 'blurry', ...rejectCopy('blurry') }
}

async function recognizeOnce(
  image: Blob,
  options: {
    onProgress?: (p: RecognizeProgress) => void
    signal?: AbortSignal
    progressOffset?: number
    progressTotal?: number
  },
): Promise<
  | { ok: true; score: ScoreDocument; musicXml: string }
  | { ok: false; result: ScoreReadResult }
> {
  const offset = options.progressOffset ?? 0
  const total = options.progressTotal ?? 1
  let result: Awaited<ReturnType<HomrRecognizer['recognizePage']>>
  try {
    options.onProgress?.({ stage: 'models', done: offset, total })
    const recognizer = await getRecognizer()
    if (options.signal?.aborted) {
      return {
        ok: false,
        result: { ok: false, reason: 'blurry', ...rejectCopy('blurry') },
      }
    }
    result = await recognizer.recognizePage(image, {
      ocr: false,
      signal: options.signal,
      onProgress: options.onProgress
        ? (p) =>
            options.onProgress?.({
              stage: p.stage,
              done: offset + p.done,
              total: Math.max(total, offset + p.total),
            })
        : undefined,
    })
  } catch (err) {
    console.warn('[score] recognizer failed', err)
    return { ok: false, result: { ok: false, reason: 'engine', ...rejectCopy('engine') } }
  }

  if (!result.ok) {
    return { ok: false, result: await engineReject(result, image) }
  }

  const xml = result.musicXml
  if (!xml || xml.length < 80) {
    return {
      ok: false,
      result: { ok: false, reason: 'too_sparse', ...rejectCopy('too_sparse') },
    }
  }

  const parsed = parseMusicXmlSatb(xml)
  if (!parsed.ok) {
    return {
      ok: false,
      result: { ok: false, reason: parsed.reason, ...rejectCopy(parsed.reason) },
    }
  }
  const score = parsed.score
  if (score.events.length < 4) {
    return {
      ok: false,
      result: { ok: false, reason: 'too_sparse', ...rejectCopy('too_sparse') },
    }
  }

  if (!score.title?.trim()) {
    const fromLog = /Found title:\s*(.+)/i.exec(String(result.log ?? ''))?.[1]?.trim()
    if (fromLog && fromLog.length >= 2 && fromLog.length < 80) {
      score.title = fromLog
    }
  }

  return { ok: true, score, musicXml: xml }
}

async function attachTitle(
  score: ScoreDocument,
  image: Blob,
  options: { onProgress?: (p: RecognizeProgress) => void },
): Promise<void> {
  if (!score.title?.trim()) {
    options.onProgress?.({ stage: 'title', done: 0, total: 1 })
    const printed = await extractPrintedTitle(image)
    if (printed) score.title = printed
    options.onProgress?.({ stage: 'title', done: 1, total: 1 })
  }
  if (score.title?.trim()) {
    const cleaned = normalizeScoreTitle(score.title)
    score.title = isPlausibleScoreTitle(cleaned) ? cleaned : null
  }
}

/**
 * Read a page image (PNG/JPEG blob) into a confident SATB score, or reject.
 * Never guesses: weak layouts return a plain-language reject.
 * Accepted pages are double-read; disagreeing pitch lines are rejected.
 */
export async function recognizeScoreImage(
  image: Blob,
  options: {
    onProgress?: (p: RecognizeProgress) => void
    signal?: AbortSignal
  } = {},
): Promise<ScoreReadResult> {
  const digest = await blobSha256(image)
  const cached = acceptCache.get(digest)
  if (cached) {
    return { ok: true, score: structuredClone(cached) }
  }

  const first = await recognizeOnce(image, {
    onProgress: options.onProgress,
    signal: options.signal,
    progressOffset: 0,
    progressTotal: 2,
  })
  if (!first.ok) return first.result

  // Confirm the line is stable — a second pass must agree octave-strictly.
  options.onProgress?.({ stage: 'confirm', done: 1, total: 2 })
  const second = await recognizeOnce(image, {
    onProgress: options.onProgress,
    signal: options.signal,
    progressOffset: 1,
    progressTotal: 2,
  })
  if (!second.ok) {
    // First looked OK but a repeat failed → not confident enough to practice.
    const reason: RejectReason =
      second.result.ok === false && second.result.reason === 'too_dense'
        ? 'too_dense'
        : 'unstable'
    return { ok: false, reason, ...rejectCopy(reason) }
  }

  if (!satbReadsAgree(first.score, second.score)) {
    return { ok: false, reason: 'unstable', ...rejectCopy('unstable') }
  }

  await attachTitle(first.score, image, options)
  acceptCache.set(digest, structuredClone(first.score))
  return { ok: true, score: first.score }
}

/** Dispose the shared worker (tests / hot reload). */
export async function disposeScoreRecognizer(): Promise<void> {
  if (!recognizerPromise) return
  try {
    const r = await recognizerPromise
    await r.dispose()
  } catch {
    /* ignore */
  }
  recognizerPromise = null
  acceptCache.clear()
}
