/**
 * Visual capture for Sing from a score — desktop + phone, real OMR samples.
 */
import { chromium } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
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
const scannerLog = []

/** America/Toronto YYYY-MM-DD — matches appDateKey. */
function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/** Seeded guest: LVL 3 / 2 levels cleared — only 1–3 unlocked (Unlock All OFF). */
function progressPayload(part = 'bass', extra = {}) {
  const today = todayKey()
  const dayMs = 145_000
  return {
    xp: 250,
    level: 3,
    rankId: 'clef',
    unlockedLevels: [1, 2, 3],
    levelStars: { 1: 3, 2: 2 },
    achievements: {},
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 2,
    lastDailyDate: today,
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
    practiceByDay: { [today]: dayMs },
    practiceMsAllTime: 145_000,
    lastSessionPracticeMs: 45_000,
    goalStreakNoticeSeen: true,
    longestGoalStreak: 2,
    practiceByCategory: {
      daily: 40_000,
      campaign: 30_000,
      free: 20_000,
      weakspots: 10_000,
      sheet: 45_000,
      other: 0,
    },
    practiceCategoryByDay: {
      [today]: {
        daily: 40_000,
        campaign: 30_000,
        free: 20_000,
        weakspots: 10_000,
        sheet: 45_000,
        other: 0,
      },
    },
    bestCombo: 3,
    partsPlayed: ['bass'],
    cleanRuns: 1,
    octaveCleanRuns: 1,
    ...extra,
  }
}

