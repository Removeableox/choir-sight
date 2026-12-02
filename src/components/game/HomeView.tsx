import { useMemo, useState, type ReactNode } from 'react'
import {
  BarChart3,
  Calendar,
  Crosshair,
  Flame,
  HelpCircle,
  Info,
  Lock,
  Map,
  MoveVertical,
  Play,
  ScanLine,
  Settings,
  Share2,
  Star,
  Trophy,
  Unlock,
} from 'lucide-react'
import {
  ACHIEVEMENTS,
  appDateKey,
  formatPracticeDuration,
  rankFromXp,
  todayGoalProgress,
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
  onLines?: () => void
  onSheet?: () => void
  onWeakSpots?: () => void
  onStats?: () => void
  onTrophies: () => void
  onSettings?: () => void
  onHelp?: () => void
  onAbout?: () => void
  onToggleUnlockAll: () => void
  onSignIn?: () => void
  onToast?: (text: string, tone?: 'info' | 'error' | 'success') => void
  onDismissGoalNotice: () => void
  goalJustReached?: boolean
}

export function HomeView({
  progress,
  levels,
  isUnlocked,
  mastery,
  onStartLevel,
  onDaily,
  onFree,
  onLines,
  onSheet,
  onWeakSpots,
  onStats,
  onTrophies,
  onSettings,
  onHelp,
  onAbout,
  onToggleUnlockAll,
  onSignIn,
  onToast,
  onDismissGoalNotice,
  goalJustReached,
}: HomeViewProps) {
  const rank = rankFromXp(progress.xp)
  const xp = xpProgressInLevel(progress.xp)
  const today = appDateKey()
  const dailyNum = Number(today.replace(/-/g, '').slice(-4))
  const goal = todayGoalProgress(progress.practiceByDay, progress.dailyGoalMinutes, today)
  const todayMs = goal.todayMs
  const part = VOICE_PARTS[progress.preferredPart]
  const [shareMsg, setShareMsg] = useState<string | null>(null)

  const unlockedCount = useMemo(
    () => ACHIEVEMENTS.filter((a) => progress.achievements[a.id]).length,
    [progress.achievements],
  )
  const weakSpots = useMemo(
    () => (mastery ? topWeakSpots(mastery, 3).filter((w) => w.part === progress.preferredPart) : []),
    [mastery, progress.preferredPart],
  )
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
  const goalLine = goal.reached
    ? 'Practice goal met'
    : `${todayMinWhole}/${progress.dailyGoalMinutes} min toward goal`

  const weakMeta = weakSpots.length
    ? `${weakSpots.length} to drill`
    : weakSpotHistoryReady
      ? 'Looking good'
      : 'Need a few locks'

  const onShare = async () => {
    const result = await shareApp()
    const msg =
      result === 'shared' ? 'Shared!' : result === 'copied' ? 'Link copied' : 'Could not share'
    // One confirmation only: green line under the gallery — never a floating toast
    // (that covered Free Practice / Weak Spots on phone).
    setShareMsg(msg)
    window.setTimeout(() => setShareMsg(null), 2200)
  }

  return (
    <div className="game-home" data-testid="home-view">
      <div className="home-top-row">
        {onSignIn && onToast && <ProfileChip onSignIn={onSignIn} onToast={onToast} />}
      </div>

      <header className="home-hero panel-game">
        <div>
          <p className="eyebrow">Choir Sight · Season Dive</p>
          <h1 className="home-title">Hold Your Part</h1>
          <p className="home-sub home-sub-full">
            Sight-read, lock the pitch, survive the choir — daily runs, combos, and section pride.
          </p>
          <p className="home-sub home-sub-phone">
            Sight-read, lock the pitch, survive the choir.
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

      <section className="daily-feature panel-game" data-testid="daily-feature">
        <div className="daily-feature-main">
          <p className="eyebrow">
            <Calendar size={14} /> Daily Run #{dailyNum}
          </p>
          <h2>7-Card Gauntlet</h2>
          <p className="daily-date" data-testid="daily-date">
            {today} · same seed for everyone today
          </p>
          <ul className="daily-meta" aria-label="Daily run status">
            <li className="daily-chip pill-fire" data-testid="streak-label">
              <Flame size={14} aria-hidden />
              {progress.dailyStreak > 0 ? `${progress.dailyStreak}d streak` : 'Hit today’s goal'}
            </li>
            <li className="daily-chip daily-best">
              Best today:{' '}
              {progress.todayBestScore > 0 ? `${progress.todayBestScore} pts` : '—'}
              {progress.todayBestStars > 0 ? ` · ${progress.todayBestStars}★` : ''}
            </li>
            <li className="daily-chip daily-goal-line" data-testid="goal-progress-label">
              {goalJustReached || goal.reached ? '★ Practice goal met — streak safe' : goalLine}
            </li>
          </ul>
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

      {!progress.goalStreakNoticeSeen && progress.dailyStreak > 0 && (
        <div className="goal-migrate-note" data-testid="goal-streak-notice" role="status">
          <p>
            Your {progress.dailyStreak}-day streak carried over. Streaks now count days you hit your
            practice-time goal — change the goal anytime in Settings.
          </p>
          <button type="button" className="btn-game btn-slim" onClick={onDismissGoalNotice}>
            Got it
          </button>
        </div>
      )}

      <section className="home-gallery" data-testid="home-gallery" aria-label="Practice and tools">
        <div className="gallery-practice" data-testid="gallery-practice">
          <p className="gallery-label">Practice</p>
          <div className="gallery-practice-grid">
            <GalleryCard
              testId="free-practice"
              tone="practice"
              icon={<Play size={22} />}
              title="Free Practice"
              blurb="Open mic, any key — warm up your ear"
              meta={formatPracticeDuration(todayMs) + ' today'}
              onOpen={onFree}
            />
            {onLines && (
              <GalleryCard
                testId="steps-jumps"
                tone="practice"
                icon={<MoveVertical size={22} />}
                title="Steps & jumps"
                blurb="Short lines — lock each note as you move"
                meta="3–5 notes"
                onOpen={onLines}
              />
            )}
            {onSheet && (
              <GalleryCard
                testId="sing-from-score"
                tone="practice"
                icon={<ScanLine size={22} />}
                title="Sing from a score"
                blurb="Upload a choir page and practice your part"
                meta="Photo or PDF"
                onOpen={onSheet}
              />
            )}
            {onWeakSpots && (
              <GalleryCard
                testId="weak-spots"
                tone="practice"
                icon={<Crosshair size={22} />}
                title="Weak Spots"
                blurb="Drill the notes that still trip you up"
                meta={weakMeta}
                onOpen={onWeakSpots}
              />
            )}
          </div>
        </div>

        <div className="gallery-tools" data-testid="gallery-tools">
          <p className="gallery-label">Tools</p>
          <div className="gallery-tools-grid">
            {onStats && (
              <GalleryCard
                testId="open-stats"
                tone="tool"
                icon={<BarChart3 size={20} />}
                title="Stats"
                blurb="Locks, mastery, and how your ear is growing"
                meta={`${progress.totalLocks} locks`}
                onOpen={onStats}
              />
            )}
            <GalleryCard
              testId="open-trophies"
              tone="tool"
              icon={<Trophy size={20} />}
              title="Trophies"
              blurb="Earn badges as you lock, streak, and clear levels"
              meta={`${unlockedCount}/${ACHIEVEMENTS.length} earned`}
              onOpen={onTrophies}
            />
            <GalleryCard
              testId="share-app"
              tone="tool"
              icon={<Share2 size={20} />}
              title="Share app"
              blurb="Send Choir Sight to a section mate"
              onOpen={() => void onShare()}
            />
            {onHelp && (
              <GalleryCard
                testId="open-help"
                tone="tool"
                icon={<HelpCircle size={20} />}
                title="Help"
                blurb="How locking, stars, and the choir work"
                onOpen={onHelp}
              />
            )}
            {onAbout && (
              <GalleryCard
                testId="open-about"
                tone="tool"
                icon={<Info size={20} />}
                title="About"
                blurb="What this app is and who it’s for"
                onOpen={onAbout}
              />
            )}
            {onSettings && (
              <GalleryCard
                testId="open-settings-home"
                tone="tool"
                icon={<Settings size={20} />}
                title="Settings"
                blurb="Voice part, distractor, and daily practice goal"
                meta={`${progress.dailyGoalMinutes} min goal`}
                onOpen={onSettings}
              />
            )}
          </div>
        </div>
      </section>
      {shareMsg && (
        <p className="share-toast" role="status" data-testid="share-toast">
          {shareMsg}
        </p>
      )}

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
    </div>
  )
}

function GalleryCard({
  testId,
  icon,
  title,
  blurb,
  meta,
  onOpen,
  tone = 'practice',
}: {
  testId: string
  icon: ReactNode
  title: string
  blurb: string
  meta?: string
  onOpen: () => void
  tone?: 'practice' | 'tool'
}) {
  return (
    <button
      type="button"
      className={`gallery-card gallery-card--${tone}`}
      onClick={onOpen}
      data-testid={testId}
      aria-label={title}
    >
      <span className="gallery-card-icon" aria-hidden>
        {icon}
      </span>
      <strong className="gallery-card-title">{title}</strong>
      <p className="gallery-card-blurb">{blurb}</p>
      {meta ? <span className="gallery-card-meta">{meta}</span> : null}
    </button>
  )
}
