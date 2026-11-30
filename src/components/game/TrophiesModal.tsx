import { Lock, X } from 'lucide-react'
import { ACHIEVEMENTS, type PlayerProgress } from '../../lib/game'
import { ACHIEVEMENT_ICONS } from './Icons'

interface TrophiesModalProps {
  progress: PlayerProgress
  onClose: () => void
}

export function TrophiesModal({ progress, onClose }: TrophiesModalProps) {
  return (
    <div className="modal-backdrop" data-testid="trophies-modal" role="dialog" aria-modal="true">
      <div className="modal-card panel-game">
        <div className="modal-head">
          <h2>Trophies & Badges</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="trophy-grid">
          {ACHIEVEMENTS.map((a) => {
            const unlocked = !!progress.achievements[a.id]
            const Icon = ACHIEVEMENT_ICONS[a.icon] ?? Lock
            const prog = progress.achievementProgress[a.id]
            return (
              <div
                key={a.id}
                className={`trophy-tile ${unlocked ? 'on' : 'off'}`}
                data-testid={`trophy-${a.id}`}
              >
                <div className="trophy-icon">
                  {unlocked ? <Icon size={22} /> : <Lock size={18} />}
                </div>
                <strong>{a.title}</strong>
                <p>{a.description}</p>
                {!unlocked && prog !== undefined && (
                  <span className="trophy-prog">Progress {prog}</span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
