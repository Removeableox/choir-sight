/**
 * Multi-page Sing-from-a-score captures + Fauré honesty check.
 */
import { chromium, webkit, devices } from 'playwright'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43148'
const consoleErrors = []
const report = []

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function progressPayload(part = 'bass') {
  const today = todayKey()
  return {
    xp: 450,
    level: 4,
    rankId: 'clef',
    unlockedLevels: [1, 2, 3, 4],
    levelStars: { 1: 3, 2: 2, 3: 1 },
    achievements: {},
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 1,
    lastDailyDate: today,
    todayBestScore: 0,
    todayBestStars: 0,
    totalLocks: 20,
    cleanLocks: 10,
    fastestLockMs: 800,
    distractorThreeStars: false,
    phraseCompletes: 1,
    keysPlayed: ['C'],
    dailyCompletes: 1,
    unlockAll: false,
    preferredPart: part,
    onboardingComplete: true,
    userRangeMinMidi: null,
    userRangeMaxMidi: null,
    dailyGoalMinutes: 10,
    practiceByDay: { [today]: 60_000 },
    practiceMsAllTime: 60_000,
    lastSessionPracticeMs: 0,
    goalStreakNoticeSeen: true,
    longestGoalStreak: 1,
    practiceByCategory: {},
    practiceCategoryByDay: {},
    bestCombo: 2,
    partsPlayed: [part],
    cleanRuns: 0,
    octaveCleanRuns: 0,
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
    try {
      indexedDB.deleteDatabase('choir-sight-score-v1')
    } catch {
      /* ignore */
    }
    window.__CHOIR_SCORE_PROBE__ = true
  }, progressPayload(part))
}

async function openSheet(page) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
  await page.getByTestId('sing-from-score').click()
  await page.getByTestId('sheet-score-view').waitFor()
}

async function waitReadyOrRejectOrPages(page, timeout = 240_000) {
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid="sheet-ready"]') ||
      document.querySelector('[data-testid="sheet-reject"]') ||
      document.querySelector('[data-testid="sheet-page-list"]'),
    null,
    { timeout },
  )
}

function midiLabel(m) {
  const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
  return `${names[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`
}

const browser = await chromium.launch({ headless: true })

