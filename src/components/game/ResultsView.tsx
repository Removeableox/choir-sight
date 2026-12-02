import { Copy, Home, Map, Play, Share2, SkipForward, Star } from 'lucide-react'
import { useState } from 'react'
import {
  emojiResultGrid,
  pipClassForOutcome,
  RESULT_PIP_LEGEND,
  xpProgressInLevel,
  type RunSummary,
} from '../../lib/game'
import { shareDailyResult } from '../../lib/share/shareApp'

interface ResultsViewProps {
  summary: RunSummary
  playerXp: number
  onNextLevel: (() => void) | null
  onReplay: () => void
  onMap: () => void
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
  const isSheet = summary.mode === 'sheet'
  const isLines = summary.mode === 'lines'
  const isCampaign = summary.mode === 'campaign'
  const title = isSheet
    ? summary.headline?.trim() || 'Sing from a score'
    : isLines
      ? summary.headline?.trim() || 'Steps & jumps'
      : summary.rankTitle
  const bearing = isSheet
    ? summary.subline?.trim() ||
      `${summary.results.length} note${summary.results.length === 1 ? '' : 's'} · your part`
    : isLines
      ? summary.subline?.trim() || 'Short lines · lock each note as you move'
      : summary.bearing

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
      <div className="results-view panel-game" data-testid="results-view" data-mode={summary.mode}>
        <p className="eyebrow">Run Complete</p>
        <h1 className="results-title" data-testid="results-title">
          {title}
        </h1>
        <p className="results-bearing" data-testid="results-bearing">
          {bearing}
        </p>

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

        {summary.octaveSlips > 0 && (
          <p className="results-octave-note" data-testid="results-octave-note">
            {summary.octaveSlips === 1
              ? 'One note was in the wrong octave — coaching asked you to raise or drop an octave to the written pitch.'
              : `${summary.octaveSlips} notes were in the wrong octave — coaching asked you to raise or drop an octave to the written pitch.`}
          </p>
        )}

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

        <div className="results-notes" data-testid="results-notes">
          <p className="results-notes-label" data-testid="results-notes-label">
            {isSheet
              ? `Each note · ${summary.results.length}`
              : isLines
                ? `Each card · ${summary.results.length}`
                : 'Each note'}
          </p>
          <div className="pip-row big" data-testid="results-pips">
            {summary.results.map((r, i) => (
              <span
                key={i}
                className={`pip ${pipClassForOutcome(r.outcome)}`}
                title={
                  RESULT_PIP_LEGEND.find((row) => row.outcomes.includes(r.outcome))?.label ??
                  r.outcome
                }
              />
            ))}
          </div>
          <div className="pip-legend" data-testid="pip-legend">
            {RESULT_PIP_LEGEND.map((row) => (
              <span key={row.className} data-legend={row.className}>
                <i className={`pip ${row.className}`} aria-hidden /> {row.label}
              </span>
            ))}
          </div>
        </div>

        {summary.mode === 'daily' && (
          <div className="share-grid-block" data-testid="share-grid">
            <p className="results-notes-label">Share grid</p>
            <p className="emoji-grid" data-testid="emoji-grid">
              {emojiResultGrid(summary.results)}
            </p>
            <div className="pip-legend share-grid-legend" data-testid="share-grid-legend">
              {RESULT_PIP_LEGEND.map((row) => (
                <span key={row.className}>
                  <span aria-hidden>{row.emoji}</span> {row.label}
                </span>
              ))}
            </div>
          </div>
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
          {isCampaign ? (
            <button type="button" className="btn-game" onClick={onMap} data-testid="results-level-map">
              <Map size={18} /> Level Map
            </button>
          ) : (
            <button type="button" className="btn-game" onClick={onMap} data-testid="results-home">
              <Home size={18} /> Home
            </button>
          )}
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
