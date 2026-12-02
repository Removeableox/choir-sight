/**
 * Visual capture for Steps & jumps — desktop + phone, seeded + fresh guest.
 */
import { chromium } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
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

function progressPayload(part = 'bass', extra = {}) {
  const today = todayKey()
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
    practiceByDay: { [today]: 145_000 },
    practiceMsAllTime: 145_000,
    lastSessionPracticeMs: 45_000,
    goalStreakNoticeSeen: true,
    longestGoalStreak: 2,
    practiceByCategory: {
      daily: 40_000,
      campaign: 30_000,
      free: 20_000,
      weakspots: 10_000,
      sheet: 25_000,
      lines: 20_000,
      other: 0,
    },
    practiceCategoryByDay: {
      [today]: {
        daily: 40_000,
        campaign: 30_000,
        free: 20_000,
        weakspots: 10_000,
        sheet: 25_000,
        lines: 20_000,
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
  }, progressPayload(part, extra))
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

async function finishOnboarding(page) {
  await page.getByTestId('onboarding').waitFor({ timeout: 10_000 })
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
  await page.getByTestId('home-gallery').waitFor({ timeout: 8_000 })
}

async function openLines(page) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('steps-jumps').click()
  await page.getByTestId('play-view').waitFor()
  await page.waitForTimeout(400)
}

async function lockNotes(page, count) {
  for (let i = 0; i < count; i++) {
    await page.evaluate(() => {
      // Allow the next short line to load after the final note of a card.
      window.__choirSightDemo?.scoreLock?.({ lockMs: 700, pauseAdvance: false })
    })
    await page.waitForTimeout(550)
  }
}

const browser = await chromium.launch({ headless: true })

