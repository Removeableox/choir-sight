import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  Crosshair,
  Flame,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  PRACTICE_CATEGORY_COLORS,
  PRACTICE_CATEGORY_LABELS,
  buildPracticeStats,
  calendarRangeHint,
  dateKeyWeekday,
  formatDayLabel,
  formatPracticeAverage,
  formatPracticeDuration,
  heatmapMonthLabels,
  type PlayerProgress,
  type StatsRange,
} from '../../lib/game'
import { VOICE_PARTS } from '../../lib/music/parts'
import { formatPitchName } from '../../lib/music/pitch'
import type { PartId } from '../../lib/music/types'
import { staffPositionLabel, stripPracticeSync, topWeakSpots } from '../../lib/mastery/engine'
import type { MasteryState } from '../../lib/mastery/types'

interface StatsViewProps {
  progress: PlayerProgress
  mastery: MasteryState
  partId: PartId
  onBack: () => void
  onDrill: () => void
}

const RANGES: { id: StatsRange; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'all', label: 'All' },
]

function masteryColor(m: number): string {
  if (m < 0.35) return '#ff5d6c'
  if (m < 0.55) return '#f0b429'
  if (m < 0.75) return '#3de0c5'
  return '#2fdd8a'
}

function heatFill(level: 0 | 1 | 2 | 3 | 4): string {
  if (level === 0) return '#121a30'
  if (level === 1) return '#1a3a4a'
  if (level === 2) return '#1f6b5c'
  if (level === 3) return '#2bbf8a'
  return '#3dffb0'
}

