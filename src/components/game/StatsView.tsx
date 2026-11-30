import { ArrowLeft, Crosshair, Flame, Target, TrendingUp } from 'lucide-react'
import { useMemo } from 'react'
import { VOICE_PARTS } from '../../lib/music/parts'
import { formatPitchName } from '../../lib/music/pitch'
import type { PartId } from '../../lib/music/types'
import { staffZoneFor, topWeakSpots } from '../../lib/mastery/engine'
import type { MasteryState } from '../../lib/mastery/types'

interface StatsViewProps {
  mastery: MasteryState
  partId: PartId
  onBack: () => void
  onDrill: () => void
}

function masteryColor(m: number): string {
  // low mastery → warm, high → emerald
  if (m < 0.35) return '#ff5d6c'
  if (m < 0.55) return '#f0b429'
  if (m < 0.75) return '#3de0c5'
  return '#2fdd8a'
}

export function StatsView({ mastery, partId, onBack, onDrill }: StatsViewProps) {
  const part = VOICE_PARTS[partId]
  const cells = useMemo(() => {
    const out: Array<{ midi: number; mastery: number; attempts: number }> = []
    for (let m = part.minMidi; m <= part.maxMidi; m++) {
      const cell = mastery.byPitch[`${partId}:${m}`]
      out.push({ midi: m, mastery: cell?.mastery ?? 0.2, attempts: cell?.attempts ?? 0 })
    }
    return out
  }, [mastery, partId, part.minMidi, part.maxMidi])

  const weak = topWeakSpots(mastery, 5).filter((w) => !w.part || w.part === partId)
  const allPitch = Object.values(mastery.byPitch).filter((c) => c.part === partId)
  const totalAttempts = allPitch.reduce((a, c) => a + c.attempts, 0)
  const totalSlips = allPitch.reduce((a, c) => a + c.slips, 0)
  const slipRate = totalAttempts ? totalSlips / totalAttempts : 0
  const avgLock =
    allPitch.reduce((a, c) => a + c.sumLockMs, 0) /
    Math.max(1, allPitch.reduce((a, c) => a + c.hits, 0))
  const accuracy =
    allPitch.reduce((a, c) => a + c.hits, 0) / Math.max(1, totalAttempts)

  return (
    <div className="stats-shell" data-testid="stats-view">
      <header className="stats-head panel-game">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back to home">
          <ArrowLeft size={18} />
        </button>
        <div>
          <p className="eyebrow">Mastery</p>
          <h1>Your {part.label} map</h1>
        </div>
        <button type="button" className="btn-game primary" onClick={onDrill} data-testid="drill-weak">
          <Crosshair size={16} /> Drill these
        </button>
      </header>

      <section className="panel-game stats-heatmap" data-testid="mastery-heatmap">
        <h2>
          <Target size={16} /> Pitch heatmap
        </h2>
        <p className="settings-hint">One cell per pitch in your part range. Warmer = needs work.</p>
        <div className="heat-grid" role="img" aria-label="Mastery heatmap over staff range">
          {cells.map((c) => (
            <div
              key={c.midi}
              className="heat-cell"
              style={{ background: masteryColor(c.mastery), opacity: c.attempts ? 1 : 0.35 }}
              title={`${formatPitchName(c.midi)} · ${Math.round(c.mastery * 100)}% · ${staffZoneFor(partId, c.midi)}`}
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
          <div className="empty-state" data-testid="stats-empty">
            <p>No weak spots yet — sing a few cards and mastery will light up.</p>
          </div>
        ) : (
          <ol className="weak-ol">
            {weak.map((w) => (
              <li key={w.id}>
                <strong>{w.label}</strong>
                <span>{Math.round(w.mastery * 100)}% mastery</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel-game stats-trend" data-testid="stats-trend">
        <h2>
          <TrendingUp size={16} /> Trends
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
    </div>
  )
}
