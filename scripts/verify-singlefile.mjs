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

// Fresh file:// shows onboarding — finish it, then confirm home.
const onboard = await page.locator('[data-testid="onboarding"]').count()
if (onboard) {
  await page.click('[data-testid="onboarding"] .btn-game.primary')
  await page.click('[data-testid="onboard-part-soprano"]')
  await page.click('[data-testid="onboard-part-next"]')
  await page.click('[data-testid="onboard-mic-next"]')
  await page.click('[data-testid="onboard-finish"]')
}

await page.waitForSelector('[data-testid="home-view"]', { timeout: 15000 })
const title = await page.title()
const hasDaily = await page.locator('[data-testid="daily-feature"]').count()
const rankText = await page.locator('[data-testid="rank-card"]').innerText()
const noKrillion = !(await page.content()).toLowerCase().includes('krillion')

console.log(
  JSON.stringify(
    { fileUrl, title, hasDaily, noKrillion, rankText: rankText.slice(0, 120), errors },
    null,
    2,
  ),
)
if (errors.length || !noKrillion) {
  await browser.close()
  process.exit(1)
}
await browser.close()
console.log('file:// singlefile OK')
