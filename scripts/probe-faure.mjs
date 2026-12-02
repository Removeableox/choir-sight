/**
 * Honest OMR probe: upload Fauré pages through the app + dump raw MusicXML/parts.
 */
import { chromium } from 'playwright'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const outDir = '/tmp/faure-probe'
const art = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(art, { recursive: true })

const BASE = process.env.CHOIR_URL || 'http://127.0.0.1:43148'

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

function midiLabel(m) {
  const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
  const pc = ((m % 12) + 12) % 12
  const oct = Math.floor(m / 12) - 1
  return `${names[pc]}${oct}`
}

const pages = [
  { id: 'p3', file: join(root, 'public/samples/faure/p3.jpg') },
  { id: 'p4', file: join(root, 'public/samples/faure/p4.jpg') },
  { id: 'p5', file: join(root, 'public/samples/faure/p5.jpg') },
  { id: 'not-score', file: join(root, 'public/samples/not-score.png') },
  { id: 'satb-clean', file: join(root, 'public/samples/satb-clean.png') },
]

const browser = await chromium.launch({ headless: true })
const summary = []

try {
  for (const sample of pages) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    page.setDefaultTimeout(300_000)
    await page.addInitScript((payload) => {
      localStorage.setItem('choir-sight-progress-v1', JSON.stringify(payload))
      try {
        indexedDB.deleteDatabase('choir-sight-score-v1')
      } catch {
        /* ignore */
      }
      window.__CHOIR_SCORE_PROBE__ = true
    }, progressPayload('bass'))

    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 })
    await page.getByTestId('sing-from-score').click()
    await page.getByTestId('sheet-score-view').waitFor()
    await page.getByTestId('sheet-file-input').setInputFiles(sample.file)

    await page.waitForFunction(
      () =>
        document.querySelector('[data-testid="sheet-ready"]') ||
        document.querySelector('[data-testid="sheet-reject"]'),
      { timeout: 240_000 },
    )

    const ready = (await page.getByTestId('sheet-ready').count()) > 0
    const probe = await page.evaluate(() => window.__choirSightScoreProbe ?? null)
    const ui = ready
      ? {
          title: ((await page.getByTestId('sheet-title').textContent()) || '').trim(),
          parts: ((await page.getByTestId('sheet-parts-list').textContent()) || '').trim(),
        }
      : {
          heading: ((await page.getByTestId('sheet-reject-heading').textContent()) || '').trim(),
          message: ((await page.getByTestId('sheet-reject-message').textContent()) || '').trim(),
          tip: ((await page.getByTestId('sheet-reject-tip').textContent()) || '').trim(),
        }

    const shot = join(outDir, `${sample.id}-result.png`)
    await page.screenshot({ path: shot, fullPage: true })
    copyFileSync(shot, join(art, `faure-probe-${sample.id}.png`))

    const entry = {
      id: sample.id,
      ready,
      ui,
      probeSummary: probe
        ? {
            reason: probe.reason ?? null,
            partNames: probe.partNames ?? null,
            staves: probe.staves ?? null,
            xmlBytes: probe.xmlBytes ?? null,
            layout: probe.score?.layout ?? null,
            measureCount: probe.score?.measureCount ?? null,
            eventCount: probe.score?.events?.length ?? null,
            byPartCounts: probe.score
              ? Object.fromEntries(
                  Object.entries(probe.score.byPart).map(([k, v]) => [k, v.length]),
                )
              : null,
            bassFirst: (probe.score?.byPart?.bass ?? [])
              .slice(0, 8)
              .map((n) => ({ m: n.measure, midi: n.midi, name: midiLabel(n.midi) })),
            tenorFirst: (probe.score?.byPart?.tenor ?? [])
              .slice(0, 8)
              .map((n) => ({ m: n.measure, midi: n.midi, name: midiLabel(n.midi) })),
            logTail: String(probe.log ?? '').slice(-500),
          }
        : null,
    }
    summary.push(entry)
    console.log(JSON.stringify(entry, null, 2))
    if (probe?.xml) {
      writeFileSync(join(outDir, `${sample.id}.musicxml`), probe.xml)
    }
    await context.close()
  }
} finally {
  await browser.close()
}

writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2))
writeFileSync(join(art, 'faure-probe-summary.json'), JSON.stringify(summary, null, 2))
console.log('PROBE DONE', outDir)
