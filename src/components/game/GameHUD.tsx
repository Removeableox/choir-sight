import {
  Flame,
  Home,
  Map,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { CardResult, PlayerProgress, RunState } from '../../lib/game'
import { rankFromXp, xpProgressInLevel } from '../../lib/game'
import type { PartId } from '../../lib/music/types'
import { VOICE_PARTS } from '../../lib/music/parts'
import type { SyncStatus } from '../../lib/sync/queue'
import { SyncIndicator } from './SyncIndicator'

interface GameHUDProps {
  progress: PlayerProgress
  run: RunState
  partId: PartId
  choirMuted: boolean
  syncStatus?: SyncStatus
  syncDetail?: string | null
  onHome: () => void
  onMap: () => void
  onTrophies: () => void
  onSettings: () => void
  onToggleMute: () => void
  onCyclePart: () => void
  xpPop: { xp: number; tier: string; mult: number } | null
}

function pipClass(r: CardResult | undefined): string {
  if (!r) return 'pip empty'
  if (r.outcome === 'virtuoso' || r.outcome === 'lockedIn') return 'pip hit'
  if (r.outcome === 'assisted') return 'pip assisted'
  if (r.outcome === 'slip') return 'pip slip'
  if (r.outcome === 'steady') return 'pip steady'
  return 'pip skip'
}

function tierLabel(tier: string): string {
  if (tier === 'virtuoso') return 'Instant'
  if (tier === 'lockedIn') return 'Locked In'
  if (tier === 'assisted') return 'Assisted'
  if (tier === 'steady') return 'Steady'
  return 'Lock'
}

export function GameHUD({
  progress,
  run,
  partId,
  choirMuted,
  syncStatus = 'guest',
  syncDetail = null,
  onHome,
  onMap,
  onTrophies,
  onSettings,
  onToggleMute,
  onCyclePart,
  xpPop,
}: GameHUDProps) {
  const rank = rankFromXp(progress.xp)
  const xp = xpProgressInLevel(progress.xp)
  const cardNum = Math.min(run.cardIndex + 1, run.cardCount)
  const showCards = run.mode !== 'free'

  return (
    <header className="game-hud panel-game" data-testid="game-hud">
      <div className="hud-top">
        <div className="hud-rank">
          <span className="hud-level">LVL {xp.level}</span>
          <span className="hud-rank-title">{rank.title}</span>
        </div>
        <div className="xp-track hud-xp">
          <div className="xp-fill" style={{ width: `${Math.round(xp.ratio * 100)}%` }} />
        </div>
      </div>

      <div className="hud-stats-row">
        {showCards ? (
          <div className="round-progress" data-testid="round-progress">
            <span>
              CARD {cardNum} / {run.cardCount}
            </span>
            <div className="pip-row">
              {Array.from({ length: run.cardCount }, (_, i) => (
                <span key={i} className={pipClass(run.results[i])} />
              ))}
            </div>
          </div>
        ) : (
          <span className="free-label">
            {run.mode === 'weakspots' ? 'WEAK SPOTS' : 'FREE PRACTICE'}
          </span>
        )}
        <div className="hud-right">
          <SyncIndicator status={syncStatus} detail={syncDetail} />
          <div className="stat-chip score" data-testid="score-chip">
            <span>SCORE</span>
            <strong>{run.score}</strong>
          </div>
          <div
            className={`stat-chip combo ${run.combo >= 2 ? 'hot' : ''}`}
            data-testid="combo-chip"
          >
            <Flame size={16} />
            <strong>×{Math.max(1, run.combo)}</strong>
          </div>
          {/* XP pop lives on the staff card only — avoid a duplicate HUD badge */}
          {xpPop ? <span className="sr-only" data-testid="xp-pop">{tierLabel(xpPop.tier)} +{xpPop.xp}</span> : null}
        </div>
      </div>

      <div className="hud-icons">
        <button type="button" className="icon-btn" onClick={onHome} title="Home" aria-label="Home">
          <Home size={18} />
        </button>
        <button type="button" className="icon-btn" onClick={onMap} title="Level Map" aria-label="Level Map">
          <Map size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onTrophies}
          title="Trophies"
          aria-label="Trophies"
        >
          <Trophy size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleMute}
          title={choirMuted ? 'Unmute choir' : 'Mute choir'}
          aria-label="Choir mute"
          data-testid="mute-choir"
        >
          {choirMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button
          type="button"
          className="part-pill"
          onClick={onCyclePart}
          data-testid={`part-${partId}`}
          title="Cycle voice part"
          aria-label={`Voice part ${VOICE_PARTS[partId].label}, cycle part`}
        >
          <span className="part-emblem">{VOICE_PARTS[partId].shortLabel}</span>
          <span className="part-name">{VOICE_PARTS[partId].label}</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onSettings}
          title="Settings"
          aria-label="Settings"
          data-testid="open-settings"
        >
          <Settings size={18} />
        </button>
      </div>
    </header>
  )
}
