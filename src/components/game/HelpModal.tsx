import { X } from 'lucide-react'

interface HelpModalProps {
  onClose: () => void
  onReplayOnboarding: () => void
  onAbout?: () => void
  tab?: 'help' | 'about'
}

export function HelpModal({ onClose, onReplayOnboarding, tab = 'help' }: HelpModalProps) {
  const isAbout = tab === 'about'
  return (
    <div className="modal-backdrop" data-testid={isAbout ? 'about-modal' : 'help-modal'}>
      <div
        className="modal-card panel-game help-card"
        role="dialog"
        aria-modal="true"
        aria-label={isAbout ? 'About' : 'Help'}
      >
        <div className="modal-head">
          <h2>{isAbout ? 'About & privacy' : 'Help'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close help">
            <X size={18} />
          </button>
        </div>
        <div className="drawer-body help-body">
          {!isAbout ? (
            <>
              <section>
                <h3>Scoring</h3>
                <p>
                  Sing the written note in the right octave and hold it briefly to lock. Faster clean
                  locks earn more XP. Hints mark the card Assisted. Skipping scores zero.
                </p>
              </section>
              <section>
                <h3>Stars</h3>
                <p>
                  Campaign and Daily runs award 0–3 stars from lock quality, speed, and octave slips.
                  One star unlocks the next campaign level.
                </p>
              </section>
              <section>
                <h3>Combos</h3>
                <p>
                  Clean locks chain a combo multiplier. An octave slip or skip resets the combo.
                </p>
              </section>
              <section>
                <h3>Octave Guard</h3>
                <p>
                  The right pitch class in the wrong octave does not lock. Coaching tells you to raise
                  or drop an octave — works for every voice part.
                </p>
              </section>
              <section>
                <h3>Daily runs</h3>
                <p>
                  Everyone gets the same 7-card seed each calendar day in America/Toronto time (Eastern).
                  That way the day doesn’t flip at 7pm Eastern. Share your emoji grid and score with
                  friends.
                </p>
              </section>
              <section>
                <h3>Practice time & streaks</h3>
                <p>
                  Only active practice counts — while you’re in a run and the tab is visible. Idle
                  time, paused results, and background tabs don’t add up.
                </p>
                <p>
                  Set a daily time goal (like 10 minutes). Your streak grows on each America/Toronto
                  day you reach that goal. Changing the goal mid-day keeps today’s progress; if you’ve
                  already hit today’s goal, your streak stays.
                </p>
              </section>
              <section>
                <h3>Steps & jumps</h3>
                <p>
                  Short flash-card lines on the staff. Lock each written note in the right octave,
                  then move to the next. Tap Steps, Mixed, or Jumps to lean the line — the choir
                  distractor still harmonizes when it’s on.
                </p>
              </section>
              <section>
                <h3>Choir mode</h3>
                <p>
                  The distractor plays the other three SATB parts while yours is muted. Headphones
                  keep the playback out of your mic.
                </p>
              </section>
              <button
                type="button"
                className="btn-game"
                data-testid="replay-onboarding"
                onClick={onReplayOnboarding}
              >
                Replay welcome
              </button>
            </>
          ) : (
            <>
              <section>
                <h3>Choir Sight</h3>
                <p>
                  A sight-singing practice game for choir singers — campaign levels, daily gauntlets,
                  and free practice with live pitch detection.
                </p>
              </section>
              <section>
                <h3>Privacy</h3>
                <p>
                  Microphone audio is processed on your device only. Nothing is uploaded. As a
                  guest, progress stays on this device. Sign in to save it to your account.
                </p>
              </section>
              <section>
                <h3>Install</h3>
                <p>
                  On supported phones and browsers, use Add to Home Screen or Install for a
                  quick-launch icon that works offline.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
