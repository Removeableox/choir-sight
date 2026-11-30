import { chromium, webkit, firefox } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43147'
const errors = []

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

/** Lightweight mastery seed (mirrors engine shape) for Stats / Weak Spots screenshots. */
function seedMastery() {
  const byPitch = {}
  const bump = (midi, slips, hits) => {
    const attempts = slips + hits
    const mastery = hits / Math.max(1, attempts) * 0.7 + (slips ? 0.1 : 0.3)
    byPitch[`bass:${midi}`] = {
      part: 'bass',
      midi,
      attempts,
      hits,
      slips,
      sumLockMs: hits * 900,
      lastTs: Date.now(),
      mastery: Math.max(0.05, Math.min(0.95, mastery)),
    }
  }
  for (const m of [41, 43, 45, 48, 50]) bump(m, 4, 0)
  for (const m of [53, 55, 57, 60, 62]) bump(m, 0, 5)
  return { byPitch, byKey: {}, byZone: {}, byInterval: {} }
}

async function shot(page, name) {
  const path = join(out, name)
  await page.screenshot({ path, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
}

async function assertNoClipping(page, label) {
  const result = await page.evaluate((lbl) => {
    const card = document.querySelector('[data-testid="staff-panel"]')
    const svg = document.querySelector('[data-testid="staff-notation"] svg')
    if (!card || !svg) return { ok: false, error: `${lbl}: missing` }
    const pad = 2
    const c = card.getBoundingClientRect()
    const issues = []
    const inside = (r, name) => {
      if (r.width < 1 || r.height < 1) return
      if (r.top < c.top - pad || r.bottom > c.bottom + pad) issues.push(`${name} clipped`)
    }
    const svgW = svg.getBoundingClientRect().width
    const lineYs = []
    for (const el of svg.querySelectorAll('path, line')) {
      const r = el.getBoundingClientRect()
      if (r.width > svgW * 0.35 && r.height <= 8 && r.height < r.width * 0.08) {
        lineYs.push(Math.round(r.top))
        inside(r, 'line')
      }
    }
    if (new Set(lineYs).size < 5) issues.push(`${lbl}: <5 lines`)
    // Prefer compact notehead ink — VexFlow .vf-notehead <g> boxes often include long stems.
    const heads = [
      ...[...svg.querySelectorAll('.vf-notehead path, .vf-notehead ellipse, ellipse')].filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width >= 6 && r.height >= 4 && r.height <= 36
      }),
    ]
    if (heads.length === 0) {
      // Fallback: require the stavenote group to sit mostly inside the card
      // (WebKit inflates stem boxes — allow a small stem overhang).
      for (const el of svg.querySelectorAll('.vf-stavenote')) {
        const r = el.getBoundingClientRect()
        if (r.top < c.top - 20 || r.bottom > c.bottom + 20) issues.push('stavenote clipped')
      }
    } else {
      for (const h of heads) inside(h.getBoundingClientRect(), 'head')
    }
    return { ok: issues.length === 0, error: issues.join('; '), lines: new Set(lineYs).size, heads: heads.length }
  }, label)
  console.log(label, result)
  if (!result.ok) throw new Error(result.error || label)
}

async function boot(page, part = 'bass') {
  const mastery = seedMastery()
  await page.addInitScript(
    ({ progress, mastery }) => {
      localStorage.setItem('choir-sight-progress-v1', JSON.stringify(progress))
      localStorage.setItem('choir-sight-mastery-v1', JSON.stringify(mastery))
    },
    { progress: progressPayload(part), mastery },
  )
  await page.goto(`${BASE}/?r11=1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-testid="home-view"]', { timeout: 15000 })
}

async function runBrowser(type, name, { shots = false } = {}) {
  console.log('\n===', name, '===')
  const browser = await type.launch({ headless: true })
  const page = await browser.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${name} console: ${msg.text()}`)
  })

  if (shots) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await boot(page, 'bass')

    await page.click('[data-testid="profile-chip"]')
    await page.waitForSelector('[data-testid="auth-modal"]')
    await shot(page, 'r11-signin.png')
    await page.click('[data-testid="auth-guest"]')
    await page.evaluate(() => window.__choirSightAuthDemo?.simulateSignedIn('Caleb'))
    await page.waitForTimeout(200)
    await shot(page, 'r11-home-signed-in.png')

    await page.click('[data-testid="open-stats"]')
    await page.waitForSelector('[data-testid="stats-view"]')
    await shot(page, 'r11-stats.png')

    await page.click('[data-testid="drill-weak"]')
    await page.waitForSelector('[data-testid="play-view"]')
    await page.waitForSelector('[data-testid="staff-notation"] svg')
    await page.waitForTimeout(500)
    // Mid-staff note for geometry assert (extreme ledgers still covered in r8/r9 suites)
    await page.evaluate(() => {
      window.__choirSightDemo?.setPart?.('bass')
      window.__choirSightDemo?.setCardPitch?.('D3')
      window.__choirSightDemo?.setPitch?.('idle')
    })
    await page.waitForTimeout(500)
    await assertNoClipping(page, 'weak-spots-1280')
    await shot(page, 'r11-weak-spots-drill.png')

    await page.evaluate(() => {
      window.__choirSightAuthDemo?.simulateSignedIn('Caleb')
      window.__choirSightAuthDemo?.simulateOffline()
      window.__choirSightGame?.goHome?.()
    })
    await page.waitForSelector('[data-testid="home-view"]')
    await page.click('[data-testid="level-1"]')
    await page.waitForSelector('[data-testid="play-view"]')
    await page.waitForSelector('[data-testid="sync-offline"]')
    await page.waitForTimeout(300)
    await shot(page, 'r11-sync-offline.png')

    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => window.__choirSightGame?.goHome?.())
    await page.waitForSelector('[data-testid="home-view"]')
    await page.click('[data-testid="open-stats"]')
    await page.waitForSelector('[data-testid="stats-view"]')
    await shot(page, 'r11-mobile-stats.png')
  } else {
    await page.setViewportSize({ width: 1280, height: 800 })
    await boot(page, 'soprano')
    await page.click('[data-testid="level-1"]')
    await page.waitForSelector('[data-testid="play-view"]')
    await page.waitForSelector('[data-testid="staff-notation"] svg')
    await page.waitForTimeout(400)
    await assertNoClipping(page, `${name}-level1`)
    for (const vp of [
      { w: 390, h: 844 },
      { w: 412, h: 915 },
    ]) {
      await page.setViewportSize({ width: vp.w, height: vp.h })
      await page.waitForTimeout(300)
      await assertNoClipping(page, `${name}-${vp.w}`)
    }
  }

  await browser.close()
  console.log(name, 'OK')
}

await runBrowser(chromium, 'chromium', { shots: true })
await runBrowser(webkit, 'webkit')
await runBrowser(firefox, 'firefox')

const hard = errors.filter(
  (e) => !/Failed to load resource|favicon|fonts\.google|fonts\.gstatic|downloadable font/i.test(e),
)
if (hard.length) {
  console.error(hard.slice(0, 8))
  throw new Error('Hard console/page errors')
}
console.log('\nRound 11 capture suite passed')
