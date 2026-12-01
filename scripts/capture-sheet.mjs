/**
 * Visual capture for Sing from a score — desktop + phone, real OMR samples.
 */
import { chromium } from 'playwright'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43148'
const consoleErrors = []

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
    dailyGoalMinutes: 10,
    practiceByDay: {},
    practiceMsAllTime: 120_000,
    lastSessionPracticeMs: 0,
    goalStreakNoticeSeen: true,
    longestGoalStreak: 2,
    practiceByCategory: {
      daily: 40_000,
      campaign: 30_000,
      free: 20_000,
      weakspots: 10_000,
      sheet: 20_000,
      other: 0,
    },
    practiceCategoryByDay: {},
    bestCombo: 3,
    partsPlayed: ['bass'],
    cleanRuns: 1,
    octaveCleanRuns: 1,
  }
}

async function shot(page, name) {
  const path = join(out, name)
  await page.screenshot({ path, fullPage: true, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
}

async function seed(page, part = 'bass') {
  await page.addInitScript((payload) => {
    localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
  }, progressPayload(part))
}

async function openSheet(page) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('sing-from-score').click()
  await page.getByTestId('sheet-score-view').waitFor()
}

async function uploadSample(page, filename) {
  const filePath = join(root, 'public', 'samples', filename)
  await page.getByTestId('sheet-file-input').setInputFiles(filePath)
}

async function waitReadyOrReject(page, timeout = 180_000) {
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid="sheet-ready"]') ||
      document.querySelector('[data-testid="sheet-reject"]'),
    null,
    { timeout },
  )
}

