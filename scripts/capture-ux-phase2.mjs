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
    achievements: { bass_spot: true, 'first-lock': true, streak_3: true },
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
  for (const id of ['onboard-part-next', 'onboard-mic-next', 'onboard-finish', 'onboard-skip']) {
    const btn = page.getByTestId(id)
    if (await btn.count()) await btn.click().catch(() => {})
  }
  for (let i = 0; i < 8; i++) {
    if ((await page.getByTestId('onboarding').count()) === 0) break
    const primary = page.locator('.onboard-actions .btn-game.primary').first()
    if (await primary.count()) await primary.click().catch(() => {})
    else break
    await page.waitForTimeout(200)
  }
}

async function resetScroll(page) {
  await page.evaluate(() => {
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  })
}

async function assertScrollTop(page, label) {
  await resetScroll(page)
  const y = await page.evaluate(() => window.scrollY || document.documentElement.scrollTop || 0)
  if (y !== 0) throw new Error(`${label}: scrollY=${y} (must be 0)`)
}

async function shot(page, name) {
  await assertScrollTop(page, name)
  const path = join(tmp, name)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(out, name))
  console.log('shot', name)
  return path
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
    { timeout: 15_000 },
  )
  const info = await page.evaluate(() => {
    const host = document.querySelector('[data-testid="staff-host"]')
    return {
      clef: !!host?.querySelector('.vf-clef'),
      notehead: !!host?.querySelector('.vf-notehead'),
      stave: !!host?.querySelector('.vf-stave'),
      svg: !!host?.querySelector('svg'),
      htmlLen: host?.innerHTML?.length ?? 0,
    }
  })
  console.log(label, 'staff', info)
  if (!info.clef || !info.notehead || !info.stave || !info.svg) {
    throw new Error(`${label}: staff missing clef/note (${JSON.stringify(info)})`)
  }
  if (info.htmlLen < 200) throw new Error(`${label}: staff SVG too empty (${info.htmlLen})`)
}

async function assertEnableInView(page, label) {
  await assertScrollTop(page, label)
  // Read geometry without scrolling the button into view.
  const box = await page.getByTestId('enable-mic').evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { y: r.y, height: r.height, bottom: r.bottom }
  })
  const vp = page.viewportSize()
  if (!box || !vp) throw new Error(`${label}: no mic box`)
  if (box.y < 0 || box.bottom > vp.height + 2) {
    throw new Error(
      `${label}: Enable not in first viewport at scrollY=0 y=${box.y} bottom=${box.bottom} vh=${vp.height}`,
    )
  }
  // Mode title / HUD top must still be on-screen (not scrolled mid-HUD).
  const hudTop = await page.locator('.game-hud').evaluate((el) => el.getBoundingClientRect().y)
  if (hudTop < -4) throw new Error(`${label}: HUD clipped (y=${hudTop}) — page was scrolled`)
  console.log(label, 'enable in view', { ...box, vh: vp.height, hudTop })
}

async function assertDeniedFullyInView(page, label) {
  await assertScrollTop(page, label)
  await assertStaff(page, `${label}-staff`)
  const retry = page.getByTestId('enable-mic-retry')
  await retry.waitFor({ timeout: 5_000 })
  const steps = page.getByTestId('mic-denied-steps')
  await steps.waitFor()
  const vp = page.viewportSize()
  const retryBox = await retry.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { y: r.y, bottom: r.bottom }
  })
  const stepsBox = await steps.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { y: r.y, bottom: r.bottom }
  })
  if (!vp) throw new Error(`${label}: no viewport`)
  if (stepsBox.y < 0 || stepsBox.bottom > vp.height + 2) {
    throw new Error(`${label}: denied steps not fully in view ${JSON.stringify(stepsBox)} vh=${vp.height}`)
  }
  if (retryBox.y < 0 || retryBox.bottom > vp.height + 2) {
    throw new Error(`${label}: Try again not fully in view ${JSON.stringify(retryBox)} vh=${vp.height}`)
  }
  console.log(label, 'denied fold ok', { stepsBox, retryBox, vh: vp.height })
}

