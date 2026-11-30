import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fileUrl = pathToFileURL(join(root, 'choir-sight.html')).href

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

await page.goto(fileUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
await page.waitForSelector('[data-testid="home-view"]', { timeout: 15000 })
const title = await page.title()
const hasDaily = await page.locator('[data-testid="daily-feature"]').count()
const xp = await page.evaluate(() => {
  localStorage.removeItem('choir-sight-progress-v1')
})
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="home-view"]')
const rankText = await page.locator('[data-testid="rank-card"]').innerText()

console.log(JSON.stringify({ fileUrl, title, hasDaily, rankText: rankText.slice(0, 120), errors }, null, 2))
if (errors.length) {
  await browser.close()
  process.exit(1)
}
await browser.close()
console.log('file:// singlefile OK')
