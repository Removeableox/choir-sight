/**
 * Render one PDF page (1-based) to a PNG blob for OMR.
 * Uses pdf.js from the same origin (no network for the worker when bundled).
 */
export async function pdfPageToPng(file: Blob, pageNumber = 1): Promise<Blob> {
  const pdfjs = await import('pdfjs-dist')
  // Vite-friendly worker
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pageIndex = Math.min(Math.max(1, pageNumber), doc.numPages)
  const page = await doc.getPage(pageIndex)
  const viewport = page.getViewport({ scale: 2.2 })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  await page.render({ canvasContext: ctx, viewport, canvas }).promise
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  )
  if (!blob) throw new Error('Could not render PDF page')
  return blob
}

/** Convenience: first page only. */
export async function pdfFirstPageToPng(file: Blob): Promise<Blob> {
  return pdfPageToPng(file, 1)
}

export async function pdfPageCount(file: Blob): Promise<number> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  return doc.numPages
}

export function isPdfFile(file: File | Blob, nameHint = ''): boolean {
  const type = 'type' in file ? file.type : ''
  const name = 'name' in file ? file.name : nameHint
  return (
    type === 'application/pdf' ||
    name.toLowerCase().endsWith('.pdf')
  )
}
