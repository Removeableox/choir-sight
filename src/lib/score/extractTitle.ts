/**
 * Best-effort printed title from the top of a score page image.
 * Runs after a successful staff read — never used to accept/reject.
 */

const JUNK =
  /\b(soprano|alto|tenor|bass|satb|choir|sight|practice|page|system|measure|clef|key|tempo)\b/i

/**
 * Normalize a work title from MusicXML, OMR logs, or top-band OCR.
 * Serif capital O is often read as © on hymn titles ("© Come…").
 */
export function normalizeScoreTitle(raw: string): string {
  return raw
    .replace(/[|{}[\]]/g, ' ')
    // Copyright sign or similar stand-ins for a leading O.
    .replace(/^[©Ⓒⓒ]\s*/u, 'O ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Drop OCR garbage that should never appear as a piece title. */
export function isPlausibleScoreTitle(title: string): boolean {
  const t = title.trim()
  if (t.length < 4 || t.length > 72) return false
  if (/^©/.test(t)) return false
  const letters = (t.match(/[A-Za-z]/g) || []).length
  if (letters < 4) return false
  if (letters / t.length < 0.45) return false
  // Reject shattered OCR like "Fl ed Ob" or "« 1 rr rr wn".
  const words = t.split(/\s+/).filter(Boolean)
  if (words.length >= 2 && words.every((w) => w.length <= 2)) return false
  const realWords = words.filter((w) => /[A-Za-zÀ-ÖØ-öø-ÿ]{3,}/.test(w))
  if (realWords.length < 1) return false
  if (JUNK.test(t) && t.length < 18) return false
  return true
}

function cleanLine(line: string): string {
  return normalizeScoreTitle(line)
}

function looksLikeTitle(line: string): boolean {
  if (line.length < 4 || line.length > 72) return false
  if (JUNK.test(line) && line.length < 18) return false
  const letters = (line.match(/[A-Za-z]/g) || []).length
  if (letters < 4) return false
  if (letters / line.length < 0.45) return false
  return true
}

/**
 * OCR the top band of a page image for a work title.
 * Returns null when nothing confident is found.
 */
export async function extractPrintedTitle(image: Blob): Promise<string | null> {
  if (typeof document === 'undefined') return null
  try {
    const bitmap = await createImageBitmap(image)
    const bandH = Math.max(48, Math.round(bitmap.height * 0.16))
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bandH
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, bitmap.width, bandH, 0, 0, canvas.width, bandH)
    bitmap.close()

    const { createWorker, PSM } = await import('tesseract.js')
    const worker = await createWorker('eng', 1, {
      // Keep logs quiet in the practice UI.
      logger: () => {},
    })
    try {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      })
      const {
        data: { text },
      } = await worker.recognize(canvas)
      const lines = text
        .split(/\n+/)
        .map(cleanLine)
        .filter(Boolean)
      for (const line of lines) {
        if (looksLikeTitle(line)) return line
      }
      // Sometimes OCR joins title + subtitle on one line.
      const joined = cleanLine(lines.slice(0, 2).join(' '))
      if (looksLikeTitle(joined)) {
        // Prefer the first phrase before a middot / dash subtitle.
        const cut = joined.split(/\s[·•—–-]\s/)[0]!.trim()
        return looksLikeTitle(cut) ? cut : joined
      }
      return null
    } finally {
      await worker.terminate()
    }
  } catch (err) {
    console.warn('[score] title OCR skipped', err)
    return null
  }
}
