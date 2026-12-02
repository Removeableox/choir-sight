/**
 * Home gallery hierarchy captures — practice vs tools.
 */
import { chromium, webkit, devices } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43148'
const consoleErrors = []
const SAFARI_TOOLBAR_BAND = 88

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function progressPayload(extra = {}) {
  const today = todayKey()
  return {
    xp: 690,
    level: 4,
    rankId: 'clef',
    unlockedLevels: [1, 2, 3, 4],
    levelStars: { 1: 3, 2: 2, 3: 1 },
    achievements: { bass_spot: true },
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 1,
    lastDailyDate: today,
    todayBestScore: 225,
    todayBestStars: 2,
    totalLocks: 48,
    cleanLocks: 20,
    fastestLockMs: 800,
    distractorThreeStars: false,
    phraseCompletes: 2,
    keysPlayed: ['C', 'G'],
    dailyCompletes: 2,
    unlockAll: false,
    preferredPart: 'bass',
    onboardingComplete: true,
    userRangeMinMidi: null,
    userRangeMaxMidi: null,
    dailyGoalMinutes: 10,
    practiceByDay: { [today]: 360_000 },
    practiceMsAllTime: 400_000,
    lastSessionPracticeMs: 0,
    goalStreakNoticeSeen: true,
    longestGoalStreak: 1,
    practiceByCategory: {},
    practiceCategoryByDay: {},
    bestCombo: 3,
    partsPlayed: ['bass'],
    cleanRuns: 0,
    octaveCleanRuns: 0,
    ...extra,
  }
}

