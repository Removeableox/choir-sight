/**
 * Phase 2 UX verification — WebKit iPhone + Chromium desktop, guest + seeded.
 * Writes after-shots under /opt/cursor/artifacts/ux-phase2/
 */
import { chromium, webkit, devices } from 'playwright'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43147'
const out = '/opt/cursor/artifacts/ux-phase2'
const tmp = '/tmp/ux-phase2'
mkdirSync(out, { recursive: true })
mkdirSync(tmp, { recursive: true })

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
    achievements: { bass_spot: true, first_lock: true, streak_3: true },
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 4,
    lastDailyDate: today,
    todayBestScore: 225,
    todayBestStars: 2,
    totalLocks: 48,
    cleanLocks: 30,
    fastestLockMs: 640,
    distractorThreeStars: true,
    phraseCompletes: 6,
    keysPlayed: ['C', 'G', 'F'],
    dailyCompletes: 4,
    unlockAll: false,
    preferredPart: 'bass',
    onboardingComplete: true,
    userRangeMinMidi: null,
    userRangeMaxMidi: null,
    dailyGoalMinutes: 10,
    practiceByDay: { [today]: 12 * 60_000 },
    practiceMsAllTime: 90 * 60_000,
    lastSessionPracticeMs: 4 * 60_000,
    goalStreakNoticeSeen: true,
    longestGoalStreak: 4,
    practiceByCategory: {},
    practiceCategoryByDay: {},
    bestCombo: 5,
    partsPlayed: ['bass'],
    cleanRuns: 2,
    octaveCleanRuns: 3,
    ...extra,
  }
}

function guestProgress() {
  return {
    ...progressPayload({
      xp: 0,
      level: 1,
      totalLocks: 2,
      cleanLocks: 1,
      unlockedLevels: [1],
      achievements: {},
      preferredPart: 'soprano',
    }),
  }
}

async function finishOnboarding(page) {
  if ((await page.getByTestId('onboarding').count()) === 0) return
  const skip = page.getByTestId('onboard-proof-skip')
  if (await skip.count()) {
    await skip.click()
    return
  }
  // Older path fallbacks
  for (const id of ['onboard-part-next', 'onboard-mic-next', 'onboard-finish', 'onboard-skip']) {
    const btn = page.getByTestId(id)
    if (await btn.count()) await btn.click().catch(() => {})
  }
  // Walk through if still open
  for (let i = 0; i < 8; i++) {
    if ((await page.getByTestId('onboarding').count()) === 0) break
    const primary = page.locator('.onboard-actions .btn-game.primary').first()
    if (await primary.count()) await primary.click().catch(() => {})
    else break
    await page.waitForTimeout(200)
  }
}

async function shot(page, name) {
  const path = join(tmp, name)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(out, name))
  console.log('shot', name)
  return path
}

async function assertEnableInView(page, label) {
  const mic = page.getByTestId('enable-mic')
  await mic.waitFor({ timeout: 10_000 })
  const box = await mic.boundingBox()
  const vp = page.viewportSize()
  if (!box || !vp) throw new Error(`${label}: no mic box`)
  const bottom = box.y + box.height
  if (box.y < 0 || bottom > vp.height + 2) {
    throw new Error(`${label}: Enable not in first viewport y=${box.y} bottom=${bottom} vh=${vp.height}`)
  }
  console.log(label, 'enable in view', { y: box.y, bottom, vh: vp.height })
}

async function assertHudOneRow(page, label) {
  const icons = page.locator('.hud-icons')
  const kids = await icons.locator('button').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), label: el.getAttribute('aria-label') }
    }),
  )
  const settings = kids.find((k) => /settings/i.test(k.label || ''))
  const home = kids.find((k) => /home/i.test(k.label || ''))
  if (!settings || !home) throw new Error(`${label}: missing hud buttons`)
  if (Math.abs(settings.y - home.y) > 8) throw new Error(`${label}: settings wrapped`)
  for (const k of kids) {
    if (k.w < 44 || k.h < 44) {
      // part pill may be wider; icon buttons must be ≥44
      if (/home|map|troph|mute|settings/i.test(k.label || '') && (k.w < 44 || k.h < 44)) {
        throw new Error(`${label}: ${k.label} under 44 (${k.w}x${k.h})`)
      }
    }
  }
  console.log(label, 'hud ok', kids.length)
}

