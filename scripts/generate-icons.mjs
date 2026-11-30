import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pub = join(root, 'public')
const art = '/opt/cursor/artifacts'

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()

async function raster(size, outName) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<!doctype html><html><body style="margin:0">
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="6" fill="#f3eee4"/>
  <path d="M8 22V10.5c0-.8.5-1.2 1.2-.9l12 5.2c.8.3.8 1.1 0 1.4l-12 5.2c-.7.3-1.2-.1-1.2-.9Z" fill="#1c1c1a"/>
  <path d="M7 12.5h18M7 16h18M7 19.5h18" stroke="#7a756c" stroke-width="0.7"/>
</svg></body></html>`)
  const buf = await page.screenshot({ type: 'png', omitBackground: false })
  writeFileSync(join(pub, outName), buf)
  console.log('wrote', outName, buf.length)
}

await raster(192, 'icon-192.png')
await raster(512, 'icon-512.png')

await page.setViewportSize({ width: 1200, height: 630 })
await page.goto(`file://${join(pub, 'og-image.svg')}`, { waitUntil: 'networkidle' })
const og = await page.screenshot({ type: 'png' })
writeFileSync(join(pub, 'og-image.png'), og)
writeFileSync(join(art, 'r9-og-image.png'), og)
console.log('wrote og-image.png', og.length)

await browser.close()