async function shot(page, name, { fullPage = false } = {}) {
  const path = join(out, name)
  await page.screenshot({ path, fullPage, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
}

async function finishOnboarding(page) {
  await page.getByTestId('onboarding').waitFor({ timeout: 15_000 })
  const getStarted = page.getByRole('button', { name: /get started/i })
  if (await getStarted.count()) await getStarted.click()
  await page.getByTestId('onboard-part').waitFor({ timeout: 8_000 })
  await page.getByTestId('onboard-part-bass').click()
  await page.getByTestId('onboard-part-next').click()
  await page.getByTestId('onboard-mic').waitFor({ timeout: 8_000 })
  await page.getByTestId('onboard-mic-next').click()
  await page.getByTestId('onboard-card').waitFor({ timeout: 8_000 })
  const skip = page.getByTestId('onboard-skip')
  if (await skip.count()) await skip.click()
  else await page.getByTestId('onboard-finish').click()
  await page.getByTestId('home-view').waitFor({ timeout: 15_000 })
}

async function assertGalleryHierarchy(page, label) {
  const info = await page.evaluate((toolbarBand) => {
    const practice = document.querySelector('[data-testid="gallery-practice"]')
    const tools = document.querySelector('[data-testid="gallery-tools"]')
    const practiceCards = [...(practice?.querySelectorAll('.gallery-card--practice') ?? [])]
    const toolCards = [...(tools?.querySelectorAll('.gallery-card--tool') ?? [])]
    const daily = document.querySelector('[data-testid="daily-run"]')
    const db = daily?.getBoundingClientRect()
    const pb = practice?.getBoundingClientRect()
    const vh = window.innerHeight
    const safeBottom = vh - toolbarBand
    const practiceCols = getComputedStyle(
      practice?.querySelector('.gallery-practice-grid') ?? document.body,
    ).gridTemplateColumns.split(' ').filter(Boolean).length
    const toolCols = getComputedStyle(
      tools?.querySelector('.gallery-tools-grid') ?? document.body,
    ).gridTemplateColumns.split(' ').filter(Boolean).length
    return {
      practiceCount: practiceCards.length,
      toolCount: toolCards.length,
      practiceCols,
      toolCols,
      dailyAboveToolbar: db ? db.bottom <= safeBottom + 4 : false,
      practicePeek: pb ? pb.top < vh - 24 : false,
      unlockAll: document.querySelector('[data-testid="unlock-all"]')?.getAttribute('aria-pressed'),
      hasHubRows: !!document.querySelector('[data-testid="hub-rows"]'),
      settingsMeta: document.querySelector('[data-testid="open-settings-home"] .gallery-card-meta')
        ?.textContent,
      freeMeta: document.querySelector('[data-testid="free-practice"] .gallery-card-meta')
        ?.textContent,
    }
  }, SAFARI_TOOLBAR_BAND)
  console.log(label, info)
  if (info.practiceCount !== 4) throw new Error(`${label}: expected 4 practice cards`)
  if (info.toolCount !== 6) throw new Error(`${label}: expected 6 tool cards`)
  if (info.hasHubRows) throw new Error(`${label}: hub-rows returned`)
  if (info.unlockAll !== 'false') throw new Error(`${label}: Unlock All should be off`)
  if (info.practiceCols % 2 !== 0) throw new Error(`${label}: practice cols not even`)
  if (info.toolCount % info.toolCols !== 0) {
    throw new Error(`${label}: tool grid would orphan a card (${info.toolCols} cols)`)
  }
  return info
}

async function withSeed(page) {
  await page.addInitScript((payload) => {
    localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
  }, progressPayload())
}

const chrome = await chromium.launch({ headless: true })
try {
  for (const [name, size, seeded] of [
    ['desktop-seeded', { width: 1280, height: 900 }, true],
    ['desktop-guest', { width: 1280, height: 900 }, false],
    ['tablet-768', { width: 768, height: 1024 }, true],
  ]) {
    const context = await chrome.newContext({ viewport: size })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`${name}: ${e.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`${name} console: ${msg.text()}`)
    })
    if (seeded) await withSeed(page)
    else await page.addInitScript(() => localStorage.clear())
    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
    if (!seeded) await finishOnboarding(page)
    else await page.getByTestId('home-view').waitFor()
    await page.waitForTimeout(300)
    await assertGalleryHierarchy(page, name)
    await shot(page, `gallery-${name}-home.png`, { fullPage: true })
    await context.close()
  }
} finally {
  await chrome.close()
}

const wk = await webkit.launch({ headless: true })
const iPhone = devices['iPhone 13']
try {
  for (const [name, seeded] of [
    ['phone-seeded', true],
    ['phone-guest', false],
  ]) {
    const context = await wk.newContext({ ...iPhone })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`${name}: ${e.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`${name} console: ${msg.text()}`)
    })
    if (seeded) await withSeed(page)
    else await page.addInitScript(() => localStorage.clear())
    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
    if (!seeded) await finishOnboarding(page)
    else await page.getByTestId('home-view').waitFor()
    await page.waitForTimeout(350)
    const info = await assertGalleryHierarchy(page, name)
    if (!info.dailyAboveToolbar) throw new Error(`${name}: Daily under toolbar`)
    if (!info.practicePeek) throw new Error(`${name}: practice should peek on first screen`)
    if (info.practiceCols !== 2) throw new Error(`${name}: phone practice should be 2-col`)
    if (info.toolCols !== 2) throw new Error(`${name}: phone tools should be 2-col`)
    await shot(page, `gallery-${name}-first.png`)
    await page.locator('[data-testid="gallery-tools"]').scrollIntoViewIfNeeded()
    await page.waitForTimeout(200)
    await shot(page, `gallery-${name}-tools.png`)
    await page.locator('[data-testid="level-map"]').scrollIntoViewIfNeeded()
    await page.waitForTimeout(200)
    await shot(page, `gallery-${name}-campaign.png`)
    await context.close()
  }
} finally {
  await wk.close()
}

const hard = consoleErrors.filter(
  (e) =>
    !/favicon|Download the React DevTools|net::ERR_FAILED|Failed to load resource/i.test(e) &&
    !/ocr|onnx|wasm.*memory|onnxruntime|WebAssembly|AbortError/i.test(e),
)
console.log('console errors', consoleErrors.length, 'hard', hard.length)
if (hard.length) {
  console.log(hard.slice(0, 20).join('\n'))
  process.exitCode = 1
}
console.log('GALLERY CAPTURE DONE')