export function StatsView({ progress, mastery, partId, onBack, onDrill }: StatsViewProps) {
  const part = VOICE_PARTS[partId]
  const [range, setRange] = useState<StatsRange>('week')

  const stats = useMemo(
    () =>
      buildPracticeStats({
        practiceByDay: progress.practiceByDay,
        practiceMsAllTime: progress.practiceMsAllTime,
        practiceByCategory: progress.practiceByCategory,
        practiceCategoryByDay: progress.practiceCategoryByDay,
        dailyGoalMinutes: progress.dailyGoalMinutes,
        dailyStreak: progress.dailyStreak,
        longestGoalStreak: progress.longestGoalStreak,
        range,
      }),
    [progress, range],
  )

  const clean = useMemo(() => stripPracticeSync(mastery), [mastery])
  const cells = useMemo(() => {
    const out: Array<{ midi: number; mastery: number; attempts: number }> = []
    for (let m = part.minMidi; m <= part.maxMidi; m++) {
      const cell = clean.byPitch[`${partId}:${m}`]
      out.push({ midi: m, mastery: cell?.mastery ?? 0.2, attempts: cell?.attempts ?? 0 })
    }
    return out
  }, [clean, partId, part.minMidi, part.maxMidi])

  const weak = topWeakSpots(clean, 5).filter((w) => !w.part || w.part === partId)
  const allPitch = Object.values(clean.byPitch).filter((c) => c.part === partId)
  const totalAttempts = allPitch.reduce((a, c) => a + c.attempts, 0)
  const masteryEmpty = totalAttempts === 0
  const timeEmpty = stats.allTimeMs <= 0 && stats.rangeTotalMs <= 0
  const totalSlips = allPitch.reduce((a, c) => a + c.slips, 0)
  const slipRate = totalAttempts ? totalSlips / totalAttempts : 0
  const avgLock =
    allPitch.reduce((a, c) => a + c.sumLockMs, 0) /
    Math.max(1, allPitch.reduce((a, c) => a + c.hits, 0))
  const accuracy = allPitch.reduce((a, c) => a + c.hits, 0) / Math.max(1, totalAttempts)

  const barMax = Math.max(1, ...stats.barSeries.map((b) => b.ms), 60_000)
  const categoryTotal = stats.categories.reduce((s, c) => s + c.ms, 0)
  const monthLabels =
    range === 'year' || range === 'all' ? heatmapMonthLabels(stats.heatmapWeeks) : []
  const showMonthLabels = monthLabels.some(Boolean)
  const contribWrapRef = useRef<HTMLDivElement | null>(null)

  // Hide month labels and week columns that would hard-clip at the scrollport edge
  // (e.g. “Ma”, or a half-visible green day square).
  useEffect(() => {
    const wrap = contribWrapRef.current
    if (!wrap || range === 'week') return

    const sync = () => {
      const wr = wrap.getBoundingClientRect()
      const pad = 0.5
      const weeks = [...wrap.querySelectorAll<HTMLElement>('.contrib-week')]
      const monthSpans = [...wrap.querySelectorAll<HTMLElement>('.contrib-months span')]
      weeks.forEach((week, i) => {
        const r = week.getBoundingClientRect()
        const intersects = r.left < wr.right && r.right > wr.left
        const fully = r.left >= wr.left - pad && r.right <= wr.right + pad
        // Partial columns at either scroll edge stay invisible (still take scroll space).
        week.style.visibility = !intersects || fully ? 'visible' : 'hidden'
        const span = monthSpans[i]
        if (span?.classList.contains('has-month')) {
          const sr = span.getBoundingClientRect()
          const labelFully = sr.left >= wr.left - pad && sr.right <= wr.right + pad
          // Hide “Ma” / clipped month names even when their week column still fits.
          span.style.visibility = !intersects || (fully && labelFully) ? 'visible' : 'hidden'
        }
      })
    }

    sync()
    wrap.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    ro?.observe(wrap)
    return () => {
      wrap.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
      ro?.disconnect()
    }
  }, [showMonthLabels, monthLabels, range, stats.heatmapWeeks.length])

  return (
    <div className="stats-shell" data-testid="stats-view">
      <header className="stats-head panel-game">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back to home">
          <ArrowLeft size={18} />
        </button>
        <div className="stats-head-copy">
          <p className="eyebrow">Practice</p>
          <h1>Your stats</h1>
        </div>
        <button
          type="button"
          className="btn-game primary stats-drill-btn"
          onClick={onDrill}
          data-testid="drill-weak"
          disabled={masteryEmpty}
        >
          <Crosshair size={16} /> Drill weak spots
        </button>
      </header>

      <div
        className="stats-range"
        role="tablist"
        aria-label="Time range"
        data-testid="stats-range"
      >
        {RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            aria-selected={range === r.id}
            className={`stats-range-btn ${range === r.id ? 'active' : ''}`}
            data-testid={`stats-range-${r.id}`}
            onClick={() => setRange(r.id)}
          >
            {r.label}
          </button>
        ))}
      </div>

      {timeEmpty ? (
        <section className="panel-game stats-empty-hero" data-testid="stats-time-empty">
          <Sparkles size={28} aria-hidden />
          <h2>No practice time yet</h2>
          <p>
            Start a Daily Run, campaign level, Free Practice, Weak Spots, or Sing from a
            score. Active singing
            time lights up this page — totals, calendars, and how you spend each minute.
          </p>
          <button type="button" className="btn-game primary" onClick={onBack}>
            Back to home
          </button>
        </section>
      ) : (
        <>
          <section className="stats-summary" data-testid="stats-summary">
            <article className="stats-kpi panel-game">
              <span className="stats-kpi-label">
                <Clock3 size={14} /> Total
              </span>
              <strong data-testid="stats-range-total">
                {formatPracticeDuration(stats.rangeTotalMs)}
              </strong>
              <p>{range === 'week' ? 'This week' : range === 'month' ? 'Last 30 days' : range === 'year' ? 'Last year' : 'All time'}</p>
            </article>
            <article className="stats-kpi panel-game">
              <span className="stats-kpi-label">
                <TrendingUp size={14} /> Avg day
              </span>
              <strong>{formatPracticeAverage(stats.avgPerActiveDayMs)}</strong>
              <p>On days you practiced</p>
            </article>
            <article className="stats-kpi panel-game">
              <span className="stats-kpi-label">
                <Flame size={14} /> Goal streak
              </span>
              <strong data-testid="stats-goal-streak">
                {stats.currentGoalStreak > 0 ? `${stats.currentGoalStreak}d` : '—'}
              </strong>
              <p>Best {stats.longestGoalStreak || 0}d</p>
            </article>
            <article className="stats-kpi panel-game">
              <span className="stats-kpi-label">
                <CalendarDays size={14} /> Active days
              </span>
              <strong>{stats.daysWithPractice}</strong>
              <p>
                {stats.practiceDayStreak > 0
                  ? `${stats.practiceDayStreak}d practice streak`
                  : 'Start a streak'}
              </p>
            </article>
          </section>

          <section className="panel-game stats-bars" data-testid="stats-bars">
            <div className="stats-section-head">
              <h2>Practice time</h2>
              <p className="settings-hint">
                {range === 'year' || (range === 'all' && (stats.barSeries[0]?.bucket === 'month'))
                  ? 'Monthly totals · daily detail is on the calendar below'
                  : range === 'month'
                    ? 'Each bar is one day'
                    : `Today ${formatPracticeDuration(stats.todayMs)} · Week ${formatPracticeDuration(stats.weekMs)} · Month ${formatPracticeDuration(stats.monthMs)}`}
              </p>
            </div>
            <div
              className={`practice-bar-chart practice-bar-chart--${range}`}
              role="img"
              aria-label="Practice time bar chart"
              data-bucket={stats.barSeries[0]?.bucket ?? 'day'}
            >
              {stats.barSeries.map((b) => {
                const hasTime = b.ms > 0
                const h = hasTime ? Math.max(8, Math.round((b.ms / barMax) * 100)) : 0
                const tipEnd = b.endDateKey && b.endDateKey !== b.dateKey ? `–${b.endDateKey}` : ''
                return (
                  <div
                    key={`${b.dateKey}:${b.endDateKey ?? ''}`}
                    className={`practice-bar-col ${b.label ? 'has-label' : 'no-label'} ${hasTime ? 'has-time' : 'is-empty'}`}
                  >
                    <div className={`practice-bar-track ${hasTime ? '' : 'is-empty'}`}>
                      <div
                        className={`practice-bar-fill ${hasTime ? 'has-time' : 'is-empty'}`}
                        style={{ height: hasTime ? `${h}%` : undefined }}
                        title={`${b.dateKey}${tipEnd}: ${formatPracticeDuration(b.ms)}`}
                      />
                    </div>
                    <span className="practice-bar-label">{b.label || '\u00a0'}</span>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="panel-game stats-heatmap-cal" data-testid="practice-heatmap">
            <div className="stats-section-head">
              <h2>
                <CalendarDays size={16} /> Practice calendar
              </h2>
              <p className="settings-hint">{calendarRangeHint(range)}</p>
            </div>
            {range === 'week' ? (
              <div className="week-cal" data-testid="week-calendar">
                <div className="week-cal-row" role="img" aria-label="Last 7 days practice calendar">
                  {stats.heatmap.map((cell) => (
                    <div key={cell.dateKey} className="week-cal-day">
                      <span className="week-cal-dow">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dateKeyWeekday(cell.dateKey)]}
                      </span>
                      <div
                        className="week-cal-cell"
                        style={{ background: heatFill(cell.level) }}
                        title={`${formatDayLabel(cell.dateKey)} · ${formatPracticeDuration(cell.ms)}`}
                        data-level={cell.level}
                        data-date={cell.dateKey}
                      />
                      <span className="week-cal-date">{formatDayLabel(cell.dateKey)}</span>
                    </div>
                  ))}
                </div>
                <div className="contrib-legend" aria-hidden>
                  <span>Less</span>
                  {[0, 1, 2, 3, 4].map((l) => (
                    <i key={l} style={{ background: heatFill(l as 0 | 1 | 2 | 3 | 4) }} />
                  ))}
                  <span>More</span>
                </div>
              </div>
            ) : (
              <div className={`contrib-wrap contrib-wrap--${range}`} ref={contribWrapRef}>
                <div className="contrib-board">
                  <div className="contrib-dows" aria-hidden>
                    {showMonthLabels ? <span className="contrib-dow-spacer" /> : null}
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                      <span key={`${d}-${i}`}>{d}</span>
                    ))}
                  </div>
                  <div className="contrib-grid-stack">
                    {showMonthLabels ? (
                      <div className="contrib-months" aria-hidden>
                        {monthLabels.map((lab, wi) => (
                          <span key={wi} className={lab ? 'has-month' : ''} data-month={lab || undefined}>
                            {lab || '\u00a0'}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <div className="contrib-grid" role="img" aria-label="Practice calendar heatmap">
                      {stats.heatmapWeeks.map((week, wi) => (
                        <div key={wi} className="contrib-week">
                          {week.map((cell) => (
                            <div
                              key={cell.dateKey}
                              className={`contrib-cell ${cell.inRange ? '' : 'out'}`}
                              style={{
                                background: cell.inRange ? heatFill(cell.level) : 'transparent',
                              }}
                              title={
                                cell.inRange
                                  ? `${formatDayLabel(cell.dateKey)} · ${formatPracticeDuration(cell.ms)}`
                                  : undefined
                              }
                              data-level={cell.level}
                              data-date={cell.dateKey}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="contrib-legend" aria-hidden>
                  <span>Less</span>
                  {[0, 1, 2, 3, 4].map((l) => (
                    <i key={l} style={{ background: heatFill(l as 0 | 1 | 2 | 3 | 4) }} />
                  ))}
                  <span>More</span>
                </div>
              </div>
            )}
          </section>

          <section className="panel-game stats-categories" data-testid="stats-categories">
            <div className="stats-section-head">
              <h2>Where time went</h2>
              <p className="settings-hint" data-testid="stats-categories-hint">
                Split by Daily Run, Campaign, Free Practice, Weak Spots, Sing from a
                score, and Steps & jumps.
                {stats.categories.some((c) => c.id === 'other' && c.ms > 0)
                  ? ' Earlier practice is time from before mode tracking.'
                  : ''}
              </p>
            </div>
            {categoryTotal <= 0 ? (
              <p className="settings-hint">No categorized time in this range yet.</p>
            ) : (
              <>
                <div
                  className="category-stack"
                  role="img"
                  aria-label="Practice time by category"
                >
                  {stats.categories.map((c) =>
                    c.ms > 0 ? (
                      <div
                        key={c.id}
                        className="category-stack-seg"
                        style={{
                          width: `${Math.max(2, c.ratio * 100)}%`,
                          background: PRACTICE_CATEGORY_COLORS[c.id],
                        }}
                        title={`${PRACTICE_CATEGORY_LABELS[c.id]}: ${formatPracticeDuration(c.ms)}`}
                      />
                    ) : null,
                  )}
                </div>
                <ul className="category-list">
                  {stats.categories
                    .filter((c) => c.ms > 0)
                    .map((c) => (
                      <li key={c.id} data-testid={`stats-cat-${c.id}`}>
                        <span
                          className="category-dot"
                          style={{ background: PRACTICE_CATEGORY_COLORS[c.id] }}
                        />
                        <div className="category-copy">
                          <strong>{PRACTICE_CATEGORY_LABELS[c.id]}</strong>
                          <span>{Math.round(c.ratio * 100)}%</span>
                        </div>
                        <em>{formatPracticeDuration(c.ms)}</em>
                      </li>
                    ))}
                </ul>
              </>
            )}
          </section>

          <section className="panel-game stats-records" data-testid="stats-records">
            <div className="stats-section-head">
              <h2>
                <Trophy size={16} /> Highlights
              </h2>
            </div>
            <div className="records-grid">
              <div>
                <span>Best day</span>
                <strong data-testid="stats-best-day">
                  {stats.bestDay
                    ? formatPracticeDuration(stats.bestDay.ms)
                    : '—'}
                </strong>
                <p>
                  {stats.bestDay ? formatDayLabel(stats.bestDay.dateKey) : 'Keep practicing'}
                </p>
              </div>
              <div>
                <span>Longest goal streak</span>
                <strong>{stats.longestGoalStreak || 0}d</strong>
                <p>Current {stats.currentGoalStreak || 0}d</p>
              </div>
              <div>
                <span>Most used</span>
                <strong>
                  {stats.topCategory
                    ? PRACTICE_CATEGORY_LABELS[stats.topCategory.id]
                    : '—'}
                </strong>
                <p>
                  {stats.topCategory
                    ? formatPracticeDuration(stats.topCategory.ms)
                    : 'No split yet'}
                </p>
              </div>
              <div>
                <span>All-time</span>
                <strong>{formatPracticeDuration(stats.allTimeMs)}</strong>
                <p>Goal {progress.dailyGoalMinutes} min / day</p>
              </div>
            </div>
          </section>
        </>
      )}

      {masteryEmpty ? (
        <section className="panel-game stats-empty-hero stats-mastery-empty" data-testid="stats-empty">
          <Target size={24} aria-hidden />
          <h2>Pitch map waiting</h2>
          <p>
            Sing a few cards as {part.label}. Your pitch heatmap and weak spots will show up under
            the practice calendar.
          </p>
        </section>
      ) : (
        <>
          <section className="panel-game stats-heatmap" data-testid="mastery-heatmap">
            <h2>
              <Target size={16} /> {part.label} pitch map
            </h2>
            <p className="settings-hint">One cell per pitch in your range. Warmer = needs work.</p>
            <div className="heat-grid" role="img" aria-label="Mastery heatmap over staff range">
              {cells.map((c) => (
                <div
                  key={c.midi}
                  className="heat-cell"
                  style={{ background: masteryColor(c.mastery), opacity: c.attempts ? 1 : 0.35 }}
                  title={`${formatPitchName(c.midi)} · ${staffPositionLabel(partId, c.midi)} · ${Math.round(c.mastery * 100)}% mastery`}
                >
                  <span>{formatPitchName(c.midi)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel-game stats-weak" data-testid="weak-list">
            <h2>
              <Flame size={16} /> Top weak spots
            </h2>
            {weak.length === 0 ? (
              <div className="empty-state">
                <p>Looking solid — no standout weak spots yet. Keep Adaptive on to stay sharp.</p>
              </div>
            ) : (
              <ol className="weak-ol">
                {weak.map((w) => (
                  <li key={w.id}>
                    <div className="weak-row">
                      <div className="weak-copy">
                        <strong>{w.headline}</strong>
                        {w.traits ? <span className="weak-traits">{w.traits}</span> : null}
                      </div>
                      <div
                        className="weak-mastery"
                        aria-label={`${Math.round(w.mastery * 100)} percent mastery`}
                      >
                        <div className="weak-mastery-track">
                          <div
                            className="weak-mastery-bar"
                            style={{ width: `${Math.round(w.mastery * 100)}%` }}
                          />
                        </div>
                        <span>{Math.round(w.mastery * 100)}%</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="panel-game stats-trend" data-testid="stats-trend">
            <h2>
              <TrendingUp size={16} /> Pitch trends
            </h2>
            <div className="trend-grid">
              <div>
                <span>Accuracy</span>
                <strong>{Math.round(accuracy * 100)}%</strong>
              </div>
              <div>
                <span>Octave slips</span>
                <strong>{Math.round(slipRate * 100)}%</strong>
              </div>
              <div>
                <span>Avg lock</span>
                <strong>{totalAttempts ? `${(avgLock / 1000).toFixed(1)}s` : '—'}</strong>
              </div>
              <div>
                <span>Attempts</span>
                <strong>{totalAttempts}</strong>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
