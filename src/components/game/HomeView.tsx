import {
  Calendar,
  Crosshair,
  Flame,
  HelpCircle,
  Info,
  Lock,
  Map,
  Play,
  Settings,
  Share2,
  Star,
  Unlock,
  BarChart3,
} from 'lucide-react'
import { useState } from 'react'
import type { LevelConfig, PlayerProgress } from '../../lib/game'
import { rankFromXp, utcDateKey, xpProgressInLevel } from '../../lib/game'
import { shareApp } from '../../lib/share/shareApp'
import { VOICE_PARTS } from '../../lib/music/parts'
import { ProfileChip } from './ProfileChip'

interface HomeViewProps {
  progress: PlayerProgress
  levels: LevelConfig[]
  isUnlocked: (id: number) => boolean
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
}

export function HomeView({
  progress,
  levels,
  isUnlocked,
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
}: HomeViewProps) {
  const rank = rankFromXp(progress.xp)
  const xp = xpProgressInLevel(progress.xp)
  const today = utcDateKey()
  const dailyNum = Number(today.replace(/-/g, '').slice(-4))
  const [shareMsg, setShareMsg] = useState<string | null>(null)
  const part = VOICE_PARTS[progress.preferredPart]

  const onShare = async () => {
    const result = await shareApp()
    setShareMsg(result === 'shared' ? 'Shared!' : result === 'copied' ? 'Link copied' : 'Could not share')
    window.setTimeout(() => setShareMsg(null), 1800)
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
          <p className="home-sub">
            Sight-read, lock the pitch, survive the choir — daily runs, combos, and section pride.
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
          <p className="daily-date">{today} · same seed for everyone today</p>
          <div className="daily-meta">
            <span className="pill-fire">
              <Flame size={14} />{' '}
              {progress.dailyStreak > 0 ? `${progress.dailyStreak}d streak` : 'Start a streak'}
            </span>
            <span className="daily-best">
              Best today: {progress.todayBestScore > 0 ? `${progress.todayBestScore} pts` : '—'}
              {progress.todayBestStars > 0 ? ` · ${progress.todayBestStars}★` : ''}
            </span>
          </div>
        </div>
        <button type="button" className="btn-game primary daily-start" onClick={onDaily} data-testid="daily-run">
          <Play size={18} /> Start Daily
        </button>
      </section>

      <section className="home-actions">
        <button type="button" className="btn-game" onClick={onFree} data-testid="free-practice">
          <Play size={18} /> Free Practice
        </button>
        {onWeakSpots && (
          <button type="button" className="btn-game" onClick={onWeakSpots} data-testid="weak-spots">
            <Crosshair size={18} /> Weak Spots
          </button>
        )}
        {onStats && (
          <button type="button" className="btn-game" onClick={onStats} data-testid="open-stats">
            <BarChart3 size={18} /> Stats
          </button>
        )}
        <button type="button" className="btn-game" onClick={onTrophies} data-testid="open-trophies">
          <Star size={18} /> Trophies
        </button>
        <button type="button" className="btn-game" onClick={() => void onShare()} data-testid="share-app">
          <Share2 size={18} /> Share app
        </button>
        {onHelp && (
          <button type="button" className="btn-game" onClick={onHelp} data-testid="open-help">
            <HelpCircle size={18} /> Help
          </button>
        )}
        {onAbout && (
          <button type="button" className="btn-game" onClick={onAbout} data-testid="open-about">
            <Info size={18} /> About
          </button>
        )}
        {onSettings && (
          <button type="button" className="btn-game" onClick={onSettings} data-testid="open-settings-home">
            <Settings size={18} /> Settings
          </button>
        )}
      </section>
      {shareMsg && (
        <p className="share-toast" role="status" data-testid="share-toast">
          {shareMsg}
        </p>
      )}

      <section className="panel-game level-map" data-testid="level-map">
        <div className="level-map-head">
          <h2>
            <Map size={18} /> Campaign Levels
          </h2>
          <button
            type="button"
            className="linkish"
            onClick={onToggleUnlockAll}
            data-testid="unlock-all"
            aria-pressed={progress.unlockAll}
          >
            {progress.unlockAll ? (
              <>
                <Unlock size={14} /> Unlock All ON
              </>
            ) : (
              <>
                <Lock size={14} /> Unlock All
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