try {
  // —— Desktop: multi-page compile with two gallery samples ——
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`mp: ${e.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`mp console: ${msg.text()}`)
    })
    await seed(page, 'bass')
    await openSheet(page)
    await shot(page, 'mp-01-desktop-add-pages.png')

    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/satb-clean.png'))
    await waitReadyOrRejectOrPages(page)
    // First page auto-ready
    await page.getByTestId('sheet-ready').waitFor({ timeout: 30_000 })
    await page.getByTestId('sheet-add-page-ready').click()
    await page.getByTestId('sheet-page-list').waitFor()
    await page.getByTestId('sheet-add-page').click()
    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/adeste.png'))
    await waitReadyOrRejectOrPages(page)
    await page.getByTestId('sheet-page-list').waitFor({ timeout: 240_000 })
    await shot(page, 'mp-02-desktop-page-list.png')

    const statuses = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid^="sheet-page-status-"]')].map((el) =>
        el.textContent?.trim(),
      ),
    )
    console.log('page statuses', statuses)
    await page.getByTestId('sheet-compile').click()
    await page.getByTestId('sheet-ready').waitFor()
    const title = ((await page.getByTestId('sheet-title').textContent()) || '').trim()
    console.log('compiled title', title)
    await shot(page, 'mp-03-desktop-compiled-ready.png')

    await page.getByTestId('sheet-mode-note').click()
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(500)
    await shot(page, 'mp-04-desktop-note-practice.png')
    await page.getByRole('button', { name: /^Home$/i }).click()
    await page.getByTestId('home-view').waitFor()

    await openSheet(page)
    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/satb-clean.png'))
    await page.getByTestId('sheet-ready').waitFor({ timeout: 240_000 })
    await page.getByTestId('sheet-add-page-ready').click()
    await page.getByTestId('sheet-add-page').click()
    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/adeste.png'))
    await page.getByTestId('sheet-page-list').waitFor({ timeout: 240_000 })
    await page.getByTestId('sheet-compile').click()
    await page.getByTestId('sheet-ready').waitFor()
    await page.getByTestId('sheet-mode-melody').click()
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(500)
    await shot(page, 'mp-05-desktop-melody-practice.png')
    await context.close()
  }

  // —— Reject non-score ——
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`rej: ${e.message}`))
    await seed(page, 'bass')
    await openSheet(page)
    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/not-score.png'))
    await page.getByTestId('sheet-reject').waitFor({ timeout: 240_000 })
    await shot(page, 'mp-06-desktop-reject.png')
    await context.close()
  }

  // —— Fauré three pages: honesty report ——
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`faure: ${e.message}`))
    await seed(page, 'bass')
    await openSheet(page)
    // Probe each Fauré page in a fresh sheet session (honest per-page outcome).
    for (const [i, file] of [
      'public/samples/faure/p3.jpg',
      'public/samples/faure/p4.jpg',
      'public/samples/faure/p5.jpg',
    ].entries()) {
      await openSheet(page)
      await page.getByTestId('sheet-file-input').setInputFiles(join(root, file))
      await waitReadyOrRejectOrPages(page)
      const probe = await page.evaluate(() => window.__choirSightScoreProbe ?? null)
      const entry = {
        page: `p${i + 3}`,
        ready: (await page.getByTestId('sheet-ready').count()) > 0,
        reject: (await page.getByTestId('sheet-reject').count()) > 0,
        list: (await page.getByTestId('sheet-page-list').count()) > 0,
        reason: probe?.reason ?? null,
        partNames: probe?.partNames ?? null,
        layout: probe?.score?.layout ?? null,
        bassFirst: (probe?.score?.byPart?.bass ?? [])
          .slice(0, 8)
          .map((n) => ({ measure: n.measure, midi: n.midi, name: midiLabel(n.midi) })),
        title: probe?.score?.title ?? null,
        rejectHeading: (await page.getByTestId('sheet-reject-heading').count())
          ? ((await page.getByTestId('sheet-reject-heading').textContent()) || '').trim()
          : null,
      }
      report.push(entry)
      console.log('FAURE', JSON.stringify(entry))
      await shot(page, `mp-faure-${entry.page}.png`)
      await page.getByTestId('home-view').click({ timeout: 1000 }).catch(() => {})
      await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    }

    // Multi-page Fauré: add p3 then p4 to show failed list + re-shoot.
    await openSheet(page)
    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/faure/p3.jpg'))
    await waitReadyOrRejectOrPages(page)
    if (await page.getByTestId('sheet-try-again').count()) {
      // Stay on reject for reshoot shot
      await shot(page, 'mp-08-desktop-faure-reject-reshoot.png')
      await page.getByTestId('sheet-try-again').click()
      // Cancel replace by navigating pages via adding after a known-good page
    }
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await openSheet(page)
    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/satb-clean.png'))
    await page.getByTestId('sheet-ready').waitFor({ timeout: 240_000 })
    await page.getByTestId('sheet-add-page-ready').click()
    await page.getByTestId('sheet-add-page').click()
    await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/faure/p4.jpg'))
    await waitReadyOrRejectOrPages(page)
    await page.getByTestId('sheet-page-list').waitFor({ timeout: 30_000 })
    await shot(page, 'mp-07-desktop-faure-pages.png')
    await context.close()
  }
} finally {
  await browser.close()
}

// —— WebKit iPhone: page list + ready + reject ——
const wk = await webkit.launch({ headless: true })
try {
  const context = await wk.newContext({ ...devices['iPhone 13'] })
  const page = await context.newPage()
  page.on('pageerror', (e) => consoleErrors.push(`wk: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`wk console: ${msg.text()}`)
  })
  await seed(page, 'bass')
  await openSheet(page)
  await shot(page, 'mp-09-phone-add-pages.png')
  await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/satb-clean.png'))
  await page.getByTestId('sheet-ready').waitFor({ timeout: 240_000 })
  await shot(page, 'mp-10-phone-compiled-ready.png')
  await page.getByTestId('sheet-add-page-ready').click()
  await page.getByTestId('sheet-page-list').waitFor()
  await page.getByTestId('sheet-add-page').click()
  await page.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/faure/p4.jpg'))
  await waitReadyOrRejectOrPages(page)
  await page.waitForTimeout(500)
  await shot(page, 'mp-11-phone-page-list-mixed.png')
  await context.close()

  const context2 = await wk.newContext({ ...devices['iPhone 13'] })
  const page2 = await context2.newPage()
  await seed(page2, 'bass')
  await openSheet(page2)
  await page2.getByTestId('sheet-file-input').setInputFiles(join(root, 'public/samples/not-score.png'))
  await page2.getByTestId('sheet-reject').waitFor({ timeout: 240_000 })
  await shot(page2, 'mp-12-phone-reject.png')
  await context2.close()
} finally {
  await wk.close()
}

writeFileSync(join(art, 'faure-multipage-report.json'), JSON.stringify(report, null, 2))
const hard = consoleErrors.filter(
  (e) =>
    !/favicon|Download the React DevTools|net::ERR_FAILED|Failed to load resource/i.test(e) &&
    !/ocr|onnx|wasm.*memory|onnxruntime|WebAssembly|AbortError|ModelError|ppocr/i.test(e),
)
console.log('console errors', consoleErrors.length, 'hard', hard.length)
if (hard.length) {
  console.log(hard.slice(0, 30).join('\n'))
  process.exitCode = 1
}
console.log('MULTIPAGE CAPTURE DONE')
