import { Lock, X } from 'lucide-react'
import { ACHIEVEMENTS, type PlayerProgress } from '../../lib/game'
import { ACHIEVEMENT_ICONS } from './Icons'

interface TrophiesModalProps {
  progress: PlayerProgress
  onClose: () => void
}

function formatEarned(iso: string | undefined): string | null {
  if (!iso) return null
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return null
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return null
  }
}

export function TrophiesModal({ progress, onClose }: TrophiesModalProps) {
  const earned = ACHIEVEMENTS.filter((a) => progress.achievements[a.id]).length

  return (
    <div className="modal-backdrop" data-testid="trophies-modal" role="dialog" aria-modal="true">
      <div className="modal-card panel-game trophies-card">
        <div className="modal-head">
          <div>
            <h2>Trophies</h2>
            <p className="trophies-count" data-testid="trophies-count">
              {earned} of {ACHIEVEMENTS.length} earned
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="trophy-grid" data-testid="trophy-grid">
          {ACHIEVEMENTS.map((a) => {
            const unlocked = !!progress.achievements[a.id]
            const Icon = ACHIEVEMENT_ICONS[a.icon] ?? Lock
            const prog = progress.achievementProgress[a.id] ?? 0
            const earnedAt = formatEarned(progress.achievementUnlockedAt[a.id])
            const ratio = a.target > 0 ? Math.min(1, prog / a.target) : unlocked ? 1 : 0
            return (
              <div
                key={a.id}
                className={`trophy-tile ${unlocked ? 'on' : 'off'}`}
                data-testid={`trophy-${a.id}`}
                data-unlocked={unlocked ? '1' : '0'}
              >
                <div className={`trophy-icon ${unlocked ? 'earned' : ''}`}>
                  {unlocked ? <Icon size={22} /> : <Lock size={18} />}
                </div>
                <strong>{a.title}</strong>
                <p className="trophy-flavour">{a.flavour}</p>
                <p className="trophy-desc">{a.description}</p>
                {unlocked ? (
                  <span className="trophy-earned" data-testid={`trophy-${a.id}-earned`}>
                    Unlocked {earnedAt ?? 'recently'}
                  </span>
                ) : (
                  <div className="trophy-locked-block" data-testid={`trophy-${a.id}-locked`}>
                    <span className="trophy-prog">Locked</span>
                    {a.target > 1 && (
                      <div className="trophy-progress" data-testid={`trophy-${a.id}-progress`}>
                        <div className="trophy-progress-track">
                          <div
                            className="trophy-progress-fill"
                            style={{ width: `${Math.round(ratio * 100)}%` }}
                          />
                        </div>
                        <span className="trophy-prog">
                          {prog}/{a.target}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
