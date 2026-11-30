import { Calendar, Flame, Lock, Map, Play, Star, Unlock } from 'lucide-react'
import type { LevelConfig, PlayerProgress } from '../../lib/game'
import { rankFromXp, xpProgressInLevel } from '../../lib/game'

interface HomeViewProps {
  progress: PlayerProgress
  levels: LevelConfig[]
  isUnlocked: (id: number) => boolean
  onStartLevel: (id: number) => void
  onDaily: () => void
  onFree: () => void
  onTrophies: () => void
  onToggleUnlockAll: () => void
}

export function HomeView({
  progress,
  levels,
  isUnlocked,
  onStartLevel,
  onDaily,
  onFree,
  onTrophies,
  onToggleUnlockAll,
}: HomeViewProps) {
  const rank = rankFromXp(progress.xp)
  const xp = xpProgressInLevel(progress.xp)

  return (
    <div className="game-home" data-testid="home-view">
      <header className="home-hero panel-game">
        <div>
          <p className="eyebrow">Choir Sight · Season Dive</p>
          <h1 className="home-title">Hold Your Part</h1>
          <p className="home-sub">
            Sight-read, lock the pitch, survive the choir — Krillion energy, choir discipline.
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

      <section className="home-actions">
        <button type="button" className="btn-game primary" onClick={onDaily} data-testid="daily-run">
          <Calendar size={18} /> Daily Run · 7 Cards
          {progress.dailyStreak > 0 && (
            <span className="pill-fire">
              <Flame size={14} /> {progress.dailyStreak}d
            </span>
          )}
        </button>
        <button type="button" className="btn-game" onClick={onFree} data-testid="free-practice">
          <Play size={18} /> Free Practice
        </button>
        <button type="button" className="btn-game" onClick={onTrophies} data-testid="open-trophies">
          <Star size={18} /> Trophies
        </button>
      </section>

      <section className="panel-game level-map" data-testid="level-map">
        <div className="level-map-head">
          <h2>
            <Map size={18} /> Campaign Levels
          </h2>
          <button type="button" className="linkish" onClick={onToggleUnlockAll}>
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
              >
                <div className="level-top">
                  <span className="level-num">{level.id}</span>
                  {!unlocked && <Lock size={14} />}
                  {unlocked && stars > 0 && (
                    <span className="star-row">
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