try {
  // —— Desktop seeded home ——
  await withViewport(browser, { width: 1280, height: 900 }, 'desk-home', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('steps-jumps').waitFor()
    const cards = await page.locator('.gallery-card').count()
    console.log('desktop gallery cards', cards)
    if (cards !== 10) throw new Error(`expected 10 gallery cards, got ${cards}`)
    await shot(page, 'lines-01-home-desktop.png')
  })

  // Practice idle + mic (staff must not jump)
  await withViewport(browser, { width: 1280, height: 900 }, 'desk-idle', async (page) => {
    await seed(page, 'bass')
    await openLines(page)
    const hudMode = ((await page.getByTestId('hud-lines-mode').textContent()) || '').trim()
    const hudTitle = ((await page.getByTestId('hud-lines-title').textContent()) || '').trim()
    console.log('lines HUD', { hudMode, hudTitle })
    if (!/short line/i.test(hudMode)) throw new Error(`bad HUD mode ${hudMode}`)
    if (!/steps/i.test(hudTitle)) throw new Error(`bad HUD title ${hudTitle}`)

    // No leftover lean label beside the pills — only the three chip buttons.
    if ((await page.locator('.line-lean-hint').count()) > 0) {
      throw new Error('extra lean hint label still visible')
    }
    const leanKids = await page.evaluate(() => {
      const row = document.querySelector('[data-testid="line-lean"]')
      if (!row) return []
      return [...row.children].map((el) => ({
        tag: el.tagName,
        testid: el.getAttribute('data-testid'),
        text: (el.textContent || '').trim(),
      }))
    })
    console.log('lean children', leanKids)
    if (leanKids.length !== 3 || leanKids.some((c) => c.tag !== 'BUTTON')) {
      throw new Error(`lean row should be 3 buttons only, got ${JSON.stringify(leanKids)}`)
    }
    const leanTexts = leanKids.map((c) => c.text).join('|')
    if (leanTexts !== 'Steps|Mixed|Jumps') {
      throw new Error(`unexpected lean chips: ${leanTexts}`)
    }

    // Wait for Bravura metrics — first paint without fonts detaches stems.
    await page.waitForFunction(() => {
      const rect = document.querySelector('.vf-stavenote rect')
      if (!rect) return false
      return Number(rect.getAttribute('width') || 99) <= 20
    }, { timeout: 8_000 })

    // Notation: every note stemmed & attached; no visible mid-phrase barline
    const notation = await page.evaluate(() => {
      const host = document.querySelector('[data-testid="staff-host"]')
      if (!host) return { stems: 0, notes: 0, barlines: 0, gaps: [], rectWs: [], motion: '' }
      const noteEls = [...host.querySelectorAll('.vf-stavenote')]
      const gaps = noteEls.map((n) => {
        const stem = n.querySelector('.vf-stem path')
        const head = n.querySelector('.vf-notehead text')
        if (!stem || !head) return null
        const sx = Number(/M([\d.]+)/.exec(stem.getAttribute('d') || '')?.[1] || 0)
        const hx = Number(head.getAttribute('x') || 0)
        return Math.abs(sx - hx)
      })
      const rectWs = noteEls.map((n) =>
        Number(n.querySelector('rect')?.getAttribute('width') || 0),
      )
      const barlines = [...host.querySelectorAll('.vf-stavebarline')].filter((g) =>
        g.querySelector('rect, line, path'),
      ).length
      return {
        stems: host.querySelectorAll('.vf-stem').length,
        notes: noteEls.length,
        barlines,
        gaps,
        rectWs,
        motion: (document.querySelector('[data-testid="line-motion-label"]')?.textContent || '')
          .replace(/\s+/g, ' ')
          .trim(),
      }
    })
    console.log('idle notation', notation)
    if (notation.notes < 3) throw new Error(`expected ≥3 notes, got ${notation.notes}`)
    if (notation.stems < notation.notes) {
      throw new Error(`stemless note(s): stems=${notation.stems} notes=${notation.notes}`)
    }
    if (notation.barlines > 0) {
      throw new Error(`stray barline(s) on short line: ${notation.barlines}`)
    }
    // Real Bravura notehead hitbox is ~12px; fallback ~31px detaches stem-up.
    if (notation.rectWs.some((w) => w > 20)) {
      throw new Error(`notehead metrics still broken: rectWs=${JSON.stringify(notation.rectWs)}`)
    }
    // Stem sits on the notehead (UP ≈ 11; DOWN ≈ 0.75). Reject orphans (~30).
    if (notation.gaps.some((g) => g == null || g > 16)) {
      throw new Error(`stem detached from notehead: gaps=${JSON.stringify(notation.gaps)}`)
    }
    // Mixed default should not open as only jumps.
    const motionBits = notation.motion.split('·').map((s) => s.trim()).filter(Boolean)
    if (motionBits.length >= 2 && motionBits.every((b) => /^Jump/i.test(b))) {
      throw new Error(`Mixed idle is jump-only: ${notation.motion}`)
    }

    await shot(page, 'lines-02-idle-desktop.png')

    const before = await page.locator('[data-testid="staff-panel"]').boundingBox()
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    await page.waitForTimeout(400)
    const after = await page.locator('[data-testid="staff-panel"]').boundingBox()
    if (!before || !after) throw new Error('missing staff panel box')
    const dy = Math.abs(after.y - before.y)
    const dh = Math.abs(after.height - before.height)
    console.log('staff jump check', { dy, dh })
    if (dy > 8 || dh > 24) throw new Error(`staff jumped on mic enable dy=${dy} dh=${dh}`)
    await shot(page, 'lines-03-mic-on-desktop.png')
  })

  // Steps-leaning card
  await withViewport(browser, { width: 1280, height: 900 }, 'desk-steps', async (page) => {
    await seed(page, 'bass')
    await openLines(page)
    await page.getByTestId('line-lean-steps').click()
    await page.waitForTimeout(350)
    const lean = await page.getByTestId('line-lean-steps').getAttribute('aria-pressed')
    if (lean !== 'true') throw new Error('steps lean not pressed')
    const motion = ((await page.getByTestId('line-motion-label').textContent()) || '').trim()
    console.log('steps motion', motion)
    await shot(page, 'lines-04-steps-desktop.png')
  })

  // Jumps-leaning card
  await withViewport(browser, { width: 1280, height: 900 }, 'desk-jumps', async (page) => {
    await seed(page, 'bass')
    await openLines(page)
    await page.getByTestId('line-lean-jumps').click()
    await page.waitForTimeout(350)
    const motion = ((await page.getByTestId('line-motion-label').textContent()) || '').trim()
    console.log('jumps motion', motion)
    await shot(page, 'lines-05-jumps-desktop.png')
  })

  // Mid-line highlight + distractor
  await withViewport(browser, { width: 1280, height: 900 }, 'desk-mid', async (page) => {
    await seed(page, 'bass')
    await openLines(page)
    await page.getByTestId('line-lean-mixed').click()
    await page.waitForTimeout(300)
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    // Lock first note, stay on note 2
    await page.evaluate(() => {
      window.__choirSightDemo?.scoreLock?.({ lockMs: 700, pauseAdvance: true })
    })
    await page.waitForTimeout(700)
    const meta = ((await page.locator('.staff-meta').textContent()) || '').trim()
    console.log('mid-line meta', meta)
    if (!/note 2\//i.test(meta)) throw new Error(`expected note 2/N, got ${meta}`)

    // Motion strip must not break mid-word
    const motionOk = await page.evaluate(() => {
      const bits = [...document.querySelectorAll('.line-motion-bit')]
      if (!bits.length) {
        const el = document.querySelector('[data-testid="line-motion-label"]')
        if (!el) return { ok: false, reason: 'no motion label' }
        // Fallback: whole label one line, no orphan single letter
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
        if (/\b\w\b$/.test(text) && /dow\s*n/i.test(el.innerText)) {
          return { ok: false, reason: `wrapped mid-word: ${el.innerText}` }
        }
        return { ok: true, text }
      }
      for (const bit of bits) {
        const h = bit.getBoundingClientRect().height
        const style = getComputedStyle(bit)
        if (style.whiteSpace !== 'nowrap') {
          return { ok: false, reason: `bit not nowrap: ${bit.textContent}` }
        }
        // Single-line bit: height roughly one line (< 2× font)
        const fontSize = parseFloat(style.fontSize) || 12
        if (h > fontSize * 2.2) {
          return { ok: false, reason: `bit wrapped: "${bit.textContent}" h=${h}` }
        }
      }
      return { ok: true, text: bits.map((b) => b.textContent).join('|') }
    })
    console.log('motion wrap check', motionOk)
    if (!motionOk.ok) throw new Error(motionOk.reason || 'motion wrap failed')

    await shot(page, 'lines-06-midline-desktop.png')

    await page.getByTestId('open-settings').click()
    await page.getByTestId('distractor-toggle').waitFor({ timeout: 5_000 })
    await page.getByTestId('distractor-toggle').check()
    await page.getByRole('button', { name: /close settings/i }).click()
    await page.waitForTimeout(400)
    if ((await page.getByTestId('headphones-tip').count()) === 0) {
      console.log('WARN: headphones tip not visible (may already be dismissed)')
    }
    // Motion still intact with distractor panel
    const motion2 = await page.evaluate(() => {
      const bits = [...document.querySelectorAll('.line-motion-bit')]
      return bits.map((b) => {
        const r = b.getBoundingClientRect()
        return { t: (b.textContent || '').trim(), h: r.height }
      })
    })
    console.log('distractor motion bits', motion2)
    await shot(page, 'lines-07-distractor-desktop.png')
  })

  // Card result (finish run via simulate or lock remaining)
  await withViewport(browser, { width: 1280, height: 900 }, 'desk-results', async (page) => {
    await seed(page, 'bass')
    await openLines(page)
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    // Finish all 8 cards quickly
    for (let c = 0; c < 8; c++) {
      const n = await page.evaluate(() => {
        const t = document.querySelector('.staff-meta')?.textContent || ''
        const m = /note\s+(\d+)\s*\/\s*(\d+)/i.exec(t)
        return m ? Number(m[2]) : 3
      })
      await lockNotes(page, n)
      await page.waitForTimeout(400)
    }
    await page.getByTestId('results-view').waitFor({ timeout: 15_000 })
    const title = ((await page.getByTestId('results-title').textContent()) || '').trim()
    console.log('results title', title)
    if (!/steps/i.test(title)) throw new Error(`results title ${title}`)
    const notesLabel = ((await page.getByTestId('results-notes-label').textContent()) || '')
      .trim()
      .toLowerCase()
    const pips = await page.locator('[data-testid="results-pips"] .pip').count()
    console.log('results notes label', notesLabel, 'pips', pips)
    if (/each line/i.test(notesLabel)) {
      throw new Error(`results still says line when dots are cards/notes: ${notesLabel}`)
    }
    if (!/each card|each note/i.test(notesLabel)) {
      throw new Error(`unexpected results pip label: ${notesLabel}`)
    }
    if (pips > 12) {
      throw new Error(`too many result pips for 8-card run: ${pips}`)
    }
    await shot(page, 'lines-08-results-desktop.png')
  })

  // Stats with Steps & jumps category
  await withViewport(browser, { width: 1280, height: 900 }, 'desk-stats', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('open-settings').count().catch(() => 0)
    await page.getByTestId('open-stats').click()
    await page.getByTestId('stats-view').waitFor()
    const allTab = page.getByRole('button', { name: /^All$/i })
    if (await allTab.count()) await allTab.click()
    await page.waitForTimeout(400)
    const linesCat = await page.getByTestId('stats-cat-lines').count()
    console.log('stats lines category', linesCat)
    if (!linesCat) throw new Error('Steps & jumps stats category missing')
    const hint = ((await page.getByTestId('stats-categories-hint').textContent()) || '').trim()
    console.log('stats caption', hint)
    if (!/steps\s*&\s*jumps/i.test(hint)) {
      throw new Error(`Where time went caption missing Steps & jumps: ${hint}`)
    }
    await shot(page, 'lines-09-stats-desktop.png')
  })

  // —— Phone ——
  await withViewport(browser, { width: 390, height: 844 }, 'phone-home', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('steps-jumps').waitFor()
    await shot(page, 'lines-10-home-phone.png')
  })

  await withViewport(browser, { width: 390, height: 844 }, 'phone-play', async (page) => {
    await seed(page, 'bass')
    await openLines(page)
    if ((await page.locator('.line-lean-hint').count()) > 0) {
      throw new Error('phone: extra lean hint still visible')
    }
    const phoneNotation = await page.evaluate(() => {
      const host = document.querySelector('[data-testid="staff-host"]')
      if (!host) return { stems: 0, notes: 0, barlines: 0 }
      return {
        notes: host.querySelectorAll('.vf-stavenote').length,
        stems: host.querySelectorAll('.vf-stem').length,
        barlines: [...host.querySelectorAll('.vf-stavebarline')].filter((g) =>
          g.querySelector('rect, line, path'),
        ).length,
      }
    })
    console.log('phone idle notation', phoneNotation)
    if (phoneNotation.stems < phoneNotation.notes) {
      throw new Error(
        `phone stemless: stems=${phoneNotation.stems} notes=${phoneNotation.notes}`,
      )
    }
    if (phoneNotation.barlines > 0) {
      throw new Error(`phone stray barline(s): ${phoneNotation.barlines}`)
    }
    await shot(page, 'lines-11-idle-phone.png')
    await page.evaluate(() => window.__choirSightDemo?.enableMicUi?.())
    await page.waitForTimeout(350)
    await shot(page, 'lines-12-mic-on-phone.png')
    await page.getByTestId('line-lean-jumps').click()
    await page.waitForTimeout(300)
    await shot(page, 'lines-13-jumps-phone.png')
    await page.evaluate(() => {
      window.__choirSightDemo?.scoreLock?.({ lockMs: 700, pauseAdvance: true })
    })
    await page.waitForTimeout(650)
    await shot(page, 'lines-14-midline-phone.png')
  })

  await withViewport(browser, { width: 390, height: 844 }, 'phone-stats', async (page) => {
    await seed(page, 'bass')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('open-stats').click()
    await page.getByTestId('stats-view').waitFor()
    const allTab = page.getByRole('button', { name: /^All$/i })
    if (await allTab.count()) await allTab.click()
    await page.waitForTimeout(400)
    await shot(page, 'lines-15-stats-phone.png')
  })

  // Fresh guest
  await withViewport(browser, { width: 1280, height: 900 }, 'guest', async (page) => {
    await page.addInitScript(() => localStorage.clear())
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await finishOnboarding(page)
    await page.getByTestId('steps-jumps').waitFor()
    await shot(page, 'lines-16-fresh-guest-home.png')
  })

  await withViewport(browser, { width: 390, height: 844 }, 'guest-phone', async (page) => {
    await page.addInitScript(() => localStorage.clear())
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await finishOnboarding(page)
    await shot(page, 'lines-17-fresh-guest-home-phone.png')
  })
} finally {
  await browser.close()
}

const hard = consoleErrors.filter(
  (e) =>
    !/favicon|Download the React DevTools|net::ERR_FAILED|Failed to load resource/i.test(e) &&
    !/ocr|onnx|wasm.*memory|onnxruntime|WebAssembly|AbortError/i.test(e),
)
console.log('console errors', consoleErrors.length, 'hard', hard.length)
if (hard.length) console.log(hard.slice(0, 20).join('\n'))
if (hard.length) process.exitCode = 1
console.log('DONE')
