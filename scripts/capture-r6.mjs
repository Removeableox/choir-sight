import { chromium } from 'playwright'
import { mkdirSync, copyFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ headless: true })
const errors = []

async function shot(page, name, fullPage = false) {
  const path = join(out, name)
  await page.screenshot({ path, fullPage, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name, 'innerWidth=', await page.evaluate(() => window.innerWidth))
}

const context = await browser.newContext()
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

await page.setViewportSize({ width: 1280, height: 800 })
await page.goto('http://127.0.0.1:43147/?r6=1', { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.removeItem('choir-sight-progress-v1'))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('[data-testid="home-view"]')

// Assert clean first-run
const clean = await page.evaluate(() => {
  const rank = document.querySelector('[data-testid="rank-card"]')?.innerText || ''
  const level2 = document.querySelector('[data-testid="level-2"]')
  return {
    rank,
    xp0: rank.includes('0 XP'),
    lvl1: rank.includes('LVL 1'),
    level2Locked: level2?.getAttribute('data-unlocked') === '0',
  }
})
console.log('clean first-run', clean)
if (!clean.xp0 || !clean.lvl1) throw new Error('First-run not clean')

await shot(page, 'r6-home.png', true)

// Single-note gameplay listening
await page.click('[data-testid="level-1"]')
await page.waitForSelector('[data-testid="play-view"]')
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
})
await page.waitForTimeout(500)
await page.waitForSelector('[data-testid="staff-notation"] svg')
const listening = await page.evaluate(() => ({
  target: document.querySelector('[data-testid="target-note"]')?.textContent,
  opacityBad: [...document.querySelectorAll('[data-testid]')].some(
    (el) => getComputedStyle(el).opacity !== '1',
  ),
}))
console.log('listening', listening)
if (listening.target !== '•••') throw new Error('Target not hidden')
await shot(page, 'r6-gameplay-single.png')

// Locked with score/pip/XP pop
await page.evaluate(() => {
  window.__choirSightDemo.scoreLock({ lockMs: 2000, pauseAdvance: true })
})
await page.waitForTimeout(250)
const locked = await page.evaluate(() => {
  const score = document.querySelector('[data-testid="score-chip"]')?.innerText || ''
  const pop = document.querySelector('[data-testid="staff-xp-pop"]')?.innerText || ''
  const hudPop = document.querySelector('[data-testid="xp-pop"]')?.innerText || ''
  const pips = [...document.querySelectorAll('[data-testid="round-progress"] .pip')].map((p) =>
    p.className,
  )
  return {
    score,
    pop: pop || hudPop,
    firstPip: pips[0],
    locked: !!document.querySelector('[data-testid="locked-in"]'),
  }
})
console.log('locked', locked)
if (!locked.pop) throw new Error('Missing XP pop')
if (!locked.firstPip?.includes('hit') && !locked.firstPip?.includes('steady')) {
  throw new Error('First pip not filled: ' + locked.firstPip)
}
const scoreNum = await page.evaluate(() => {
  const strong = document.querySelector('[data-testid="score-chip"] strong')
  return Number(strong?.textContent || 0)
})
console.log('scoreNum', scoreNum)
if (!(scoreNum > 0)) throw new Error('Score still 0')
await shot(page, 'r6-gameplay-locked.png')

// Mobile home
await page.setViewportSize({ width: 375, height: 812 })
await page.evaluate(() => {
  window.__choirSightGame.goHome()
})
await page.waitForSelector('[data-testid="home-view"]')
await page.waitForTimeout(150)
const mobileW = await page.evaluate(() => ({
  inner: window.innerWidth,
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
}))
console.log('mobile home viewport', mobileW)
if (mobileW.inner !== 375) throw new Error('Viewport not 375: ' + mobileW.inner)
if (mobileW.overflow) throw new Error('Mobile home overflow')
await shot(page, 'r6-mobile-home.png', true)

// Mobile 6-note gameplay
await page.evaluate(() => {
  // unlock all if needed
  const btn = [...document.querySelectorAll('button')].find((b) =>
    /Unlock All(?! ON)/i.test(b.textContent || ''),
  )
  if (btn) btn.click()
})
await page.waitForTimeout(100)
await page.evaluate(() => window.__choirSightGame.startLevel(8))
await page.waitForSelector('[data-testid="play-view"]')
await page.evaluate(() => {
  window.__choirSightDemo.enableMicUi()
  window.__choirSightDemo.setPitch('idle')
  document.querySelector('[data-testid="headphones-tip"] button')?.click()
})
await page.waitForTimeout(250)
const mobilePlay = await page.evaluate(() => ({
  inner: window.innerWidth,
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  phrase: /NOTE 1\/6/i.test(document.body.innerText),
  target: document.querySelector('[data-testid="target-note"]')?.textContent,
}))
console.log('mobile play', mobilePlay)
if (mobilePlay.inner !== 375) throw new Error('Play viewport not 375')
if (mobilePlay.overflow) throw new Error('Mobile play overflow')
if (!mobilePlay.phrase) throw new Error('Not 6-note phrase')
if (mobilePlay.target !== '•••') throw new Error('Target spoiler on mobile')
await shot(page, 'r6-mobile-gameplay.png')

if (errors.length) {
  console.error('console errors', errors)
  process.exit(1)
}
console.log('r6 screenshots OK, zero console errors')
await browser.close()