async function runPhone(browser, name, progress) {
  const iPhone = devices['iPhone 13']
  const context = await browser.newContext({ ...iPhone })
  const page = await context.newPage()
  await page.addInitScript((payload) => {
    localStorage.clear()
    if (payload) localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
  }, progress)
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
  if (!progress?.onboardingComplete || (progress.totalLocks ?? 0) < 3) {
    await finishOnboarding(page)
  }
  await page.getByTestId('home-view').waitFor({ timeout: 20_000 })

  // Campaign L1 blurb readable
  const l1 = page.locator('.level-tile').first()
  if (await l1.count()) {
    await shot(page, `${name}-00-home-campaign.png`)
    const blurb = await l1.locator('p').textContent()
    if (blurb && /comfortable core…|…$/.test(blurb.trim())) {
      throw new Error(`${name}: L1 blurb still ellipsizes: ${blurb}`)
    }
  }

  // Weak spots gate for low locks
  if ((progress?.totalLocks ?? 0) < 8) {
    await page.getByTestId('weak-spots').click()
    await page.getByTestId('weak-spots-empty').waitFor({ timeout: 5_000 })
    await shot(page, `${name}-10-weak-empty.png`)
    await page.getByTestId('weak-empty-free').click()
  } else {
    await page.getByTestId('free-practice').click()
  }
  await page.getByTestId('play-view').waitFor()
  await assertHudOneRow(page, `${name}-hud`)
  await assertEnableInView(page, `${name}-enable-no-toast`)
  await shot(page, `${name}-20-free-idle.png`)

  // Compact trophy toast — Enable must stay in the first viewport
  await page.waitForFunction(
    () =>
      typeof window.__choirSightForceTrophy === 'function' ||
      typeof window.__choirSightDemo?.forceTrophy === 'function',
    { timeout: 5_000 },
  )
  await page.evaluate(() => {
    const fn = window.__choirSightForceTrophy || window.__choirSightDemo?.forceTrophy
    fn?.('first_lock', { immediate: true })
  })
  await page.waitForSelector('.toast-stack--play-slot .toast', { timeout: 5_000 })
  await assertEnableInView(page, `${name}-enable-with-toast`)
  await shot(page, `${name}-21-free-with-toast.png`)

  // Staff stable on mic enable
  const before = await page.locator('[data-testid="staff-panel"]').boundingBox()
  await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
  await page.waitForTimeout(400)
  const after = await page.locator('[data-testid="staff-panel"]').boundingBox()
  if (before && after) {
    const dy = Math.abs(after.y - before.y)
    const dh = Math.abs(after.height - before.height)
    if (dy > 8 || dh > 24) throw new Error(`${name}: staff jumped dy=${dy} dh=${dh}`)
  }
  await shot(page, `${name}-22-mic-on.png`)

  // Octave high fixture
  await page.evaluate(() => window.__choirSightDemo?.setPitch?.('octaveHigh'))
  await page.waitForTimeout(300)
  const guard = page.getByTestId('octave-guard')
  await guard.waitFor({ timeout: 5_000 })
  const gText = (await guard.textContent()) || ''
  if (!/too high|drop an octave/i.test(gText)) throw new Error(`${name}: bad octave banner: ${gText}`)
  await shot(page, `${name}-30-octave-high.png`)

  // Steps & jumps readable
  await page.getByRole('button', { name: /^Home$/i }).click()
  await page.getByTestId('home-view').waitFor()
  await page.getByTestId('steps-jumps').click()
  await page.getByTestId('play-view').waitFor()
  await page.waitForTimeout(400)
  const motion = page.getByTestId('line-motion-label')
  if (await motion.count()) {
    const color = await motion.evaluate((el) => getComputedStyle(el).color)
    await shot(page, `${name}-40-steps-jumps.png`)
    console.log(name, 'motion color', color, await motion.textContent())
  } else {
    await shot(page, `${name}-40-steps-jumps.png`)
  }

  // Mic denied steps above fold
  await page.evaluate(() => window.__choirSightDemo?.simulateMicDenied?.())
  await page.getByTestId('mic-denied').waitFor()
  await page.getByTestId('mic-denied-steps').waitFor()
  const stepsBox = await page.getByTestId('mic-denied-steps').boundingBox()
  const vp = page.viewportSize()
  if (stepsBox && vp && stepsBox.y > vp.height - 20) {
    throw new Error(`${name}: mic denied steps below fold`)
  }
  await shot(page, `${name}-50-mic-denied.png`)

  await context.close()
}

