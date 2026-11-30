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
  console.log('saved', name, 'w=', await page.evaluate(() => window.innerWidth))
}

/** Measure five staff lines + notehead from the rendered SVG. */
async function measureStaff(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('[data-testid="staff-panel"]')
    const host = document.querySelector('[data-testid="staff-host"]')
    const svg = document.querySelector('[data-testid="staff-notation"] svg')
    if (!panel || !host || !svg) throw new Error('missing staff nodes')

    const panelBox = panel.getBoundingClientRect()
    const svgBox = svg.getBoundingClientRect()

    // VexFlow draws stave lines as a group of horizontal paths/lines
    const lineEls = [...svg.querySelectorAll('.vf-stave path, .vf-stave line')]
    const ys = []
    for (const el of lineEls) {
      const b = el.getBoundingClientRect()
      if (b.width > svgBox.width * 0.35 && b.height < 4) {
        ys.push(b.top + b.height / 2)
      }
    }
    // Fallback: sample horizontal strokes from all paths
    if (ys.length < 5) {
      for (const el of svg.querySelectorAll('path, line')) {
        const b = el.getBoundingClientRect()
        if (b.width > svgBox.width * 0.4 && b.height <= 3) {
          ys.push(b.top + b.height / 2)
        }
      }
    }
    const unique = [...new Set(ys.map((y) => Math.round(y * 2) / 2))].sort((a, b) => a - b)
    // Take the densest cluster of 5
    let best = unique.slice(0, 5)
    if (unique.length > 5) {
      let bestSpan = Infinity
      for (let i = 0; i <= unique.length - 5; i++) {
        const slice = unique.slice(i, i + 5)
        const span = slice[4] - slice[0]
        if (span < bestSpan && span > 20) {
          bestSpan = span
          best = slice
        }
      }
    }

    const spacings = []
    for (let i = 1; i < best.length; i++) spacings.push(best[i] - best[i - 1])
    const avgSpacing = spacings.length
      ? spacings.reduce((a, b) => a + b, 0) / spacings.length
      : Number(host.dataset.lineSpacing || 0)

    const notehead =
      svg.querySelector('.vf-notehead') ||
      svg.querySelector('[class*="notehead"]') ||
      svg.querySelector('ellipse')
    const noteBox = notehead?.getBoundingClientRect()

    return {
      panelH: panelBox.height,
      svgH: svgBox.height,
      svgW: svgBox.width,
      cssWidth: Number(host.dataset.cssWidth || svgBox.width),
      dataSpacing: Number(host.dataset.lineSpacing || 0),
      dataSpan: Number(host.dataset.staffSpan || 0),
      lineYs: best,
      avgSpacing,
      staveH: best.length >= 5 ? best[4] - best[0] : Number(host.dataset.staffSpan || 0),
      noteY: noteBox ? noteBox.top + noteBox.height / 2 : null,
      target: document.querySelector('[data-testid="target-note"]')?.textContent,
      staffPop: !!document.querySelector('[data-testid="staff-xp-pop"]'),
      hudPopVisible: (() => {
        const el = document.querySelector('[data-testid="xp-pop"]')
        if (!el) return false
        const s = getComputedStyle(el)
        return s.position !== 'absolute' || (el.offsetWidth > 1 && el.offsetHeight > 1)
      })(),
      skipFullRow: (() => {
        const pad = document.querySelector('[data-testid="actions-panel"]')
        const skip = document.querySelector('[data-testid="skip-card"]')
        if (!pad || !skip) return null
        const cs = getComputedStyle(pad)
        const contentW =
          pad.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
        const sr = skip.getBoundingClientRect()
        return sr.width >= contentW * 0.95
      })(),
    }
  })
}

const page = await browser.newPage()
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

await page.setViewportSize({ width: 1280, height: 800 })
await page.goto('http://127.0.0.1:43147/?r7=1', { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.removeItem('choir-sight-progress-v1'))
await page.reload({ waitUntil: 'networkidle' })

await page.click('[data-testid="level-1"]')
await page.waitForSelector('[data-testid="play-view"]')
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
})
await page.waitForSelector('[data-testid="staff-notation"] svg')
await page.waitForTimeout(500)

// Force D3 to verify middle-line placement
await page.evaluate(() => window.__choirSightDemo.setCardPitch('D3'))
await page.waitForTimeout(500)
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
})
await page.waitForTimeout(400)

let m = await measureStaff(page)
console.log('desktop single', m)
if (m.avgSpacing < 12) throw new Error(`line spacing ${m.avgSpacing} < 12 at 1280`)
if (m.svgW < 420) throw new Error(`staff css width ${m.svgW} < 420`)
if (m.panelH > m.staveH * 2.6 + 36) {
  // allow key-meta row (~28–36px) on top of 2.6× stave
  throw new Error(`card ${m.panelH} > 2.6× stave ${m.staveH} (+meta)`)
}
if (m.noteY != null && m.lineYs.length >= 5) {
  const mid = m.lineYs[2]
  const delta = Math.abs(m.noteY - mid)
  console.log('D3 vs middle line delta', delta, 'mid', mid, 'note', m.noteY)
  if (delta > 4) throw new Error(`D3 not on middle line (Δ=${delta})`)
}
await shot(page, 'r7-gameplay-single.png')

// Locked with single staff pop
await page.evaluate(() => {
  window.__choirSightDemo.scoreLock({ lockMs: 2000, pauseAdvance: true })
})
await page.waitForTimeout(250)
m = await measureStaff(page)
const lockedUi = await page.evaluate(() => ({
  score: Number(document.querySelector('[data-testid="score-chip"] strong')?.textContent || 0),
  staffPop: document.querySelector('[data-testid="staff-xp-pop"]')?.textContent,
  hudPopClass: document.querySelector('[data-testid="xp-pop"]')?.className,
}))
console.log('locked', lockedUi, { staffPop: m.staffPop })
if (!(lockedUi.score > 0)) throw new Error('score not updated')
if (!lockedUi.staffPop) throw new Error('missing staff XP pop')
if (lockedUi.hudPopClass && !lockedUi.hudPopClass.includes('sr-only')) {
  throw new Error('HUD XP pop still visible')
}
await shot(page, 'r7-gameplay-locked.png')

// Mobile 6-note
await page.setViewportSize({ width: 375, height: 812 })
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
await page.evaluate(() => window.__choirSightGame.startLevel(8))
await page.waitForSelector('[data-testid="play-view"]')
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
  document.querySelector('[data-testid="headphones-tip"] button')?.click()
})
await page.waitForSelector('[data-testid="staff-notation"] svg')
await page.waitForTimeout(500)

m = await measureStaff(page)
console.log('mobile phrase', m)
if (await page.evaluate(() => window.innerWidth) !== 375) throw new Error('not 375')
if (m.avgSpacing < 9) throw new Error(`mobile spacing ${m.avgSpacing} < 9`)
if (m.panelH > m.staveH * 2.6 + 48) {
  throw new Error(`mobile card ${m.panelH} too tall vs stave ${m.staveH}`)
}
const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
)
if (overflow) throw new Error('mobile overflow')
if (!m.skipFullRow) throw new Error('Skip not full-row on mobile')
await shot(page, 'r7-mobile-gameplay.png')

if (errors.length) {
  console.error(errors)
  process.exit(1)
}
console.log('r7 OK')
await browser.close()
