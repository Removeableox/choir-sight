/**
 * WebKit / iPhone profile proofs — blank-staff regression + HUD row.
 * Fails if staff SVG has no clef or notehead (Caleb iOS Safari bug).
 */
import { webkit, devices } from 'playwright'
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
    preferredPart: 'bass',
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
    partsPlayed: ['bass'],
    cleanRuns: 0,
    octaveCleanRuns: 0,
    ...extra,
  }
}

async function shot(page, name) {
  const path = join(out, name)
  await page.screenshot({ path, fullPage: true, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
}

async function assertStaff(page, label) {
  await page.waitForFunction(
    () => {
      const host = document.querySelector('[data-testid="staff-host"]')
      if (!host) return false
      const clef = host.querySelector('.vf-clef')
      const head = host.querySelector('.vf-notehead')
      const stave = host.querySelector('.vf-stave')
      return !!(clef && head && stave)
    },
    { timeout: 12_000 },
  )
  const info = await page.evaluate(() => {
    const host = document.querySelector('[data-testid="staff-host"]')
    const meta = document.querySelector('.staff-meta')
    const stage = document.querySelector('[data-testid="staff-panel"]')
    const mb = meta?.getBoundingClientRect()
    const sb = stage?.getBoundingClientRect()
    const centered =
      mb && sb
        ? Math.abs(mb.y - sb.y - (sb.height / 2 - mb.height / 2)) < 40
        : false
    return {
      clef: !!host?.querySelector('.vf-clef'),
      notehead: !!host?.querySelector('.vf-notehead'),
      stave: !!host?.querySelector('.vf-stave'),
      svg: !!host?.querySelector('svg'),
      htmlLen: host?.innerHTML?.length ?? 0,
      metaCentered: centered,
      meta: meta?.textContent?.trim() ?? '',
    }
  })
  console.log(label, 'staff', info)
  if (!info.clef || !info.notehead || !info.stave || !info.svg) {
    throw new Error(`${label}: staff missing clef/notehead/stave (${JSON.stringify(info)})`)
  }
  if (info.htmlLen < 200) {
    throw new Error(`${label}: staff SVG too empty (${info.htmlLen})`)
  }
  if (info.metaCentered) {
    throw new Error(`${label}: staff-meta looks vertically centered (blank-card symptom)`)
  }
}

async function assertHudOneRow(page, label) {
  const hud = await page.evaluate(() => {
    const row = document.querySelector('.hud-icons')
    if (!row) return { ok: false, reason: 'no hud-icons' }
    const kids = [...row.children].map((c) => {
      const r = c.getBoundingClientRect()
      return {
        label: c.getAttribute('aria-label') || c.getAttribute('data-testid') || '',
        y: Math.round(r.y),
      }
    })
    const settings = kids.find((k) => /settings/i.test(k.label))
    const home = kids.find((k) => /home/i.test(k.label))
    if (!settings || !home) return { ok: false, reason: 'missing buttons', kids }
    if (Math.abs(settings.y - home.y) > 8) {
      return { ok: false, reason: 'settings wrapped alone', kids }
    }
    return { ok: true, kids }
  })
  console.log(label, 'hud', hud)
  if (!hud.ok) throw new Error(`${label}: HUD not one tidy row — ${hud.reason}`)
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

const browser = await webkit.launch({ headless: true })
const iPhone = devices['iPhone 13']

try {
  // —— Hung fonts.load must still paint (Caleb iOS blank-card regression) ——
  {
    const context = await browser.newContext({ ...iPhone })
    const page = await context.newPage()
    page.on('pageerror', (e) => consoleErrors.push(`hang: ${e.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`hang console: ${msg.text()}`)
    })
    await page.addInitScript(() => {
      localStorage.clear()
      const origLoad = document.fonts.load.bind(document.fonts)
      // Simulate WKWebView leaving fonts.load pending forever.
      document.fonts.load = (...args) => {
        if (/Bravura|Academico/i.test(String(args[0] ?? ''))) {
          return new Promise(() => {})
        }
        return origLoad(...args)
      }
    })
    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
    await finishOnboarding(page)
    await page.getByTestId('free-practice').click()
    await page.getByTestId('play-view').waitFor()
    await assertStaff(page, 'webkit-hung-fonts')
    await assertHudOneRow(page, 'webkit-hung-fonts')
    await shot(page, 'webkit-00-hung-fonts-still-draws.png')
    await context.close()
  }

  // —— Fresh guest Free Practice ——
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
    await page.getByTestId('free-practice').click()
    await page.getByTestId('play-view').waitFor()
    await assertStaff(page, 'webkit-free-guest')
    await assertHudOneRow(page, 'webkit-free-guest')
    await shot(page, 'webkit-01-free-idle.png')

    const before = await page.locator('[data-testid="staff-panel"]').boundingBox()
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    await page.waitForTimeout(500)
    const after = await page.locator('[data-testid="staff-panel"]').boundingBox()
    if (before && after) {
      const dy = Math.abs(after.y - before.y)
      const dh = Math.abs(after.height - before.height)
      console.log('webkit mic staff jump', { dy, dh })
      if (dy > 8 || dh > 24) throw new Error(`webkit staff jumped on mic dy=${dy} dh=${dh}`)
    }
    await assertStaff(page, 'webkit-free-mic')
    await shot(page, 'webkit-02-free-mic.png')
    await context.close()
  }

  // —— Seeded LVL4: Free, Daily, Steps & jumps, Sing from a score ——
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

    await page.getByTestId('free-practice').click()
    await page.getByTestId('play-view').waitFor()
    await assertStaff(page, 'webkit-free-seeded')
    await assertHudOneRow(page, 'webkit-free-seeded')
    await shot(page, 'webkit-03-free-seeded-idle.png')
    await page.getByRole('button', { name: /^Home$/i }).click()
    await page.getByTestId('home-view').waitFor()

    await page.getByTestId('daily-run').click()
    await page.getByTestId('play-view').waitFor()
    await assertStaff(page, 'webkit-daily')
    await shot(page, 'webkit-04-daily.png')
    await page.getByRole('button', { name: /^Home$/i }).click()
    await page.getByTestId('home-view').waitFor()

    await page.getByTestId('steps-jumps').click()
    await page.getByTestId('play-view').waitFor()
    await assertStaff(page, 'webkit-lines')
    await shot(page, 'webkit-05-steps-jumps.png')
    await page.getByRole('button', { name: /^Home$/i }).click()
    await page.getByTestId('home-view').waitFor()

    await page.getByTestId('sing-from-score').click()
    await page.getByTestId('sheet-score-view').waitFor({ timeout: 15_000 })
    const samplePath = join(__dirname, '..', 'public', 'samples', 'satb-clean.png')
    await page.getByTestId('sheet-file-input').setInputFiles(samplePath)
    await page.waitForFunction(
      () =>
        document.querySelector('[data-testid="sheet-ready"]') ||
        document.querySelector('[data-testid="sheet-reject"]'),
      { timeout: 180_000 },
    )
    if ((await page.getByTestId('sheet-ready').count()) === 0) {
      await shot(page, 'webkit-06-sing-from-score-reject.png')
      throw new Error('webkit sheet sample rejected — cannot enter practice')
    }
    await page.getByTestId('sheet-start').click()
    await page.getByTestId('play-view').waitFor({ timeout: 20_000 })
    await assertStaff(page, 'webkit-sheet-play')
    await shot(page, 'webkit-06-sing-from-score-practice.png')
    await context.close()
  }
} finally {
  await browser.close()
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
console.log('WEBKIT DONE')