async function shot(page, name) {
  const path = join(out, name)
  await page.screenshot({ path, fullPage: true, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
}

async function seed(page, part = 'bass', extra = {}) {
  await page.addInitScript((payload) => {
    localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
    // Drop stale score accepts so gallery digests always use the frozen line.
    try {
      indexedDB.deleteDatabase('choir-sight-score-v1')
    } catch {
      /* ignore */
    }
  }, progressPayload(part, extra))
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

async function noteOutcome(page, sample) {
  const ready = (await page.getByTestId('sheet-ready').count()) > 0
  const title = ready
    ? ((await page.getByTestId('sheet-title').textContent()) || '').trim()
    : ''
  const parts = ready
    ? ((await page.getByTestId('sheet-parts-list').textContent()) || '').trim()
    : ''
  const msg = !ready
    ? ((await page.getByTestId('sheet-reject-message').textContent()) || '').trim()
    : ''
  const line = ready
    ? `ACCEPT ${sample}: title="${title}" parts="${parts}"`
    : `REJECT ${sample}: ${msg}`
  scannerLog.push(line)
  console.log(line)
  return ready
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
  // —— Seeded home + upload + ready + note practice (desktop) ——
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
    if (!(await noteOutcome(page, 'satb-clean.png'))) {
      throw new Error('satb-clean was rejected — scanner too strict or models missing')
    }
    const readyTitle = ((await page.getByTestId('sheet-title').textContent()) || '').trim()
    console.log('straight-on ready title', readyTitle)
    if (/^©/.test(readyTitle)) {
      throw new Error(`straight-on title still has leading ©: "${readyTitle}"`)
    }
    if (!/^O Come/i.test(readyTitle) && !/faithful|adeste/i.test(readyTitle)) {
      throw new Error(`ready title should be O Come…, got "${readyTitle}"`)
    }
    await shot(page, 'sheet-04-ready-parts-desktop.png')

    await page.getByTestId('sheet-mode-melody').click()
    await shot(page, 'sheet-05-mode-melody-desktop.png')
    await page.getByTestId('sheet-mode-note').click()
    await shot(page, 'sheet-06-ready-whole-only-desktop.png')

    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(600)
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    const hudProgress = ((await page.getByTestId('round-progress').textContent()) || '').trim()
    const hudTitle = ((await page.getByTestId('hud-sheet-title').textContent()) || '').trim()
    const hudMode = ((await page.getByTestId('hud-sheet-mode').textContent()) || '').trim()
    const staffMeta = ((await page.locator('.staff-meta').textContent()) || '').trim()
    const deskMidi = await page.evaluate(() => window.__choirSightDemo?.currentMidi?.() ?? null)
    console.log('note-practice HUD', { hudProgress, hudTitle, hudMode, staffMeta, deskMidi })
    if (!/^NOTE\b/i.test(hudProgress) || /\bCARD\b/i.test(hudProgress)) {
      throw new Error(`sheet HUD should say NOTE not CARD, got "${hudProgress}"`)
    }
    if (!/note practice/i.test(hudMode) || /^score$/i.test(hudMode)) {
      throw new Error(`sheet HUD mode should be Note practice, not SCORE, got "${hudMode}"`)
    }
    if (!hudTitle || /clef reader/i.test(hudTitle)) {
      throw new Error(`sheet HUD should show piece title, got "${hudTitle}"`)
    }
    if (/\bSCORE\b/i.test(staffMeta)) {
      throw new Error(`staff meta must not prefix with SCORE, got "${staffMeta}"`)
    }
    // Frozen gallery line for satb-clean Bass Note 1 is G2 (midi 43).
    if (deskMidi !== 43) {
      throw new Error(`Bass Note 1 must be G2 (43) for satb-clean, got ${deskMidi}`)
    }
    await shot(page, 'sheet-07-note-practice-desktop.png')

    await page.evaluate(() => {
      window.__choirSightDemo?.scoreLock?.({ lockMs: 900, pauseAdvance: false })
    })
    await page.waitForTimeout(900)
    await shot(page, 'sheet-08-note-locked-desktop.png')
  })

  // Desk + phone + re-upload of the same file in one browser context (shared cache)
  await withViewport(browser, { width: 1280, height: 900 }, 'note-pair', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-clean.png')
    await waitReadyOrReject(page)
    if (!(await page.getByTestId('sheet-ready').count())) {
      throw new Error('satb-clean required for matching note-pair shots')
    }
    await page.getByTestId('sheet-mode-note').click()
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(500)
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    const deskMidi = await page.evaluate(() => window.__choirSightDemo?.currentMidi?.() ?? null)
    const staffMeta = ((await page.locator('.staff-meta').textContent()) || '').trim()
    if (/\bSCORE\b/i.test(staffMeta)) {
      throw new Error(`note-pair staff meta must not say SCORE, got "${staffMeta}"`)
    }
    await shot(page, 'sheet-07-note-practice-desktop.png')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(400)
    const phoneMidi = await page.evaluate(() => window.__choirSightDemo?.currentMidi?.() ?? null)
    console.log('matching note-pair MIDI', { deskMidi, phoneMidi })
    if (deskMidi == null || phoneMidi == null || deskMidi !== phoneMidi) {
      throw new Error(`matching pair MIDI mismatch desk=${deskMidi} phone=${phoneMidi}`)
    }
    if (deskMidi !== 43) {
      throw new Error(`matching pair Bass Note 1 must be G2 (43), got ${deskMidi}`)
    }
    await shot(page, 'sheet-16-note-practice-phone.png')

    // Re-upload the same bytes in this session — must reuse the cached stable line.
    await page.getByTestId('game-hud').getByTitle('Home').click().catch(() => {})
    // Prefer explicit home if icon title differs
    if ((await page.getByTestId('home-view').count()) === 0) {
      await page.evaluate(() => {
        window.__choirSightGame?.goHome?.()
      })
    }
    await page.getByTestId('home-view').waitFor({ timeout: 10_000 })
    await page.getByTestId('sing-from-score').click()
    await page.getByTestId('sheet-upload').waitFor()
    await uploadSample(page, 'satb-clean.png')
    await waitReadyOrReject(page)
    if (!(await page.getByTestId('sheet-ready').count())) {
      throw new Error('satb-clean re-upload must accept')
    }
    await page.getByTestId('sheet-mode-note').click()
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.waitForTimeout(500)
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    const rerunMidi = await page.evaluate(() => window.__choirSightDemo?.currentMidi?.() ?? null)
    console.log('re-upload Note 1 MIDI', { deskMidi, rerunMidi })
    if (rerunMidi == null || rerunMidi !== deskMidi) {
      throw new Error(`re-upload Note 1 must match first accept: first=${deskMidi} rerun=${rerunMidi}`)
    }
    await shot(page, 'sheet-16b-note-practice-phone-rerun.png')
  })

  // Sections on a long page (First half / Second half)
  await withViewport(browser, { width: 1280, height: 900 }, 'sections', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-long.png')
    await waitReadyOrReject(page)
    if (!(await noteOutcome(page, 'satb-long.png'))) {
      throw new Error('satb-long was rejected — need a page long enough for section chips')
    }
    const hasHalf = (await page.getByTestId('sheet-section-first-half').count()) > 0
    if (!hasHalf) {
      console.log('WARN: satb-long accepted but no First half chip — measure/event thresholds')
    } else {
      await page.getByTestId('sheet-section-first-half').click()
    }
    await shot(page, 'sheet-06-sections-desktop.png')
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
    await noteOutcome(page, 'not-score.png')
    const nmHeading = ((await page.getByTestId('sheet-reject-heading').textContent()) || '').trim()
    if (/clearer page/i.test(nmHeading)) {
      throw new Error(`non-music reject must not say clearer page, got "${nmHeading}"`)
    }
    await shot(page, 'sheet-09-reject-desktop.png')
  })

  // Angled photo — must reject unconfident counts (not show © / wrong note totals)
  await withViewport(browser, { width: 1280, height: 900 }, 'angled', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-angled.png')
    await waitReadyOrReject(page)
    const ok = await noteOutcome(page, 'satb-angled.png')
    if (ok) {
      throw new Error('angled page must be rejected when the read is unstable')
    }
    const heading = ((await page.getByTestId('sheet-reject-heading').textContent()) || '').trim()
    console.log('angled reject heading', heading)
    if (/clearer page/i.test(heading)) {
      throw new Error(`angled reject must not say clearer page, got "${heading}"`)
    }
    await shot(page, 'sheet-10-angled-reject-desktop.png')
  })

  // Real published SATB: Adeste + Genevan + Bach O Haupt
  await withViewport(browser, { width: 1280, height: 900 }, 'adeste', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'adeste.png')
    await waitReadyOrReject(page)
    const ok = await noteOutcome(page, 'adeste.png (Wikimedia Adeste Fideles)')
    if (!ok) throw new Error('Adeste Fideles real SATB hymn must accept')
    const title = ((await page.getByTestId('sheet-title').textContent()) || '').trim()
    if (/^©/.test(title)) throw new Error(`Adeste title still has ©: "${title}"`)
    await shot(page, 'sheet-10b-real-adeste-ready-desktop.png')
  })

  await withViewport(browser, { width: 1280, height: 900 }, 'genevan', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'genevan.png')
    await waitReadyOrReject(page)
    const ok = await noteOutcome(page, 'genevan.png (Four-voice Genevan psalter)')
    if (!ok) throw new Error('Genevan four-voice sample must accept')
    await shot(page, 'sheet-10d-real-genevan-ready-desktop.png')
  })

  await withViewport(browser, { width: 1280, height: 900 }, 'ohaupt', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'o-haupt.png')
    await waitReadyOrReject(page)
    const ok = await noteOutcome(page, 'o-haupt.png (Bach O Haupt chorale)')
    if (!ok) {
      const heading = ((await page.getByTestId('sheet-reject-heading').textContent()) || '').trim()
      const tip = ((await page.getByTestId('sheet-reject-tip').textContent()) || '').trim()
      console.log('dense reject', heading, tip)
      if (/straighter angle|brighter light|hold the phone steady|hold the page square/i.test(`${heading} ${tip}`)) {
        throw new Error(`dense clear chorale must not blame the photo: "${heading}" / "${tip}"`)
      }
      if (!/crowd|dense/i.test(`${heading} ${tip}`)) {
        throw new Error(`dense chorale should say crowded/dense, got "${heading}" / "${tip}"`)
      }
    }
    await shot(page, ok ? 'sheet-10e-real-ohaupt-ready-desktop.png' : 'sheet-10e-real-ohaupt-reject-desktop.png')
  })

  // Piano grand-staff study must NOT invent choir parts
  await withViewport(browser, { width: 1280, height: 900 }, 'grand', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'grand-staff-real.png')
    await waitReadyOrReject(page)
    const ok = await noteOutcome(page, 'grand-staff-real.png (piano Grand Staff Study)')
    if (ok) throw new Error('piano Grand Staff Study must be rejected as not SATB')
    const heading = ((await page.getByTestId('sheet-reject-heading').textContent()) || '').trim()
    const tip = ((await page.getByTestId('sheet-reject-tip').textContent()) || '').trim()
    console.log('piano reject', heading, tip)
    if (/clearer page|hold the phone steady/i.test(`${heading} ${tip}`)) {
      throw new Error('piano reject must not blame camera shake / clearer photo')
    }
    await shot(page, 'sheet-10c-real-grandstaff-reject-desktop.png')
  })

  // Melody mid-run + sheet results (desktop)
  await withViewport(browser, { width: 1280, height: 900 }, 'melody', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-clean.png')
    await waitReadyOrReject(page)
    await page.getByTestId('sheet-mode-melody').click()
    // Leave distractor OFF so we do not show leftover choir chrome; piano still plays.
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    // Let several melody notes advance in time (~0.7–1s each).
    await page.waitForTimeout(4200)
    const meta = ((await page.locator('.staff-meta').textContent()) || '').trim()
    const melodyHud = ((await page.getByTestId('round-progress').textContent()) || '').trim()
    const melodyTitle = ((await page.getByTestId('hud-sheet-title').textContent()) || '').trim()
    const melodyMode = ((await page.getByTestId('hud-sheet-mode').textContent()) || '').trim()
    console.log('melody mid-run', { meta, melodyHud, melodyTitle, melodyMode })
    if (!/^MELODY\b/i.test(melodyHud) || /\bCARD\b/i.test(melodyHud)) {
      throw new Error(`melody HUD should say MELODY not CARD, got "${melodyHud}"`)
    }
    if (!/melody practice/i.test(melodyMode) || /^score$/i.test(melodyMode)) {
      throw new Error(`melody HUD mode should be Melody practice, got "${melodyMode}"`)
    }
    if (/\bSCORE\b/i.test(meta)) {
      throw new Error(`melody staff meta must not prefix with SCORE, got "${meta}"`)
    }
    await shot(page, 'sheet-11-melody-motion-desktop.png')

    await page.evaluate(() => {
      // Headline comes from setRunMeta at start (piece title when OCR found one).
      window.__choirSightGame?.simulateSheetResults?.({ cardCount: 12 })
    })
    await page.waitForTimeout(700)
    await page.getByTestId('results-view').waitFor({ timeout: 10_000 })
    const pipCount = await page.locator('[data-testid="results-pips"] .pip').count()
    const resultsTitle = await page.getByTestId('results-title').textContent()
    console.log('results title', resultsTitle, 'pips', pipCount)
    if (pipCount !== 12) throw new Error(`expected 12 result pips, got ${pipCount}`)
    if (!/o come|faithful|sing from a score|adeste/i.test(resultsTitle || '')) {
      throw new Error(`unexpected results title "${resultsTitle}"`)
    }
    if ((await page.getByTestId('results-level-map').count()) > 0) {
      throw new Error('Level Map must not appear on sheet results')
    }
    await shot(page, 'sheet-12-results-desktop.png')
  })

  // Stats after a score run (desktop) — Sing from a score in Where time went
  await withViewport(browser, { width: 1280, height: 900 }, 'stats-desk', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('open-stats').click()
    await page.getByTestId('stats-view').waitFor()
    const allTab = page.getByRole('button', { name: /^All$/i })
    if (await allTab.count()) await allTab.click()
    await page.waitForTimeout(400)
    const sheetCat = await page.getByTestId('stats-cat-sheet').count()
    console.log('stats sheet category rows', sheetCat)
    await shot(page, 'sheet-20-stats-sheet-category-desktop.png')
  })

  // —— Phone ——
  await withViewport(browser, { width: 390, height: 844 }, 'phone', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await shot(page, 'sheet-13-home-card-phone.png')

    await page.getByTestId('sing-from-score').click()
    await page.getByTestId('sheet-upload').waitFor()
    await shot(page, 'sheet-14-upload-phone.png')

    await uploadSample(page, 'satb-clean.png')
    await waitReadyOrReject(page)
    const phoneTitle = ((await page.getByTestId('sheet-title').textContent()) || '').trim()
    console.log('phone ready title', phoneTitle)
    if (!/o come|faithful|adeste/i.test(phoneTitle)) {
      throw new Error(`phone ready title should be the work name, got "${phoneTitle}"`)
    }
    await shot(page, 'sheet-15-ready-phone.png')

    // Note 1 re-upload proof is in note-rerun; phone home/ready already shot above.
  })

  // Phone reject
  await withViewport(browser, { width: 390, height: 844 }, 'phone-reject', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'not-score.png')
    await waitReadyOrReject(page)
    await shot(page, 'sheet-21-reject-phone.png')
  })

  // Phone sections (long page)
  await withViewport(browser, { width: 390, height: 844 }, 'phone-sections', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-long.png')
    await waitReadyOrReject(page)
    if ((await page.getByTestId('sheet-section-first-half').count()) > 0) {
      await page.getByTestId('sheet-section-first-half').click()
    }
    await shot(page, 'sheet-22-sections-phone.png')
  })

  // Phone melody mid-run + results
  await withViewport(browser, { width: 390, height: 844 }, 'phone-melody', async (page) => {
    await seed(page, 'bass')
    await openSheet(page)
    await uploadSample(page, 'satb-clean.png')
    await waitReadyOrReject(page)
    await page.getByTestId('sheet-mode-melody').click()
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor()
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    await page.waitForTimeout(4200)
    await shot(page, 'sheet-23-melody-motion-phone.png')

    await page.evaluate(() => {
      window.__choirSightGame?.simulateSheetResults?.({ cardCount: 12 })
    })
    await page.waitForTimeout(700)
    await page.getByTestId('results-view').waitFor({ timeout: 10_000 })
    await shot(page, 'sheet-24-results-phone.png')
  })

  // Phone stats
  await withViewport(browser, { width: 390, height: 844 }, 'stats-phone', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('open-stats').click()
    await page.getByTestId('stats-view').waitFor()
    const allTab = page.getByRole('button', { name: /^All$/i })
    if (await allTab.count()) await allTab.click()
    await page.waitForTimeout(400)
    await shot(page, 'sheet-25-stats-sheet-category-phone.png')
  })

  // Fresh guest — complete onboarding, then gallery home (not the welcome card)
  async function finishOnboarding(page) {
    await page.getByTestId('onboarding').waitFor({ timeout: 10_000 })
    // Welcome
    const getStarted = page.getByRole('button', { name: /get started/i })
    if (await getStarted.count()) await getStarted.click()
    // Part
    await page.getByTestId('onboard-part').waitFor({ timeout: 8_000 })
    await page.getByTestId('onboard-part-bass').click()
    await page.getByTestId('onboard-part-next').click()
    // Mic tip
    await page.getByTestId('onboard-mic').waitFor({ timeout: 8_000 })
    await page.getByTestId('onboard-mic-next').click()
    // Range card — skip measuring
    await page.getByTestId('onboard-card').waitFor({ timeout: 8_000 })
    const skip = page.getByTestId('onboard-skip')
    if (await skip.count()) await skip.click()
    else await page.getByTestId('onboard-finish').click()
    await page.getByTestId('home-view').waitFor({ timeout: 15_000 })
    await page.getByTestId('home-gallery').waitFor({ timeout: 8_000 })
  }

  await withViewport(browser, { width: 1280, height: 900 }, 'guest', async (page) => {
    await page.addInitScript(() => {
      localStorage.clear()
    })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await finishOnboarding(page)
    await page.waitForTimeout(400)
    const toast = await page.locator('.toast-stack .toast').count()
    console.log('fresh guest toast count', toast)
    await shot(page, 'sheet-17-fresh-guest-home.png')
    await page.getByTestId('sing-from-score').click()
    await page.getByTestId('sheet-upload').waitFor()
    await shot(page, 'sheet-18-fresh-guest-upload.png')
  })

  await withViewport(browser, { width: 390, height: 844 }, 'guest-phone', async (page) => {
    await page.addInitScript(() => {
      localStorage.clear()
    })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await finishOnboarding(page)
    await page.waitForTimeout(400)
    await shot(page, 'sheet-17b-fresh-guest-home-phone.png')
  })

  // Toast-free seeded home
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
    !/ocr|onnx|wasm.*memory|onnxruntime|WebAssembly|AbortError/i.test(e),
)
console.log('--- scanner ---')
for (const line of scannerLog) console.log(line)
console.log('console errors', consoleErrors.length, 'hard', hard.length)
if (hard.length) {
  console.log(hard.slice(0, 20).join('\n'))
}
console.log('DONE')
