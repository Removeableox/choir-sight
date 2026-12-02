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

    // Global contrast: clean scans have a wide gray spread; dim/muddy shots do not.
    let gMin = 255
    let gMax = 0
    let gSum = 0
    for (let i = 0; i < gray.length; i++) {
      const v = gray[i]!
      if (v < gMin) gMin = v
      if (v > gMax) gMax = v
      gSum += v
    }
    const gMean = gSum / gray.length
    let gVar = 0
    for (let i = 0; i < gray.length; i++) {
      const d = gray[i]! - gMean
      gVar += d * d
    }
    gVar /= gray.length
    const contrastOk = gMax - gMin > 80 && gVar > 900

    // Empirically: soft phone blur sits much lower; clean scans/print PNGs are high.
    // Accept either strong edge energy or high overall contrast (dense engraved scans).
    return variance > 90 || (contrastOk && variance > 35)
  } catch {
    return false
  }
}