async function withViewport(browser, size, label, fn) {
  const context = await browser.newContext({
    viewport: size,
    deviceScaleFactor: size.width < 500 ? 2 : 1,
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => consoleErrors.push(`${label}: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`${label} console: ${msg.text()}`)
  })
  try {
    await fn(page, label)
  } finally {
    await context.close()
  }
}

const browser = await chromium.launch({ headless: true })

try {
  // —— Seeded guest (Bass), desktop ——
  await withViewport(browser, { width: 1280, height: 900 }, 'desk', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await shot(page, 'sheet-01-home-card-desktop.png')

    await page.getByTestId('sing-from-score').click()
    await page.getByTestId('sheet-upload').waitFor()
    await shot(page, 'sheet-02-upload-desktop.png')

    await uploadSample(page, 'satb-clean.png')
    await page.getByTestId('sheet-reading').waitFor({ timeout: 15_000 })
    await shot(page, 'sheet-03-reading-desktop.png')
    await waitReadyOrReject(page)
    if (await page.getByTestId('sheet-reject').count()) {
      throw new Error('satb-clean was rejected — scanner too strict or models missing')
    }
    await shot(page, 'sheet-04-ready-parts-desktop.png')

    // Mode switch + sections
    await page.getByTestId('sheet-mode-melody').click()
    await shot(page, 'sheet-05-mode-melody-desktop.png')
    await page.getByTestId('sheet-mode-note').click()
    if (await page.getByTestId('sheet-section-first-half').count()) {
      await page.getByTestId('sheet-section-first-half').click()
    }
    await shot(page, 'sheet-06-sections-desktop.png')

    // Note practice
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(600)
    await shot(page, 'sheet-07-note-practice-desktop.png')

    // Demo lock then finish via game helpers if present
    await page.evaluate(async () => {
      const demo = window.__choirSightDemo
      if (demo?.enableMicUi) demo.enableMicUi()
      if (demo?.scoreLock) {
        demo.scoreLock({ lockMs: 900, pauseAdvance: false })
      }
    })
    await page.waitForTimeout(900)
    await shot(page, 'sheet-08-note-locked-desktop.png')

    // Back to sheet for melody via home
    await page.goto(BASE + '/')
    await page.waitForTimeout(400)
  })

  // Reject path
  await withViewport(browser, { width: 1280, height: 900 }, 'reject', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'not-score.png')
    await waitReadyOrReject(page)
    if (!(await page.getByTestId('sheet-reject').count())) {
      throw new Error('not-score.png must be rejected')
    }
    await shot(page, 'sheet-09-reject-desktop.png')
  })

  // Angled photo (may accept or reject — capture whichever)
  await withViewport(browser, { width: 1280, height: 900 }, 'angled', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-angled.png')
    await waitReadyOrReject(page)
    const name = (await page.getByTestId('sheet-ready').count())
      ? 'sheet-10-angled-ready-desktop.png'
      : 'sheet-10-angled-reject-desktop.png'
    await shot(page, name)
  })

  // Melody practice + results
  await withViewport(browser, { width: 1280, height: 900 }, 'melody', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-clean.png')
    await waitReadyOrReject(page)
    await page.getByTestId('sheet-mode-melody').click()
    await page.getByTestId('sheet-distractor').check()
    // Short section if available
    if (await page.getByTestId('sheet-section-opening').count()) {
      await page.getByTestId('sheet-section-opening').click()
    } else if (await page.getByTestId('sheet-section-first-half').count()) {
      await page.getByTestId('sheet-section-first-half').click()
    }
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(500)
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    await shot(page, 'sheet-11-melody-motion-desktop.png')

    // Force finish with legend results via game helper
    await page.evaluate(() => {
      window.__choirSightGame?.forceLegendResults?.()
    })
    await page.waitForTimeout(800)
    if (await page.getByTestId('results-view').count()) {
      await shot(page, 'sheet-12-results-desktop.png')
    }
  })

  // Phone
  await withViewport(browser, { width: 390, height: 844 }, 'phone', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await shot(page, 'sheet-13-home-card-phone.png')
    await page.getByTestId('sing-from-score').click()
    await page.getByTestId('sheet-upload').waitFor()
    await shot(page, 'sheet-14-upload-phone.png')
    await uploadSample(page, 'satb-clean.png')
    await waitReadyOrReject(page)
    await shot(page, 'sheet-15-ready-phone.png')
    await page.getByTestId('sheet-mode-note').click()
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(500)
    await shot(page, 'sheet-16-note-practice-phone.png')
  })

  // Fresh guest (no seed beyond clearing)
  await withViewport(browser, { width: 1280, height: 900 }, 'guest', async (page) => {
    await page.addInitScript(() => {
      localStorage.clear()
    })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    // Complete onboarding quickly if shown
    const onboard = page.getByTestId('onboarding')
    if (await onboard.count()) {
      const skip = page.getByTestId('onboard-skip')
      if (await skip.count()) {
        await page.getByTestId('onboard-part-bass').click().catch(() => {})
        await skip.click()
      } else {
        await page.getByTestId('onboard-part-bass').click().catch(() => {})
        await page.getByTestId('onboard-part-next').click().catch(() => {})
        await page.getByTestId('onboard-mic-next').click().catch(() => {})
        await page.getByTestId('onboard-finish').click().catch(() => {})
      }
    }
    await page.getByTestId('home-view').waitFor({ timeout: 15_000 }).catch(() => {})
    await shot(page, 'sheet-17-fresh-guest-home.png')
    if (await page.getByTestId('sing-from-score').count()) {
      await page.getByTestId('sing-from-score').click()
      await shot(page, 'sheet-18-fresh-guest-upload.png')
    }
  })

  // Toast-free seeded run (home after sheet card visible, no share toast)
  await withViewport(browser, { width: 1280, height: 900 }, 'toastfree', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    const toast = await page.locator('.toast-stack .toast').count()
    console.log('toast count', toast)
    await shot(page, 'sheet-19-toast-free-seeded.png')
  })
} finally {
  await browser.close()
}

const hard = consoleErrors.filter(
  (e) =>
    !/favicon|Download the React DevTools|net::ERR_FAILED|Failed to load resource/i.test(e) &&
    !/ocr|onnx|wasm.*memory/i.test(e),
)
console.log('console errors', consoleErrors.length, 'hard', hard.length)
if (hard.length) {
  console.log(hard.slice(0, 20).join('\n'))
}
console.log('DONE')
