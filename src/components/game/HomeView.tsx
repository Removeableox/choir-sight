import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  BarChart3,
  Calendar,
  ChevronRight,
  Crosshair,
  Flame,
  HelpCircle,
  Info,
  Lock,
  Map,
  Mic,
  Play,
  Settings,
  Share2,
  Star,
  Target,
  Trophy,
  Unlock,
} from 'lucide-react'
import {
  ACHIEVEMENTS,
  appDateKey,
  describeTrophyProgress,
  formatPracticeDuration,
  nextTrophy,
  rankFromXp,
  sumPracticeMs,
  todayGoalProgress,
  weekDateKeys,
  xpProgressInLevel,
  type LevelConfig,
  type PlayerProgress,
} from '../../lib/game'
import { topWeakSpots } from '../../lib/mastery/engine'
import type { MasteryState } from '../../lib/mastery/types'
import { VOICE_PARTS } from '../../lib/music/parts'
import { shareApp } from '../../lib/share/shareApp'
import { ProfileChip } from './ProfileChip'

interface HomeViewProps {
  progress: PlayerProgress
  levels: LevelConfig[]
  isUnlocked: (id: number) => boolean
  mastery?: MasteryState
  onStartLevel: (id: number) => void
  onDaily: () => void
  onFree: () => void
  onWeakSpots?: () => void
  onStats?: () => void
  onTrophies: () => void
  onSettings?: () => void
  onHelp?: () => void
  onAbout?: () => void
  onToggleUnlockAll: () => void
  onSignIn?: () => void
  onToast?: (text: string, tone?: 'info' | 'error' | 'success') => void
  onSetDailyGoal: (minutes: number) => void
  onDismissGoalNotice: () => void
  goalJustReached?: boolean
}

const GOAL_PRESETS = [5, 10, 15, 20]

function formatGoalClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  if (m >= 60) {
    const h = Math.floor(m / 60)
    return `${h}h ${m % 60}m`
  }
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function HomeView({
  progress,
  levels,
  isUnlocked,
  mastery,
  onStartLevel,
  onDaily,
  onFree,
  onWeakSpots,
  onStats,
  onTrophies,
  onSettings,
  onHelp,
  onAbout,
  onToggleUnlockAll,
  onSignIn,
  onToast,
  onSetDailyGoal,
  onDismissGoalNotice,
  goalJustReached,
}: HomeViewProps) {
  const rank = rankFromXp(progress.xp)
  const xp = xpProgressInLevel(progress.xp)
  const today = appDateKey()
  const goal = todayGoalProgress(progress.practiceByDay, progress.dailyGoalMinutes, today)
  const weekMs = sumPracticeMs(progress.practiceByDay, weekDateKeys(today))
  const todayMs = goal.todayMs
  const part = VOICE_PARTS[progress.preferredPart]
  const [goalEditor, setGoalEditor] = useState(false)
  const [customGoal, setCustomGoal] = useState(String(progress.dailyGoalMinutes))
  const [shareMsg, setShareMsg] = useState<string | null>(null)
  const [celebrate, setCelebrate] = useState(false)

  useEffect(() => {
    if (goalJustReached || goal.reached) {
      setGoalEditor(false)
    }
  }, [goalJustReached, goal.reached])

  useEffect(() => {
    if (!goalJustReached) return
    setCelebrate(true)
    const id = window.setTimeout(() => setCelebrate(false), 4200)
    return () => window.clearTimeout(id)
  }, [goalJustReached])

  const unlockedCount = useMemo(
    () => ACHIEVEMENTS.filter((a) => progress.achievements[a.id]).length,
    [progress.achievements],
  )
  const upcoming = useMemo(() => nextTrophy(progress), [progress])
  const upcomingLine = useMemo(
    () => (upcoming ? describeTrophyProgress(upcoming, progress) : null),
    [upcoming, progress],
  )
  const weakSpots = useMemo(
    () => (mastery ? topWeakSpots(mastery, 3).filter((w) => w.part === progress.preferredPart) : []),
    [mastery, progress.preferredPart],
  )
  /** Enough history to claim “looking good” vs “not enough data yet”. */
  const weakSpotHistoryReady = progress.totalLocks >= 8
  const starsEarned = useMemo(() => {
    let total = 0
    for (const s of Object.values(progress.levelStars)) total += s
    return total
  }, [progress.levelStars])
  const levelsCleared = useMemo(
    () => Object.values(progress.levelStars).filter((s) => s >= 1).length,
    [progress.levelStars],
  )

  const todayMinWhole = Math.floor(todayMs / 60_000)
  const goalSubtitle = goal.reached
    ? 'Today’s goal reached — streak safe'
    : `${todayMinWhole} / ${progress.dailyGoalMinutes} min today`

  const onShare = async () => {
    const result = await shareApp()
    const msg =
      result === 'shared' ? 'Shared!' : result === 'copied' ? 'Link copied' : 'Could not share'
    setShareMsg(msg)
    onToast?.(msg, result === 'failed' ? 'error' : 'success')
    window.setTimeout(() => setShareMsg(null), 1800)
  }

  const saveCustomGoal = () => {
    const n = Number(customGoal)
    if (!Number.isFinite(n) || n < 1) {
      onToast?.('Pick a goal of at least 1 minute', 'error')
      return
    }
    onSetDailyGoal(n)
    setGoalEditor(false)
    onToast?.(`Daily goal set to ${Math.round(n)} min`, 'success')
  }

  const showCelebration = celebrate || (goalJustReached && goal.reached)

  return (
    <div className="game-home" data-testid="home-view">
      <div className="home-top-row">
        {onSignIn && onToast && <ProfileChip onSignIn={onSignIn} onToast={onToast} />}
      </div>

      <header className="home-hero panel-game">
        <div>
          <p className="eyebrow">Choir Sight</p>
          <h1 className="home-title">Hold Your Part</h1>
          <p className="home-sub">
            Sight-read, lock the pitch, build your streak — practice time that actually counts.
          </p>
          <p className="home-part" data-testid="home-preferred-part">
            Singing as <strong>{part.label}</strong>
          </p>
        </div>
        <div className="rank-card" data-testid="rank-card">
          <div className="rank-badge">{rank.title}</div>
          <p className="rank-bearing">{rank.bearing}</p>
          <div className="xp-row">
            <span>LVL {xp.level}</span>
            <div className="xp-track">
              <div className="xp-fill" style={{ width: `${Math.round(xp.ratio * 100)}%` }} />
            </div>
            <span className="xp-num">{progress.xp} XP</span>
          </div>
        </div>
      </header>

      <section
        className={`hub-goal panel-game ${goal.reached || showCelebration ? 'goal-met' : ''} ${showCelebration ? 'goal-celebrate-pulse' : ''}`}
        data-testid="daily-goal-card"
        aria-label="Daily practice goal"
      >
        <div className="hub-goal-head">
          <div className="hub-goal-title">
            <Flame size={22} className="hub-flame" aria-hidden />
            <div>
              <h2 data-testid="streak-label">
                {progress.dailyStreak > 0
                  ? `${progress.dailyStreak}-day streak`
                  : 'Start your streak'}
              </h2>
              <p data-testid="goal-progress-label">{goalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-game btn-slim"
            data-testid="edit-daily-goal"
            onClick={() => {
              setCustomGoal(String(progress.dailyGoalMinutes))
              setGoalEditor((v) => !v)
            }}
          >
            <Target size={16} />
            Goal
          </button>
        </div>
        <div
          className="goal-track"
          role="progressbar"
          aria-valuenow={Math.round(goal.ratio * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Today’s practice toward daily goal"
        >
          <div className="goal-fill" style={{ width: `${Math.round(goal.ratio * 100)}%` }} />
        </div>
        <p className="goal-clock" data-testid="goal-clock">
          {formatGoalClock(todayMs)} / {progress.dailyGoalMinutes}:00
        </p>

        {(goal.reached || showCelebration) && (
          <div
            className={`goal-celebration ${showCelebration ? 'goal-celebration-hot' : ''}`}
            data-testid="goal-reached-banner"
            role="status"
          >
            <span className="goal-celebration-emoji" aria-hidden>
              ★
            </span>
            <div>
              <strong>{showCelebration ? 'Daily goal reached!' : 'Goal complete for today'}</strong>
              <p>
                {showCelebration
                  ? 'Streak safe — nice work. See you tomorrow.'
                  : 'Streak safe for today — come back tomorrow to keep it going.'}
              </p>
            </div>
          </div>
        )}

        {goalEditor && !goal.reached && !showCelebration && (
          <div className="goal-editor" data-testid="daily-goal-settings">
            <p className="goal-editor-label">Daily practice goal</p>
            <div className="goal-presets">
              {GOAL_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`btn-game btn-slim ${progress.dailyGoalMinutes === m ? 'primary' : ''}`}
                  data-testid={`goal-preset-${m}`}
                  onClick={() => {
                    onSetDailyGoal(m)
                    setCustomGoal(String(m))
                    onToast?.(`Daily goal set to ${m} min`, 'success')
                  }}
                >
                  {m} min
                </button>
              ))}
            </div>
            <label className="goal-custom">
              <span>Custom (minutes)</span>
              <div className="goal-custom-row">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customGoal}
                  onChange={(e) => setCustomGoal(e.target.value)}
                  data-testid="goal-custom-input"
                  aria-label="Custom daily goal in minutes"
                />
                <button type="button" className="btn-game primary btn-slim" onClick={saveCustomGoal}>
                  Save
                </button>
              </div>
            </label>
            <p className="settings-hint">
              Changing your goal mid-day keeps today’s practice. If you’ve already hit today’s goal,
              your streak stays.
            </p>
          </div>
        )}
        {!progress.goalStreakNoticeSeen && progress.dailyStreak > 0 && (
          <div className="goal-migrate-note" data-testid="goal-streak-notice" role="status">
            <p>
              Your {progress.dailyStreak}-day streak carried over. From now on, streaks count days
              you hit your practice-time goal — not just finishing a Daily Run.
            </p>
            <button type="button" className="btn-game btn-slim" onClick={onDismissGoalNotice}>
              Got it
            </button>
          </div>
        )}
      </section>

      <div className="hub-rows" data-testid="hub-rows">
        <HubRow
          testId="hub-free"
          legacyTestId="free-practice"
          icon={<Mic size={22} />}
          title="Free Practice"
          blurb="Open mic, any key — warm up your ear"
          stats={[
            { label: 'Today', value: formatPracticeDuration(todayMs) },
            { label: 'This week', value: formatPracticeDuration(weekMs) },
            { label: 'All time', value: formatPracticeDuration(progress.practiceMsAllTime) },
          ]}
          cta="Practice"
          onOpen={onFree}
        />
        {onWeakSpots && (
          <HubRow
            testId="hub-weak"
            legacyTestId="weak-spots"
            icon={<Crosshair size={22} />}
            title="Weak Spots"
            blurb={
              weakSpots.length
                ? 'Drill the notes that still trip you up'
                : weakSpotHistoryReady
                  ? 'No standout weak spots yet — keep singing'
                  : 'Sing a few notes and we’ll find them'
            }
            stats={
              weakSpots.length
                ? weakSpots.slice(0, 2).map((w) => ({
                    label: w.headline,
                    value: w.traits || 'Needs work',
                  }))
                : weakSpotHistoryReady
                  ? [{ label: 'Status', value: 'Looking good' }]
                  : [{ label: 'Status', value: 'Need a few locks first' }]
            }
            cta="Drill"
            onOpen={onWeakSpots}
          />
        )}
        {onStats && (
          <HubRow
            testId="hub-stats"
            legacyTestId="open-stats"
            icon={<BarChart3 size={22} />}
            title="Stats"
            blurb="Locks, mastery, and how your ear is growing"
            stats={[
              { label: 'Locks', value: String(progress.totalLocks) },
              { label: 'Clean', value: String(progress.cleanLocks) },
              {
                label: 'Session',
                value: formatPracticeDuration(progress.lastSessionPracticeMs),
              },
            ]}
            cta="Open"
            onOpen={onStats}
          />
        )}
        <HubRow
          testId="hub-trophies"
          legacyTestId="open-trophies"
          icon={<Trophy size={22} />}
          title="Trophies"
          blurb={
            upcoming ? `Next up: ${upcoming.title}` : 'Collection complete — legend status'
          }
          stats={[
            { label: 'Earned', value: `${unlockedCount}/${ACHIEVEMENTS.length}` },
            ...(upcoming && upcomingLine
              ? [{ label: 'Next', value: upcomingLine }]
              : []),
          ]}
          cta="Collection"
          onOpen={onTrophies}
        />
      </div>

      <section className="daily-feature panel-game" data-testid="daily-feature">
        <div className="daily-feature-main">
          <p className="eyebrow">
            <Calendar size={14} /> Daily Run
          </p>
          <h2>7-Card Gauntlet</h2>
          <p className="daily-date" data-testid="daily-date">
            {today} · same seed for everyone today
          </p>
          <div className="daily-meta">
            <span className="pill-fire">
              <Flame size={14} />{' '}
              {progress.dailyStreak > 0 ? `${progress.dailyStreak}d streak` : 'Hit today’s goal'}
            </span>
            <span className="daily-best">
              Best today: {progress.todayBestScore > 0 ? `${progress.todayBestScore} pts` : '—'}
              {progress.todayBestStars > 0 ? ` · ${progress.todayBestStars}★` : ''}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="btn-game primary daily-start"
          onClick={onDaily}
          data-testid="daily-run"
        >
          <Play size={18} /> Start Daily
        </button>
      </section>

      <section className="panel-game level-map" data-testid="level-map">
        <div className="level-map-head">
          <div className="level-map-titles">
            <h2>
              <Map size={18} /> Campaign Levels
            </h2>
            <p className="campaign-meta">
              {levelsCleared}/10 cleared · {starsEarned}★
            </p>
          </div>
          <button
            type="button"
            className="linkish unlock-all-btn"
            onClick={onToggleUnlockAll}
            data-testid="unlock-all"
            aria-pressed={progress.unlockAll}
          >
            {progress.unlockAll ? (
              <>
                <Unlock size={14} />
                <span>Unlock All ON</span>
              </>
            ) : (
              <>
                <Lock size={14} />
                <span>Unlock All</span>
              </>
            )}
          </button>
        </div>
        <div className="level-grid">
          {levels.map((level) => {
            const unlocked = isUnlocked(level.id)
            const stars = progress.levelStars[String(level.id)] ?? 0
            return (
              <button
                key={level.id}
                type="button"
                className={`level-tile ${unlocked ? 'open' : 'locked'} diff-${level.difficulty}`}
                disabled={!unlocked}
                onClick={() => onStartLevel(level.id)}
                data-testid={`level-${level.id}`}
                data-unlocked={unlocked ? '1' : '0'}
                data-stars={stars}
                aria-label={`${level.title}${unlocked ? '' : ' locked'}`}
              >
                <div className="level-top">
                  <span className="level-num">{level.id}</span>
                  {!unlocked && <Lock size={14} data-testid={`level-${level.id}-lock`} />}
                  {unlocked && (
                    <span className="star-row" data-testid={`level-${level.id}-stars`}>
                      {Array.from({ length: 3 }, (_, i) => (
                        <Star
                          key={i}
                          size={12}
                          className={i < stars ? 'star-on' : 'star-off'}
                          fill={i < stars ? 'currentColor' : 'none'}
                        />
                      ))}
                    </span>
                  )}
                </div>
                <strong>{level.title}</strong>
                <p>{level.blurb}</p>
                <span className="diff-pill">Diff {level.difficulty}/5</span>
              </button>
            )
          })}
        </div>
      </section>

      <nav className="home-utility" aria-label="More">
        <button
          type="button"
          className="btn-game"
          onClick={() => void onShare()}
          data-testid="share-app"
        >
          <Share2 size={16} /> Share app
        </button>
        {onHelp && (
          <button type="button" className="btn-game" onClick={onHelp} data-testid="open-help">
            <HelpCircle size={16} /> Help
          </button>
        )}
        {onAbout && (
          <button type="button" className="btn-game" onClick={onAbout} data-testid="open-about">
            <Info size={16} /> About
          </button>
        )}
        {onSettings && (
          <button
            type="button"
            className="btn-game"
            onClick={onSettings}
            data-testid="open-settings-home"
          >
            <Settings size={16} /> Settings
          </button>
        )}
      </nav>
      {shareMsg && (
        <p className="share-toast" role="status" data-testid="share-toast">
          {shareMsg}
        </p>
      )}
    </div>
  )
}

function HubRow({
  testId,
  legacyTestId,
  icon,
  title,
  blurb,
  stats,
  cta,
  onOpen,
}: {
  testId: string
  legacyTestId: string
  icon: ReactNode
  title: string
  blurb: string
  stats: { label: string; value: string }[]
  cta: string
  onOpen: () => void
}) {
  return (
    <article className="hub-row panel-game" data-testid={testId}>
      <div className="hub-row-main">
        <div className="hub-row-icon" aria-hidden>
          {icon}
        </div>
        <div className="hub-row-copy">
          <h3>{title}</h3>
          <p>{blurb}</p>
          <ul className="hub-stats">
            {stats.map((s) => (
              <li key={s.label}>
                <span className="hub-stat-label">{s.label}</span>
                <strong>{s.value}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <button
        type="button"
        className="btn-game primary hub-cta"
        onClick={onOpen}
        data-testid={legacyTestId}
        aria-label={`${cta} — ${title}`}
      >
        {cta}
        <ChevronRight size={16} />
      </button>
    </article>
  )
}
