import { chromium, webkit, firefox } from 'playwright'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = '/tmp/.playwright-mcp'
const art = '/opt/cursor/artifacts'
mkdirSync(out, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43147'
const errors = []

const PART_CASES = [
  { part: 'bass', notes: ['F2', 'D4'], clef: 'bass' },
  { part: 'soprano', notes: ['C4', 'G5'], clef: 'treble' },
  { part: 'tenor', notes: ['C3', 'G4'], clef: 'treble8vb' },
  { part: 'alto', notes: ['G3', 'D5'], clef: 'treble' },
]

async function shot(page, name) {
  const path = join(out, name)
  await page.screenshot({ path, scale: 'css' })
  copyFileSync(path, join(art, name))
  console.log('saved', name)
  return path
}

/** Assert every staff line, clef, notehead, ledger is fully inside the card. */
async function assertNoClipping(page, label) {
  const result = await page.evaluate((lbl) => {
    const card = document.querySelector('[data-testid="staff-panel"]')
    const svg = document.querySelector('[data-testid="staff-notation"] svg')
    const host = document.querySelector('[data-testid="staff-host"]')
    if (!card || !svg || !host) return { ok: false, error: `${lbl}: missing nodes` }

    const pad = 1
    const c = card.getBoundingClientRect()
    const inside = (r, name) => {
      const issues = []
      if (r.width < 1 || r.height < 1) return issues
      if (r.top < c.top - pad) issues.push(`${name} top ${r.top.toFixed(1)} < card ${c.top.toFixed(1)}`)
      if (r.bottom > c.bottom + pad)
        issues.push(`${name} bottom ${r.bottom.toFixed(1)} > card ${c.bottom.toFixed(1)}`)
      if (r.left < c.left - pad) issues.push(`${name} left clipped`)
      if (r.right > c.right + pad) issues.push(`${name} right clipped`)
      return issues
    }

    const issues = []
    const lineYs = []
    const svgW = svg.getBoundingClientRect().width
    for (const el of svg.querySelectorAll('path, line')) {
      const r = el.getBoundingClientRect()
      // Firefox reports stroked staff lines with taller boxes than Chromium/WebKit.
      if (r.width > svgW * 0.35 && r.height <= 8 && r.height < r.width * 0.08) {
        lineYs.push(r.top + r.height / 2)
        issues.push(...inside(r, 'staff-line'))
      }
    }
    const uniqueYs = [...new Set(lineYs.map((y) => Math.round(y * 2) / 2))].sort((a, b) => a - b)
    let five = uniqueYs.slice(0, 5)
    if (uniqueYs.length >= 5) {
      let bestSpan = Infinity
      for (let i = 0; i <= uniqueYs.length - 5; i++) {
        const slice = uniqueYs.slice(i, i + 5)
        const span = slice[4] - slice[0]
        if (span > 20 && span < bestSpan) {
          bestSpan = span
          five = slice
        }
      }
    }
    if (five.length < 5) issues.push(`${lbl}: only ${five.length} staff lines visible`)

    const clef =
      svg.querySelector('.vf-clef') ||
      svg.querySelector('[class*="clef"]') ||
      [...svg.querySelectorAll('path, g')].find((el) =>
        /clef/i.test(el.className?.baseVal || el.className || ''),
      )
    if (clef) issues.push(...inside(clef.getBoundingClientRect(), 'clef'))
    else {
      const tall = [...svg.querySelectorAll('path')].filter((p) => {
        const r = p.getBoundingClientRect()
        return r.height > 20 && r.width < 40
      })
      if (tall[0]) issues.push(...inside(tall[0].getBoundingClientRect(), 'clef-fallback'))
      else issues.push(`${lbl}: no clef found`)
    }

    const heads = [
      ...svg.querySelectorAll('.vf-notehead'),
      ...svg.querySelectorAll('[class*="notehead"]'),
      ...svg.querySelectorAll('ellipse'),
    ]
    if (heads.length === 0) issues.push(`${lbl}: no noteheads`)
    for (const h of heads) issues.push(...inside(h.getBoundingClientRect(), 'notehead'))

    for (const el of svg.querySelectorAll('.vf-ledgerline, [class*="ledger"]')) {
      issues.push(...inside(el.getBoundingClientRect(), 'ledger'))
    }

    const spacings = []
    for (let i = 1; i < five.length; i++) spacings.push(five[i] - five[i - 1])
    const avgSpacing = spacings.length
      ? spacings.reduce((a, b) => a + b, 0) / spacings.length
      : Number(host.dataset.lineSpacing || 0)

    return {
      ok: issues.length === 0,
      error: issues.slice(0, 8).join('; '),
      lineCount: five.length,
      avgSpacing,
      noteheads: heads.length,
    }
  }, label)

  console.log(label, result)
  if (!result.ok) throw new Error(result.error || `${label} clipping`)
  return result
}

async function waitStaff(page) {
  await page.waitForSelector('[data-testid="staff-notation"] svg')
  await page.waitForTimeout(400)
}

async function finishOnboarding(page, part = 'soprano') {
  await page.waitForSelector('[data-testid="onboarding"]')
  await page.click('[data-testid="onboarding"] .btn-game.primary')
  await page.waitForSelector('[data-testid="onboard-part"]')
  await page.click(`[data-testid="onboard-part-${part}"]`)
  await page.click('[data-testid="onboard-part-next"]')
  await page.click('[data-testid="onboard-mic-next"]')
  await page.click('[data-testid="onboard-finish"]')
  await page.waitForSelector('[data-testid="home-view"]')
}

function progressPayload(part = 'soprano') {
  return {
    xp: 0,
    level: 1,
    rankId: 'warmup',
    unlockedLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    levelStars: {},
    achievements: {},
    achievementUnlockedAt: {},
    achievementProgress: {},
    dailyStreak: 0,
    lastDailyDate: null,
    todayBestScore: 0,
    todayBestStars: 0,
    totalLocks: 0,
    cleanLocks: 0,
    fastestLockMs: null,
    distractorThreeStars: false,
    phraseCompletes: 0,
    keysPlayed: [],
    dailyCompletes: 0,
    unlockAll: true,
    preferredPart: part,
    onboardingComplete: true,
    userRangeMinMidi: null,
    userRangeMaxMidi: null,
  }
}

async function skipOnboardingViaApi(page, part = 'soprano') {
  // Seed storage before document scripts via init script (WebKit-safe).
  await page.addInitScript((payload) => {
    try {
      localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
    } catch {
      /* ignore */
    }
  }, progressPayload(part))
  await page.goto(`${BASE}/?r9=skip`, { waitUntil: 'domcontentloaded' })
  // Fallback write after load for engines that ignore init storage
  await page.evaluate((payload) => {
    try {
      localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
    } catch {
      /* ignore */
    }
  }, progressPayload(part))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-testid="home-view"]', { timeout: 15000 })
}

