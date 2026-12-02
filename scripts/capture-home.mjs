/**
 * Phone home polish captures — WebKit iPhone + desktop.
 * Asserts Start Daily is above the simulated Safari toolbar band.
 */
import { webkit, chromium, devices } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43148'
const PREFIX = process.env.HOME_SHOT_PREFIX || 'home'
const consoleErrors = []

/** iOS Safari floating toolbar + home indicator — keep CTAs above this band. */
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
    achievements: {},
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 1,
    lastDailyDate: today,
    todayBestScore: 225,
    todayBestStars: 2,
    totalLocks: 40,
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
    dailyGoalMinutes: 15,
    practiceByDay: { [today]: 0 },
    practiceMsAllTime: 120_000,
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
  const file = `${PREFIX}-${name}.png`
  const path = join(out, file)
  await page.screenshot({ path, fullPage, scale: 'css' })
  copyFileSync(path, join(art, file))
  console.log('saved', file)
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

async function assertPhoneHomeLayout(page, label) {
  const info = await page.evaluate((toolbarBand) => {
    const vh = window.innerHeight
    const daily = document.querySelector('[data-testid="daily-run"]')
    const gallery = document.querySelector('[data-testid="home-gallery"]')
    const hero = document.querySelector('.home-hero')
    const feature = document.querySelector('[data-testid="daily-feature"]')
    const meta = document.querySelector('.daily-meta')
    const phoneSub = document.querySelector('.home-sub-phone')
    const fullSub = document.querySelector('.home-sub-full')
    const db = daily?.getBoundingClientRect()
    const gb = gallery?.getBoundingClientRect()
    const hb = hero?.getBoundingClientRect()
    const fb = feature?.getBoundingClientRect()
    const mb = meta?.getBoundingClientRect()
    const safeBottom = vh - toolbarBand
    const phoneSubStyle = phoneSub ? getComputedStyle(phoneSub) : null
    const fullSubStyle = fullSub ? getComputedStyle(fullSub) : null
    const phoneSubVisible = phoneSubStyle?.display !== 'none'
    const tagline = (phoneSubVisible ? phoneSub?.textContent : fullSub?.textContent)?.trim() ?? ''
    const clamped =
      phoneSubVisible && phoneSub
        ? phoneSub.scrollHeight > phoneSub.clientHeight + 2
        : false
    return {
      vh,
      safeBottom,
      heroH: hb ? Math.round(hb.height) : null,
      dailyBottom: db ? Math.round(db.bottom) : null,
      dailyVisible: db ? db.top < safeBottom && db.bottom > 0 : false,
      dailyAboveToolbar: db ? db.bottom <= safeBottom + 4 : false,
      galleryTop: gb ? Math.round(gb.top) : null,
      galleryPeek: gb ? gb.top < vh - 20 : false,
      featureH: fb ? Math.round(fb.height) : null,
      metaH: mb ? Math.round(mb.height) : null,
      metaWrapLines: mb ? Math.round(mb.height / 18) : null,
      tagline,
      taglineEndsEllipsis: /\.\.\.|…\s*$/.test(tagline),
      taglineClamped: clamped,
      phoneSubVisible,
    }
  }, SAFARI_TOOLBAR_BAND)
  console.log(label, 'layout', info)
  if (!info.dailyVisible || !info.dailyAboveToolbar) {
    throw new Error(
      `${label}: Start Daily not safely above Safari toolbar band (${JSON.stringify(info)})`,
    )
  }
  if (info.heroH != null && info.heroH > 280) {
    throw new Error(`${label}: hero still too tall (${info.heroH}px)`)
  }
  if (!info.galleryPeek) {
    throw new Error(`${label}: gallery should peek on first screen (${JSON.stringify(info)})`)
  }
  if (!info.phoneSubVisible) {
    throw new Error(`${label}: phone tagline should be visible`)
  }
  if (info.taglineEndsEllipsis || info.taglineClamped || /daily runs,\s*$/i.test(info.tagline)) {
    throw new Error(`${label}: phone tagline truncated (${JSON.stringify(info.tagline)})`)
  }
  if (!/\.\s*$/.test(info.tagline) && !/[.!?]$/.test(info.tagline.trim())) {
    throw new Error(`${label}: phone tagline should be a complete sentence (${info.tagline})`)
  }
  return info
}

async function assertSettingsMetaVisible(page, label) {
  const card = page.getByTestId('open-settings-home')
  await card.scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="open-settings-home"] .gallery-card-meta')
      ?.scrollIntoView({ block: 'center', behavior: 'instant' })
  })
  await page.waitForTimeout(150)
  const info = await page.evaluate(() => {
    const cardEl = document.querySelector('[data-testid="open-settings-home"]')
    const meta = cardEl?.querySelector('.gallery-card-meta')
    const r = meta?.getBoundingClientRect()
    return {
      text: meta?.textContent?.trim() ?? '',
      inView: !!(r && r.top >= 0 && r.bottom <= window.innerHeight),
      top: r ? Math.round(r.top) : null,
      bottom: r ? Math.round(r.bottom) : null,
      vh: window.innerHeight,
    }
  })
  console.log(label, 'settings-meta', info)
  if (!/\d+\s*min goal/i.test(info.text)) {
    throw new Error(`${label}: Settings meta missing goal text (${info.text})`)
  }
  if (!info.inView) {
    throw new Error(`${label}: Settings meta not in viewport (${JSON.stringify(info)})`)
  }
}

const browser = await webkit.launch({ headless: true })
const iPhone = devices['iPhone 13']

try {
  // —— Seeded LVL4 first screen ——
  {
    const context = await browser.newContext({ ...iPhone })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`seeded: ${e.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`seeded console: ${msg.text()}`)
    })
    await page.addInitScript((payload) => {
      localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
    }, progressPayload())
    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
    await page.getByTestId('home-view').waitFor()
    await page.waitForTimeout(400)
    await assertPhoneHomeLayout(page, 'seeded-first')
    await shot(page, '01-phone-seeded-first')
    await assertSettingsMetaVisible(page, 'seeded-gallery')
    await shot(page, '02-phone-seeded-gallery')
    await page.locator('[data-testid="level-map"]').evaluate((el) => {
      el.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
    await page.waitForTimeout(250)
    await shot(page, '03-phone-seeded-campaign')
    await context.close()
  }

  // —— Fresh guest first screen ——
  {
    const context = await browser.newContext({ ...iPhone })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`guest: ${e.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`guest console: ${msg.text()}`)
    })
    await page.addInitScript(() => localStorage.clear())
    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
    await finishOnboarding(page)
    await page.waitForTimeout(400)
    await assertPhoneHomeLayout(page, 'guest-first')
    await shot(page, '04-phone-guest-first')
    await assertSettingsMetaVisible(page, 'guest-gallery')
    await shot(page, '05-phone-guest-gallery')
    await context.close()
  }
} finally {
  await browser.close()
}

const chrome = await chromium.launch({ headless: true })
try {
  const context = await chrome.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => consoleErrors.push(`desk: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`desk console: ${msg.text()}`)
  })
  await page.addInitScript((payload) => {
    localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
  }, progressPayload())
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
  await page.getByTestId('home-view').waitFor()
  await shot(page, '06-desktop-home', { fullPage: true })
  await context.close()
} finally {
  await chrome.close()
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
console.log('HOME CAPTURE DONE')