async function runDesktop(browser, name, progress) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.addInitScript((payload) => {
    localStorage.clear()
    if (payload) localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
  }, progress)
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
  if (!progress?.onboardingComplete || (progress.totalLocks ?? 0) < 3) {
    await finishOnboarding(page)
  }
  await page.getByTestId('home-view').waitFor({ timeout: 20_000 })

  // Settings keyboard
  await page.getByTestId('open-settings-home').click()
  await page.getByTestId('settings-drawer').waitFor()
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-testid="settings-drawer"]', { state: 'detached', timeout: 5_000 })
  await shot(page, `${name}-60-settings-closed.png`)

  // Help copy
  await page.getByTestId('open-help').click()
  await page.getByTestId('help-modal').waitFor()
  const helpText = (await page.getByTestId('help-modal').textContent()) || ''
  if (/America\/Toronto/.test(helpText)) throw new Error(`${name}: Help still has America/Toronto`)
  await shot(page, `${name}-61-help.png`)
  await page.getByRole('button', { name: /close help/i }).click()
  await page.waitForSelector('[data-testid="help-modal"]', { state: 'detached', timeout: 5_000 })

  // Mic denied with steps
  await page.getByTestId('free-practice').click()
  await page.getByTestId('play-view').waitFor()
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }))
  })
  await page.getByTestId('enable-mic').click()
  await page.getByTestId('mic-denied').waitFor({ timeout: 8_000 })
  await page.getByTestId('mic-denied-steps').waitFor()
  await shot(page, `${name}-70-mic-denied.png`)

  // Sample hymn on sheet
  await page.getByRole('button', { name: /^Home$/i }).click()
  await page.getByTestId('home-view').waitFor()
  await page.getByTestId('sing-from-score').click()
  await page.getByTestId('sheet-score-view').waitFor()
  await page.getByTestId('sheet-try-sample').waitFor()
  await shot(page, `${name}-80-sheet-sample.png`)

  // Offline reload keeps home (not Welcome) when progress exists
  await page.evaluate(() => {
    localStorage.setItem(
      'choir-sight-progress-v1',
      JSON.stringify({
        onboardingComplete: false,
        totalLocks: 20,
        xp: 300,
        unlockedLevels: [1, 2],
        preferredPart: 'alto',
      }),
    )
  })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  if ((await page.getByTestId('onboarding').count()) > 0) {
    throw new Error(`${name}: offline/progress reload re-showed Welcome`)
  }
  await page.getByTestId('home-view').waitFor({ timeout: 10_000 })
  await shot(page, `${name}-90-reload-no-welcome.png`)

  await context.close()
}

const report = { base: BASE, startedAt: new Date().toISOString(), ok: true, errors: [] }

try {
  const wk = await webkit.launch()
  try {
    await runPhone(wk, 'phone-guest', guestProgress())
    await runPhone(wk, 'phone-seeded', progressPayload())
  } finally {
    await wk.close()
  }

  const cr = await chromium.launch()
  try {
    await runDesktop(cr, 'desk-guest', guestProgress())
    await runDesktop(cr, 'desk-seeded', progressPayload())
  } finally {
    await cr.close()
  }
} catch (e) {
  report.ok = false
  report.errors.push(String(e?.stack || e))
  console.error(e)
  process.exitCode = 1
}

report.finishedAt = new Date().toISOString()
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2))
console.log('PHASE2 DONE', report.ok ? 'ok' : 'FAIL', out)
