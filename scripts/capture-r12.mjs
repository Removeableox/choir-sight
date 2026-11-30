import { chromium } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43147'

function progressPayload(part = 'bass') {
  return {
    xp: 250,
    level: 3,
    rankId: 'clef',
    unlockedLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    levelStars: { 1: 3, 2: 2 },
    achievements: {},
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 2,
    lastDailyDate: null,
    todayBestScore: 0,
    todayBestStars: 0,
    totalLocks: 12,
    cleanLocks: 8,
    fastestLockMs: 900,
    distractorThreeStars: false,
    phraseCompletes: 2,
    keysPlayed: ['C'],
    dailyCompletes: 1,
    unlockAll: false,
    preferredPart: part,
    onboardingComplete: true,
    userRangeMinMidi: null,
    userRangeMaxMidi: null,
  }
}

function seedMastery() {
  const byPitch = {}
  const bump = (midi, slips, hits, lockMs = 900) => {
    const attempts = slips + hits
    const mastery = (hits / Math.max(1, attempts)) * 0.7 + (slips ? 0.1 : 0.3)
    byPitch[`bass:${midi}`] = {
      part: 'bass',
      midi,
      attempts,
      hits,
      slips,
      sumLockMs: hits * lockMs,
      lastTs: Date.now(),
      mastery: Math.max(0.05, Math.min(0.95, mastery)),
    }
  }
  // Weak low notes (incl. G2 bottom line, F2 just below)
  for (const m of [41, 43, 45, 48, 50]) bump(m, 4, 0)
  // Stronger mid/high
  for (const m of [53, 55, 57, 60, 62]) bump(m, 0, 5, 800)
  // Slow D4 for trait variety
  bump(62, 0, 4, 3800)
  return { byPitch, byKey: {}, byZone: {}, byInterval: {} }
}

async function shot(page, name) {
  const path = join(out, name)
  await page.screenshot({ path, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

await page.setViewportSize({ width: 1280, height: 800 })
await page.addInitScript(
  ({ progress, mastery }) => {
    localStorage.setItem('choir-sight-progress-v1', JSON.stringify(progress))
    localStorage.setItem('choir-sight-mastery-v1', JSON.stringify(mastery))
  },
  { progress: progressPayload('bass'), mastery: seedMastery() },
)
await page.goto(`${BASE}/?r12=1`, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="home-view"]', { timeout: 15000 })

// Confirm Unlock All defaults OFF in seed
const unlockLabel = await page.locator('[data-testid="unlock-all"]').innerText()
console.log('unlock-all label:', unlockLabel)
if (/Unlock All ON/i.test(unlockLabel)) {
  throw new Error('Unlock All should be OFF for real/default users')
}

await page.click('[data-testid="open-stats"]')
await page.waitForSelector('[data-testid="stats-view"]')
await page.waitForTimeout(300)
await shot(page, 'r12-stats.png')

// Spot-check weak-spot wording in DOM
const weakText = await page.locator('[data-testid="weak-list"]').innerText()
console.log('weak list:\n', weakText)
if (/\(Bass\)/i.test(weakText)) throw new Error('Weak spots still include (Bass)')
if (/below the staff \(ledger\)/i.test(weakText)) throw new Error('Old ledger wording still present')
if (!/bottom line/i.test(weakText) && !/just below the staff/i.test(weakText)) {
  throw new Error('Expected precise staff-position wording')
}

await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(300)
await shot(page, 'r12-mobile-stats.png')

await browser.close()

const hard = errors.filter(
  (e) => !/Failed to load resource|favicon|fonts\.google|fonts\.gstatic|downloadable font/i.test(e),
)
if (hard.length) {
  console.error(hard.slice(0, 8))
  throw new Error('Hard console/page errors')
}
console.log('\nRound 12 capture passed')
