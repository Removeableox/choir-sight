/**
 * Lightweight sharpness / clarity check for reject copy selection.
 * Sharp, high-contrast scans of dense pages should not get “hold the phone steady” tips.
 */

export async function imageLooksSharpAndClear(image: Blob): Promise<boolean> {
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') {
    return false
  }
  try {
    const bitmap = await createImageBitmap(image)
    const w = Math.min(320, bitmap.width)
    const h = Math.max(1, Math.round((bitmap.height / bitmap.width) * w))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      bitmap.close()
      return false
    }
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const { data } = ctx.getImageData(0, 0, w, h)
    // Grayscale Laplacian-ish variance on a coarse grid.
    const gray = new Float32Array(w * h)
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!
    }
    let sum = 0
    let sumSq = 0
    let n = 0
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        const lap =
          -4 * gray[i]! +
          gray[i - 1]! +
          gray[i + 1]! +
          gray[i - w]! +
          gray[i + w]!
        sum += lap
        sumSq += lap * lap
        n += 1
      }
    }
    if (n < 100) return false
    const mean = sum / n
    const variance = sumSq / n - mean * mean
    // Empirically: soft phone blur sits much lower; clean scans/print PNGs are high.
    return variance > 180
  } catch {
    return false
  }
}
