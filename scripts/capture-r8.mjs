import { chromium } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ headless: true })
const errors = []

async function shot(page, name) {
  const path = join(out, name)
  await page.screenshot({ path, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
}

/** Assert every staff line, clef, notehead, ledger is fully inside the card. */
async function assertNoClipping(page, label) {
  const result = await page.evaluate((lbl) => {
    const card = document.querySelector('[data-testid="staff-panel"]')
    const svg = document.querySelector('[data-testid="staff-notation"] svg')
    const host = document.querySelector('[data-testid="staff-host"]')
    if (!card || !svg || !host) return { ok: false, error: `${lbl}: missing nodes` }

    const pad = 1
    const c = card.getBoundingClientRect()
    const inside = (r, name) => {
      const issues = []
      if (r.width < 1 || r.height < 1) return issues
      if (r.top < c.top - pad) issues.push(`${name} top ${r.top.toFixed(1)} < card ${c.top.toFixed(1)}`)
      if (r.bottom > c.bottom + pad)
        issues.push(`${name} bottom ${r.bottom.toFixed(1)} > card ${c.bottom.toFixed(1)}`)
      if (r.left < c.left - pad) issues.push(`${name} left clipped`)
      if (r.right > c.right + pad) issues.push(`${name} right clipped`)
      return issues
    }

    const issues = []
    // Staff lines: long thin horizontals
    const lineYs = []
    for (const el of svg.querySelectorAll('path, line')) {
      const r = el.getBoundingClientRect()
      if (r.width > svg.getBoundingClientRect().width * 0.35 && r.height <= 3.5) {
        lineYs.push(r.top + r.height / 2)
        issues.push(...inside(r, 'staff-line'))
      }
    }
    const uniqueYs = [...new Set(lineYs.map((y) => Math.round(y * 2) / 2))].sort((a, b) => a - b)
    let five = uniqueYs.slice(0, 5)
    if (uniqueYs.length >= 5) {
      let bestSpan = Infinity
      for (let i = 0; i <= uniqueYs.length - 5; i++) {
        const slice = uniqueYs.slice(i, i + 5)
        const span = slice[4] - slice[0]
        if (span > 20 && span < bestSpan) {
          bestSpan = span
          five = slice
        }
      }
    }
    if (five.length < 5) issues.push(`${lbl}: only ${five.length} staff lines visible`)

    // Clef glyph
    const clef =
      svg.querySelector('.vf-clef') ||
      svg.querySelector('[class*="clef"]') ||
      [...svg.querySelectorAll('path, g')].find((el) => /clef/i.test(el.className?.baseVal || el.className || ''))
    if (clef) issues.push(...inside(clef.getBoundingClientRect(), 'clef'))
    else {
      // Fallback: leftmost tall glyph cluster
      const tall = [...svg.querySelectorAll('path')].filter((p) => {
        const r = p.getBoundingClientRect()
        return r.height > 20 && r.width < 40
      })
      if (tall[0]) issues.push(...inside(tall[0].getBoundingClientRect(), 'clef-fallback'))
      else issues.push(`${lbl}: no clef found`)
    }

    // Noteheads + ledger lines
    const heads = [
      ...svg.querySelectorAll('.vf-notehead'),
      ...svg.querySelectorAll('[class*="notehead"]'),
      ...svg.querySelectorAll('ellipse'),
    ]
    if (heads.length === 0) issues.push(`${lbl}: no noteheads`)
    for (const h of heads) issues.push(...inside(h.getBoundingClientRect(), 'notehead'))

    for (const el of svg.querySelectorAll('.vf-ledgerline, [class*="ledger"]')) {
      issues.push(...inside(el.getBoundingClientRect(), 'ledger'))
    }

    const spacings = []
    for (let i = 1; i < five.length; i++) spacings.push(five[i] - five[i - 1])
    const avgSpacing = spacings.length
      ? spacings.reduce((a, b) => a + b, 0) / spacings.length
      : Number(host.dataset.lineSpacing || 0)

    return {
      ok: issues.length === 0,
      error: issues.slice(0, 8).join('; '),
      lineCount: five.length,
      avgSpacing,
      dataSpacing: Number(host.dataset.lineSpacing || 0),
      svgW: svg.getBoundingClientRect().width,
      svgH: svg.getBoundingClientRect().height,
      cardH: c.height,
      noteheads: heads.length,
    }
  }, label)

  console.log(label, result)
  if (!result.ok) throw new Error(result.error || `${label} clipping`)
  return result
}

async function waitStaff(page) {
  await page.waitForSelector('[data-testid="staff-notation"] svg')
  await page.waitForTimeout(450)
}

const page = await browser.newPage()
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

// ——— Desktop 1280 ———
await page.setViewportSize({ width: 1280, height: 800 })
await page.goto('http://127.0.0.1:43147/?r8=1', { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.removeItem('choir-sight-progress-v1'))
await page.reload({ waitUntil: 'networkidle' })
await page.click('[data-testid="level-1"]')
await page.waitForSelector('[data-testid="play-view"]')
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
})
await waitStaff(page)

// Extreme notes — bass
for (const note of ['F2', 'D3', 'D4']) {
  await page.evaluate((n) => {
    window.__choirSightDemo.setPart('bass')
    window.__choirSightDemo.setCardPitch(n)
    window.__choirSightDemo.setPitch('idle')
  }, note)
  await waitStaff(page)
  const m = await assertNoClipping(page, `bass ${note} @1280`)
  if (m.avgSpacing < 12) throw new Error(`spacing ${m.avgSpacing} at 1280`)
}

await page.evaluate(() => {
  window.__choirSightDemo.setCardPitch('D3')
  window.__choirSightDemo.setPitch('idle')
})
await waitStaff(page)
await assertNoClipping(page, 'single D3 @1280')
await shot(page, 'r8-gameplay-single.png')

await page.evaluate(() => {
  window.__choirSightDemo.setCardPitch('F2')
  window.__choirSightDemo.setPitch('idle')
})
await waitStaff(page)
await assertNoClipping(page, 'F2 ledger @1280')
await shot(page, 'r8-low-F2.png')

await page.evaluate(() => {
  window.__choirSightDemo.setCardPitch('D3')
  window.__choirSightDemo.scoreLock({ lockMs: 2000, pauseAdvance: true })
})
await page.waitForTimeout(250)
await assertNoClipping(page, 'locked D3 @1280')
const pops = await page.evaluate(() => ({
  staff: document.querySelector('[data-testid="staff-xp-pop"]')?.textContent,
  hud: document.querySelector('[data-testid="xp-pop"]')?.className,
  score: Number(document.querySelector('[data-testid="score-chip"] strong')?.textContent || 0),
}))
if (!pops.staff || pops.score <= 0) throw new Error('missing score/pop')
if (pops.hud && !pops.hud.includes('sr-only')) throw new Error('duplicate HUD pop')
await shot(page, 'r8-gameplay-locked.png')

// Soprano extremes
for (const note of ['C4', 'G5']) {
  await page.evaluate((n) => {
    window.__choirSightDemo.setPart('soprano')
    window.__choirSightDemo.setCardPitch(n)
    window.__choirSightDemo.setPitch('idle')
  }, note)
  await waitStaff(page)
  await assertNoClipping(page, `soprano ${note} @1280`)
}

// Tenor 8vb extremes
for (const note of ['C3', 'G4']) {
  await page.evaluate((n) => {
    window.__choirSightDemo.setPart('tenor')
    window.__choirSightDemo.setCardPitch(n)
    window.__choirSightDemo.setPitch('idle')
  }, note)
  await waitStaff(page)
  await assertNoClipping(page, `tenor ${note} @1280`)
}

// Phrase 6-note @1280
await page.evaluate(() => {
  window.__choirSightGame.goHome()
})
await page.waitForSelector('[data-testid="home-view"]')
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) =>
    /Unlock All(?! ON)/i.test(b.textContent || ''),
  )
  if (btn) btn.click()
})
await page.waitForTimeout(80)
await page.evaluate(() => {
  window.__choirSightGame.startLevel(8)
})
await page.waitForSelector('[data-testid="play-view"]')
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
  document.querySelector('[data-testid="headphones-tip"] button')?.click()
})
await waitStaff(page)
await assertNoClipping(page, 'phrase6 @1280')