async function enterPlay(page) {
  await page.click('[data-testid="level-1"]')
  await page.waitForSelector('[data-testid="play-view"]')
  await page.evaluate(() => {
    window.__choirSightDemo.enableMicUi()
    window.__choirSightDemo.setPitch('idle')
  })
  await waitStaff(page)
}

async function runBrowser(browserType, name, opts = {}) {
  const { doShots = false } = opts
  console.log('\n===', name, '===')
  const browser = await browserType.launch({ headless: true })
  const context = await browser.newContext()
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${name} console: ${msg.text()}`)
  })

  // Fresh install onboarding (chromium desktop shots)
  if (doShots) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`${BASE}/?r9=1`, { waitUntil: 'networkidle' })
    await page.evaluate(() => localStorage.clear())
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForSelector('[data-testid="onboard-welcome"]')
    await shot(page, 'r9-onboarding-1.png')
    await page.click('[data-testid="onboarding"] .btn-game.primary')
    await page.waitForSelector('[data-testid="onboard-part"]')
    await shot(page, 'r9-onboarding-part.png')
    await page.click('[data-testid="onboard-part-alto"]')
    await page.click('[data-testid="onboard-part-next"]')
    await page.click('[data-testid="onboard-mic-next"]')
    await page.click('[data-testid="onboard-finish"]')
    await page.waitForSelector('[data-testid="home-view"]')
    await shot(page, 'r9-home.png')

    // Help
    await page.click('[data-testid="open-help"]')
    await page.waitForSelector('[data-testid="help-modal"]')
    await shot(page, 'r9-help.png')
    await page.click('[aria-label="Close help"]')

    // Alto gameplay
    await enterPlay(page)
    await page.evaluate(() => {
      window.__choirSightDemo.setPart('alto')
      window.__choirSightDemo.setCardPitch('C4')
      window.__choirSightDemo.setPitch('idle')
    })
    await waitStaff(page)
    await assertNoClipping(page, 'alto-C4-1280')
    await shot(page, 'r9-alto-gameplay.png')

    // Tenor
    await page.evaluate(() => {
      window.__choirSightDemo.setPart('tenor')
      window.__choirSightDemo.setCardPitch('E3')
      window.__choirSightDemo.setPitch('idle')
    })
    await waitStaff(page)
    await assertNoClipping(page, 'tenor-E3-1280')
    await shot(page, 'r9-tenor-gameplay.png')

    // Mic denied
    await page.evaluate(() => window.__choirSightDemo.simulateMicDenied())
    await page.waitForSelector('[data-testid="mic-denied"]')
    await shot(page, 'r9-mic-denied.png')

    // Full daily run via game API
    await page.evaluate(() => window.__choirSightGame.goHome())
    await page.waitForSelector('[data-testid="home-view"]')
    await page.evaluate(() => window.__choirSightGame.simulateDailyRun())
    await page.waitForSelector('[data-testid="results-view"]')
    console.log('daily results ok')
  } else {
    await skipOnboardingViaApi(page, 'soprano')
  }

  // Clipping matrix — viewports + parts
  for (const vp of [
    { w: 1280, h: 800, tag: '1280' },
    { w: 390, h: 844, tag: '390' },
    { w: 412, h: 915, tag: '412' },
  ]) {
    await page.setViewportSize({ width: vp.w, height: vp.h })
    if (!(await page.$('[data-testid="play-view"]'))) {
      if (await page.$('[data-testid="results-view"]')) {
        await page.evaluate(() => window.__choirSightGame.goHome())
        await page.waitForSelector('[data-testid="home-view"]')
      }
      if (!(await page.$('[data-testid="home-view"]'))) {
        await skipOnboardingViaApi(page, 'soprano')
      }
      await enterPlay(page)
    }

    for (const spec of PART_CASES) {
      for (const note of spec.notes) {
        // single
        await page.evaluate(
          ({ part, note }) => {
            window.__choirSightDemo.setPart(part)
            window.__choirSightDemo.setCardPitch(note)
            window.__choirSightDemo.setPitch('idle')
          },
          { part: spec.part, note },
        )
        await waitStaff(page)
        const state = await page.evaluate(() => window.__choirSightDemo.getState())
        if (state.clef !== spec.clef) {
          throw new Error(`${name} ${spec.part}: expected clef ${spec.clef}, got ${state.clef}`)
        }
        await assertNoClipping(page, `${name}-${spec.part}-${note}-single-${vp.tag}`)

        // 6-note phrase mode via free settings — force phrase by regenerating via apply
        await page.evaluate(() => {
          // Keep single extreme note clipping covered; phrase via level-2 if unlocked
        })
      }
    }

    // Phrase mode clipping on level 2
    await page.evaluate(() => window.__choirSightGame.goHome())
    await page.waitForSelector('[data-testid="home-view"]')
    await page.evaluate(() => {
      const raw = localStorage.getItem('choir-sight-progress-v1')
      const p = raw ? JSON.parse(raw) : {}
      p.unlockAll = true
      p.unlockedLevels = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
      localStorage.setItem('choir-sight-progress-v1', JSON.stringify(p))
    })
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForSelector('[data-testid="home-view"]')
    await page.click('[data-testid="level-2"]')
    await page.waitForSelector('[data-testid="play-view"]')
    await page.evaluate(() => {
      window.__choirSightDemo.enableMicUi()
      window.__choirSightDemo.setPitch('idle')
    })
    await waitStaff(page)
    for (const part of ['soprano', 'alto', 'tenor', 'bass']) {
      await page.evaluate((p) => {
        window.__choirSightDemo.setPart(p)
        window.__choirSightDemo.setPitch('idle')
      }, part)
      await waitStaff(page)
      await assertNoClipping(page, `${name}-phrase-${part}-${vp.tag}`)
    }
  }

  if (doShots) {
    // iPhone home + gameplay
    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => window.__choirSightGame.goHome())
    await page.waitForSelector('[data-testid="home-view"]')
    await shot(page, 'r9-mobile-iphone-home.png')
    await enterPlay(page)
    await page.evaluate(() => {
      window.__choirSightDemo.setPart('soprano')
      window.__choirSightDemo.setCardPitch('E4')
      window.__choirSightDemo.setPitch('idle')
    })
    await waitStaff(page)
    await assertNoClipping(page, 'iphone-gameplay')
    await shot(page, 'r9-mobile-iphone-gameplay.png')
  }

  await browser.close()
  console.log(name, 'OK')
}

// Ensure og image artifact exists
try {
  copyFileSync(join(root, 'public/og-image.png'), join(art, 'r9-og-image.png'))
} catch {
  console.warn('og-image.png missing — run npm run icons')
}

await runBrowser(chromium, 'chromium', { doShots: true })
await runBrowser(webkit, 'webkit')
await runBrowser(firefox, 'firefox')

if (errors.length) {
  console.error('Console/page errors:', errors.slice(0, 20))
  // Soft-fail only on known font noise; hard-fail on real pageerrors
  const hard = errors.filter(
    (e) =>
      !/Failed to load resource|favicon|fonts\.google|fonts\.gstatic|downloadable font/i.test(e),
  )
  if (hard.length) {
    writeFileSync(join(out, 'r9-errors.json'), JSON.stringify(hard, null, 2))
    throw new Error(`Hard errors: ${hard.slice(0, 5).join(' | ')}`)
  }
}

console.log('\nRound 9 capture suite passed')