async function assertHudOneRow(page, label) {
  const icons = page.locator('.hud-icons')
  const kids = await icons.locator('button').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return {
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
        label: el.getAttribute('aria-label'),
      }
    }),
  )
  const settings = kids.find((k) => /settings/i.test(k.label || ''))
  const home = kids.find((k) => /home/i.test(k.label || ''))
  if (!settings || !home) throw new Error(`${label}: missing hud buttons`)
  if (Math.abs(settings.y - home.y) > 8) throw new Error(`${label}: settings wrapped`)
  for (const k of kids) {
    if (/home|map|troph|mute|settings/i.test(k.label || '') && (k.w < 44 || k.h < 44)) {
      throw new Error(`${label}: ${k.label} under 44 (${k.w}x${k.h})`)
    }
  }
  console.log(label, 'hud ok', kids.length)
}

async function enterPlay(page) {
  await page.getByTestId('play-view').waitFor()
  await resetScroll(page)
  await assertStaff(page, 'enter-play')
  await resetScroll(page)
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

  const l1 = page.locator('.level-tile').first()
  if (await l1.count()) {
    await shot(page, `${name}-00-home-campaign.png`)
    const blurb = await l1.locator('p').textContent()
    if (blurb && /comfortable core…|…$/.test(blurb.trim())) {
      throw new Error(`${name}: L1 blurb still ellipsizes: ${blurb}`)
    }
  }

  if ((progress?.totalLocks ?? 0) < 8) {
    await page.getByTestId('weak-spots').click()
    await page.getByTestId('weak-spots-empty').waitFor({ timeout: 5_000 })
    await shot(page, `${name}-10-weak-empty.png`)
    await page.getByTestId('weak-empty-free').click()
  } else {
    await page.getByTestId('free-practice').click()
  }
  await enterPlay(page)
  await assertHudOneRow(page, `${name}-hud`)
  await assertEnableInView(page, `${name}-enable-no-toast`)
  await shot(page, `${name}-20-free-idle.png`)

  await page.waitForFunction(
    () =>
      typeof window.__choirSightForceTrophy === 'function' ||
      typeof window.__choirSightDemo?.forceTrophy === 'function',
    { timeout: 5_000 },
  )
  await page.evaluate(() => {
    const fn = window.__choirSightForceTrophy || window.__choirSightDemo?.forceTrophy
    fn?.('first-lock', { immediate: true })
  })
  await page.waitForSelector('.toast-stack--play-slot .toast', { timeout: 5_000 })
  const toastText = ((await page.locator('.toast-stack--play-slot .toast').textContent()) || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!/^Trophy:\s+.+/i.test(toastText) || /^Trophy:\s*Trophy\s*$/i.test(toastText)) {
    throw new Error(`${name}: expected a real trophy title, got "${toastText}"`)
  }
  if (!/First Lock/i.test(toastText)) {
    throw new Error(`${name}: expected First Lock from forceTrophy('first-lock'), got "${toastText}"`)
  }
  console.log(name, 'trophy toast', toastText)
  await assertEnableInView(page, `${name}-enable-with-toast`)
  await shot(page, `${name}-21-free-with-toast.png`)

  // Dismiss trophy before the mic-enable jump check so toast teardown is not a false fail.
  await page.locator('.toast-stack--play-slot .toast-dismiss').click({ timeout: 2_000 }).catch(() => {})
  await page.waitForSelector('.toast-stack--play-slot .toast', { state: 'detached', timeout: 3_000 }).catch(() => {})
  await resetScroll(page)
  await page.waitForTimeout(400)
  // Wait until the play-slot toast stack has collapsed so staff y is stable
  await page
    .waitForFunction(() => {
      const el = document.querySelector('.toast-stack--play-slot')
      if (!el) return true
      if (el.querySelector('.toast')) return false
      return el.getBoundingClientRect().height < 8
    }, { timeout: 3_000 })
    .catch(() => {})

  const before = await page.locator('[data-testid="staff-panel"]').boundingBox()
  await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
  await page.waitForTimeout(400)
  await assertStaff(page, `${name}-mic-on`)
  const after = await page.locator('[data-testid="staff-panel"]').boundingBox()
  if (before && after) {
    const dy = Math.abs(after.y - before.y)
    const dh = Math.abs(after.height - before.height)
    if (dy > 8 || dh > 24) throw new Error(`${name}: staff jumped dy=${dy} dh=${dh}`)
  }
  await shot(page, `${name}-22-mic-on.png`)

  await page.evaluate(() => window.__choirSightDemo?.setPitch?.('octaveHigh'))
  await page.getByTestId('octave-coaching').waitFor({ timeout: 5_000 })
  if ((await page.getByTestId('octave-guard').count()) > 0) {
    throw new Error(`${name}: redundant octave-guard still present`)
  }
  const coaching = (await page.getByTestId('octave-coaching').textContent()) || ''
  if (!/too high|Drop an octave|drop an octave/i.test(coaching)) {
    throw new Error(`${name}: bad octave coaching: ${coaching}`)
  }
  await shot(page, `${name}-30-octave-high.png`)

  // Steps & jumps BEFORE any denied simulation — motion coaching, not a denied copy
  await page.getByRole('button', { name: /^Home$/i }).click()
  await page.getByTestId('home-view').waitFor()
  await page.getByTestId('steps-jumps').click()
  await enterPlay(page)
  await page.evaluate(() => window.__choirSightDemo?.resetMicUi?.())
  // Clear any trophy that pumps on mode entry so motion text / HUD stay unobscured
  await page.locator('.toast-stack--play-slot .toast-dismiss').click({ timeout: 1_500 }).catch(() => {})
  await page
    .waitForSelector('.toast-stack--play-slot .toast', { state: 'detached', timeout: 2_000 })
    .catch(() => {})
  await resetScroll(page)
  await page.getByTestId('enable-mic').waitFor({ timeout: 5_000 })
  if ((await page.getByTestId('mic-denied').count()) > 0) {
    throw new Error(`${name}: steps-jumps shot must not show mic-denied panel`)
  }
  const motion = page.getByTestId('line-motion-label')
  await motion.waitFor({ timeout: 5_000 })
  const motionText = ((await motion.textContent()) || '').trim()
  if (!/step up|step down|jump/i.test(motionText)) {
    throw new Error(`${name}: expected Steps & jumps motion text, got "${motionText}"`)
  }
  const motionColor = await motion.evaluate((el) => getComputedStyle(el).color)
  console.log(name, 'motion', motionText, motionColor)
  await assertScrollTop(page, `${name}-40`)
  await assertStaff(page, `${name}-40`)
  await shot(page, `${name}-40-steps-jumps.png`)

  // Denied on Steps & jumps — steps + Try again at scrollY=0
  await page.evaluate(() => window.__choirSightDemo?.simulateMicDenied?.())
  await page.getByTestId('mic-denied').waitFor()
  await assertDeniedFullyInView(page, `${name}-denied-lines`)
  await shot(page, `${name}-51-mic-denied-lines.png`)

  // Denied on free practice (same compact chrome)
  await page.getByRole('button', { name: /^Home$/i }).click()
  await page.getByTestId('home-view').waitFor()
  await page.getByTestId('free-practice').click()
  await enterPlay(page)
  await page.evaluate(() => window.__choirSightDemo?.simulateMicDenied?.())
  await page.getByTestId('mic-denied').waitFor()
  await assertDeniedFullyInView(page, `${name}-denied-free`)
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

  await page.getByTestId('open-settings-home').click()
  await page.getByTestId('settings-drawer').waitFor()
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-testid="settings-drawer"]', { state: 'detached', timeout: 5_000 })
  await shot(page, `${name}-60-settings-closed.png`)

  await page.getByTestId('open-help').click()
  await page.getByTestId('help-modal').waitFor()
  const helpText = (await page.getByTestId('help-modal').textContent()) || ''
  if (/America\/Toronto/.test(helpText)) throw new Error(`${name}: Help still has America/Toronto`)
  await shot(page, `${name}-61-help.png`)
  await page.getByRole('button', { name: /close help/i }).click()
  await page.waitForSelector('[data-testid="help-modal"]', { state: 'detached', timeout: 5_000 })

  await page.getByTestId('free-practice').click()
  await enterPlay(page)
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }))
  })
  // click scrolls the button — reset afterward; must fit at exactly 1280×800
  await page.getByTestId('enable-mic').click()
  await page.getByTestId('mic-denied').waitFor({ timeout: 8_000 })
  await page.getByTestId('mic-denied-steps').waitFor()
  await resetScroll(page)
  await assertDeniedFullyInView(page, `${name}-70-denied`)
  const vp = page.viewportSize()
  if (!vp || vp.height !== 800 || vp.width !== 1280) {
    throw new Error(`${name}: desktop denied must capture at 1280×800, got ${vp?.width}×${vp?.height}`)
  }
  await shot(page, `${name}-70-mic-denied.png`)

  await page.getByRole('button', { name: /^Home$/i }).click()
  await page.getByTestId('home-view').waitFor()
  await page.getByTestId('sing-from-score').click()
  await page.getByTestId('sheet-score-view').waitFor()
  await page.getByTestId('sheet-try-sample').waitFor()
  await shot(page, `${name}-80-sheet-sample.png`)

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
