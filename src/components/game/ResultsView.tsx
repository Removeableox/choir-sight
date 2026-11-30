import { Copy, Map, Play, Share2, SkipForward, Star } from 'lucide-react'
import { useState } from 'react'
import { emojiResultGrid, xpProgressInLevel, type RunSummary } from '../../lib/game'
import { shareDailyResult } from '../../lib/share/shareApp'

interface ResultsViewProps {
  summary: RunSummary
  playerXp: number
  onNextLevel: (() => void) | null
  onReplay: () => void
  onMap: () => void
}

function pipClass(outcome: string): string {
  if (outcome === 'virtuoso' || outcome === 'lockedIn') return 'hit'
  if (outcome === 'assisted') return 'assisted'
  if (outcome === 'slip') return 'slip'
  if (outcome === 'steady') return 'steady'
  return 'skip'
}

export function ResultsView({
  summary,
  playerXp,
  onNextLevel,
  onReplay,
  onMap,
}: ResultsViewProps) {
  const xpBar = xpProgressInLevel(playerXp)
  const xpBefore = Math.max(0, playerXp - summary.xpEarned)
  const beforeBar = xpProgressInLevel(xpBefore)
  const [shareMsg, setShareMsg] = useState<string | null>(null)

  const dailyText = () => {
    const grid = emojiResultGrid(summary.results)
    return `Choir Sight Daily ${summary.seed.replace('choir-daily-', '')}\n${grid}\nScore ${summary.score} · ${summary.stars}★ · ${summary.rankTitle}`
  }

  const copyDaily = async () => {
    const result = await shareDailyResult(dailyText())
    setShareMsg(result === 'shared' ? 'Shared!' : result === 'copied' ? 'Copied' : 'Could not share')
    window.setTimeout(() => setShareMsg(null), 1600)
  }

  return (
    <div className="results-shell" data-testid="results-shell">
      <div className="results-view panel-game" data-testid="results-view">
        <p className="eyebrow">Run Complete</p>
        <h1 className="results-title">{summary.rankTitle}</h1>
        <p className="results-bearing">{summary.bearing}</p>

        <div className="star-display" data-testid="star-display">
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              size={36}
              className={n <= summary.stars ? 'star-on' : 'star-off'}
              fill={n <= summary.stars ? 'currentColor' : 'none'}
            />
          ))}
        </div>

        <div className="results-stats">
          <div>
            <span>Score</span>
            <strong>{summary.score}</strong>
          </div>
          <div>
            <span>XP</span>
            <strong>+{summary.xpEarned}</strong>
          </div>
          <div>
            <span>Avg lock</span>
            <strong>
              {summary.avgLockSec !== null ? `${summary.avgLockSec.toFixed(1)}s` : '—'}
            </strong>
          </div>
          <div>
            <span>Best combo</span>
            <strong>×{Math.max(1, summary.bestCombo)}</strong>
          </div>
          <div>
            <span>Octave slips</span>
            <strong>{summary.octaveSlips}</strong>
          </div>
        </div>

        <div className="results-xp" data-testid="results-xp-bar">
          <div className="xp-row">
            <span>LVL {xpBar.level}</span>
            <div className="xp-track">
              <div
                className="xp-fill xp-fill-prev"
                style={{ width: `${Math.round(beforeBar.ratio * 100)}%` }}
              />
              <div className="xp-fill" style={{ width: `${Math.round(xpBar.ratio * 100)}%` }} />
            </div>
            <span className="xp-num">+{summary.xpEarned} XP</span>
          </div>
        </div>

        <div className="pip-row big" data-testid="results-pips">
          {summary.results.map((r, i) => (
            <span key={i} className={`pip ${pipClass(r.outcome)}`} title={r.outcome} />
          ))}
        </div>
        <div className="pip-legend" data-testid="pip-legend">
          <span>
            <i className="pip hit" /> Clean
          </span>
          <span>
            <i className="pip assisted" /> Assisted
          </span>
          <span>
            <i className="pip slip" /> Octave slip
          </span>
        </div>

        {summary.mode === 'daily' && (
          <p className="emoji-grid" data-testid="emoji-grid">
            {emojiResultGrid(summary.results)}
          </p>
        )}

        <div className="results-actions">
          {onNextLevel && (
            <button type="button" className="btn-game primary" onClick={onNextLevel}>
              <SkipForward size={18} /> Next Level
            </button>
          )}
          <button type="button" className="btn-game" onClick={onReplay} data-testid="replay-run">
            <Play size={18} /> Replay
          </button>
          <button type="button" className="btn-game" onClick={onMap}>
            <Map size={18} /> Level Map
          </button>
          {summary.mode === 'daily' && (
            <>
              <button
                type="button"
                className="btn-game"
                onClick={() => void copyDaily()}
                data-testid="copy-result"
              >
                <Share2 size={18} /> Share result
              </button>
              <button
                type="button"
                className="btn-game"
                onClick={() => void navigator.clipboard.writeText(dailyText()).catch(() => {})}
                data-testid="copy-result-plain"
              >
                <Copy size={18} /> Copy Result
              </button>
            </>
          )}
        </div>
        {shareMsg && (
          <p className="share-toast" role="status">
            {shareMsg}
          </p>
        )}
      </div>
    </div>
  )
}