// ——— Mobile 375 ———
await page.setViewportSize({ width: 375, height: 812 })
await page.evaluate(() => {
  window.__choirSightGame.goHome()
})
await page.waitForSelector('[data-testid="home-view"]')
await page.evaluate(() => window.__choirSightGame.startLevel(8))
await page.waitForSelector('[data-testid="play-view"]')
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
  document.querySelector('[data-testid="headphones-tip"] button')?.click()
})
await waitStaff(page)
if ((await page.evaluate(() => window.innerWidth)) !== 375) throw new Error('not 375')
const mob = await assertNoClipping(page, 'phrase6 @375')
if (mob.avgSpacing < 9) throw new Error(`mobile spacing ${mob.avgSpacing}`)
const skipOk = await page.evaluate(() => {
  const pad = document.querySelector('[data-testid="actions-panel"]')
  const skip = document.querySelector('[data-testid="skip-card"]')
  const cs = getComputedStyle(pad)
  const contentW =
    pad.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
  return skip.getBoundingClientRect().width >= contentW * 0.95
})
if (!skipOk) throw new Error('Skip not full width')
await shot(page, 'r8-mobile-gameplay.png')

// Mobile single extremes
await page.evaluate(() => window.__choirSightGame.startLevel(1))
await waitStaff(page)
for (const note of ['F2', 'D4']) {
  await page.evaluate((n) => {
    window.__choirSightDemo.setPart('bass')
    window.__choirSightDemo.setCardPitch(n)
    window.__choirSightDemo.setPitch('idle')
  }, note)
  await waitStaff(page)
  await assertNoClipping(page, `bass ${note} @375`)
}

if (errors.length) {
  console.error(errors)
  process.exit(1)
}
console.log('r8 OK — no clipping')
await browser.close()
