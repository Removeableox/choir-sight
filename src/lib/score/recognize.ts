import {
  extractPrintedTitle,
  isPlausibleScoreTitle,
  normalizeScoreTitle,
} from './extractTitle'
import { parseMusicXmlSatb } from './musicxmlParts'
import { rejectCopy } from './rejectCopy'
import type { ScoreReadResult } from './types'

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

function preferBackend(): 'webgpu' | 'wasm' {
  // Playwright / webdriver often has a GPU object with no adapter; wasm is reliable.
  if (typeof navigator !== 'undefined' && (navigator as Navigator & { webdriver?: boolean }).webdriver) {
    return 'wasm'
  }
  return 'webgpu'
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

/**
 * Read a page image (PNG/JPEG blob) into a confident SATB score, or reject.
 * Never guesses: weak layouts return a plain-language reject.
 */
export async function recognizeScoreImage(
  image: Blob,
  options: {
    onProgress?: (p: RecognizeProgress) => void
    signal?: AbortSignal
  } = {},
): Promise<ScoreReadResult> {
  let result: Awaited<ReturnType<HomrRecognizer['recognizePage']>>
  try {
    options.onProgress?.({ stage: 'models', done: 0, total: 1 })
    const recognizer = await getRecognizer()
    if (options.signal?.aborted) {
      return { ok: false, reason: 'blurry', ...rejectCopy('blurry') }
    }
    result = await recognizer.recognizePage(image, {
      // ocr:true can destabilize staff reads on clean pages; titles stay optional.
      ocr: false,
      signal: options.signal,
      onProgress: options.onProgress
        ? (p) => options.onProgress?.({ stage: p.stage, done: p.done, total: p.total })
        : undefined,
    })
  } catch (err) {
    console.warn('[score] recognizer failed', err)
    const copy = rejectCopy('engine')
    return { ok: false, reason: 'engine', ...copy }
  }

  if (!result.ok) {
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
    return { ok: false, reason: 'blurry', ...rejectCopy('blurry') }
  }

  const xml = result.musicXml
  if (!xml || xml.length < 80) {
    return { ok: false, reason: 'too_sparse', ...rejectCopy('too_sparse') }
  }

  const parsed = parseMusicXmlSatb(xml)
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason, ...rejectCopy(parsed.reason) }
  }
  const score = parsed.score
  if (score.events.length < 4) {
    return { ok: false, reason: 'too_sparse', ...rejectCopy('too_sparse') }
  }

  // MusicXML work-title is often empty with ocr:false; the engine may still
  // print a found title in its log — prefer that over a blank heading.
  if (!score.title?.trim()) {
    const fromLog = /Found title:\s*(.+)/i.exec(String(result.log ?? ''))?.[1]?.trim()
    if (fromLog && fromLog.length >= 2 && fromLog.length < 80) {
      score.title = fromLog
    }
  }

  // Staff read stays ocr:false (more stable). Title is a separate top-band OCR
  // so ready / results can show the printed work name when it is on the page.
  if (!score.title?.trim()) {
    options.onProgress?.({ stage: 'title', done: 0, total: 1 })
    const printed = await extractPrintedTitle(image)
    if (printed) score.title = printed
    options.onProgress?.({ stage: 'title', done: 1, total: 1 })
  }

  // Always normalize — MusicXML / OMR logs can carry the same ©→O OCR glitch
  // as top-band Tesseract, and those paths skip extractPrintedTitle.
  if (score.title?.trim()) {
    const cleaned = normalizeScoreTitle(score.title)
    score.title = isPlausibleScoreTitle(cleaned) ? cleaned : null
  }

  return { ok: true, score }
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
}
