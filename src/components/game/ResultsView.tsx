import { Copy, Map, Play, SkipForward, Star } from 'lucide-react'
import { emojiResultGrid, type RunSummary } from '../../lib/game'

interface ResultsViewProps {
  summary: RunSummary
  onNextLevel: (() => void) | null
  onReplay: () => void
  onMap: () => void
}

export function ResultsView({ summary, onNextLevel, onReplay, onMap }: ResultsViewProps) {
  const copyDaily = async () => {
    const grid = emojiResultGrid(summary.results)
    const text = `Choir Sight Daily ${summary.seed.replace('choir-daily-', '')}\n${grid}\nScore ${summary.score} · ${summary.stars}★ · ${summary.rankTitle}`
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      /* ignore */
    }
  }

  return (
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

      <div className="pip-row big" data-testid="results-pips">
        {summary.results.map((r, i) => (
          <span
            key={i}
            className={`pip ${
              r.outcome === 'virtuoso' || r.outcome === 'lockedIn'
                ? 'hit'
                : r.outcome === 'assisted'
                  ? 'assisted'
                  : r.outcome === 'slip'
                    ? 'slip'
                    : r.outcome === 'steady'
                      ? 'steady'
                      : 'skip'
            }`}
            title={r.outcome}
          />
        ))}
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
          <button type="button" className="btn-game" onClick={() => void copyDaily()}>
            <Copy size={18} /> Copy Result
          </button>
        )}
      </div>
    </div>
  )
}
