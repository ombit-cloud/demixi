// Her first rehearsal next to her latest one: quiet proof of progress, only if she wants it.
import { SoundButton } from './components'
import { formatTime } from './lib/audio'
import { playRecording, toggle, usePlayer } from './lib/player'
import type { Rehearsal } from './types'

export default function ThenAndNow({ rehearsals }: { rehearsals: Rehearsal[] }) {
  const player = usePlayer()
  if (rehearsals.length < 2) return null
  const first = rehearsals[0]
  const latest = rehearsals[rehearsals.length - 1]
  const btn = (key: string, label: string, r: Rehearsal) => (
    <SoundButton
      className="btn-pill btn-line"
      label={label}
      active={player.id === key && player.status === 'playing'}
      loading={false}
      onClick={() => toggle(key, () => playRecording(key, r.audio, 0, 25))}
    />
  )
  const fixes = (r: Rehearsal) => (r.feedback ? `${r.feedback.fixes.length} to fix` : formatTime(r.durationSec))
  return (
    <section className="card">
      <span className="card-title">Then and now</span>
      <p className="small">The opening of your first rehearsal, and of your latest.</p>
      <div className="then-now">
        <div>
          <span className="meta">Rehearsal 1 · {fixes(first)}</span>
          {btn('then', 'First', first)}
        </div>
        <div>
          <span className="meta">
            Rehearsal {rehearsals.length} · {fixes(latest)}
          </span>
          {btn('now', 'Latest', latest)}
        </div>
      </div>
    </section>
  )
}
