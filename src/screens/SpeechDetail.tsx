import { useEffect, useState } from 'react'
import { MicIcon, Spinner, TopBar } from '../components'
import { formatTime } from '../lib/audio'
import { deleteSpeech, getSpeech, listRehearsals } from '../lib/db'
import type { Rehearsal, Speech } from '../types'
import { niceDate } from '../lib/dates'
import MarkedScript from '../MarkedScript'
import ThenAndNow from '../ThenAndNow'
import { today } from '../lib/dates'

export default function SpeechDetail({ id }: { id: string }) {
  const [speech, setSpeech] = useState<Speech | null | undefined>(undefined)
  const [rehearsals, setRehearsals] = useState<Rehearsal[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    getSpeech(id).then((s) => setSpeech(s ?? null))
    listRehearsals(id).then(setRehearsals)
  }, [id])

  if (speech === undefined) return <Spinner>Opening your speech…</Spinner>
  if (speech === null)
    return (
      <main className="screen">
        <TopBar back="#/speeches" label="Speeches" />
        <p className="lead">This speech couldn't be found.</p>
      </main>
    )

  return (
    <main className="screen">
      <TopBar back="#/speeches" label="Speech" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1>{speech.title}</h1>
        <span className="meta">{[niceDate(speech.date), `${speech.minutes} min`, speech.audience].filter(Boolean).join(' · ')}</span>
      </div>

      <a className="btn btn-primary" href={`#/rehearse/${speech.id}`}>
        <MicIcon /> {rehearsals.length ? 'Rehearse again' : 'Start first rehearsal'}
      </a>

      {speech.checkIn ? (
        <a className="card card-teal card-link" href={`#/checkin/${speech.id}`}>
          <span className="card-title">How it went: {speech.checkIn.confidence} / 5</span>
          {speech.checkIn.takeaway && <p className="small">Next time: {speech.checkIn.takeaway}</p>}
        </a>
      ) : (
        (!speech.date || speech.date <= today()) &&
        rehearsals.length > 0 && (
          <a className="btn btn-outline" href={`#/checkin/${speech.id}`}>
            Done the speech? Tell Demixi how it went
          </a>
        )
      )}

      <ThenAndNow rehearsals={rehearsals} />

      {rehearsals.length > 0 && (
        <section className="card">
          <span className="card-title">Rehearsals</span>
          {[...rehearsals].reverse().map((r, i) => (
            <a key={r.id} className="row-link" href={`#/feedback/${r.id}`}>
              <span>
                <strong>Rehearsal {rehearsals.length - i}</strong>
                <span className="meta">
                  {' '}
                  · {new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {formatTime(r.durationSec)}
                </span>
              </span>
              <span className="meta">{r.feedback ? `${r.feedback.fixes.length} to fix` : 'No feedback yet'}</span>
            </a>
          ))}
        </section>
      )}

      {!speech.script && (
        <section className="card card-marigold">
          <span className="card-title">Prepare this speech</span>
          <p className="small">Demixi checks it reads well aloud, then marks your pauses and stressed words.</p>
          <a className="btn btn-primary" href={`#/prepare/${speech.id}`}>
            Prepare it
          </a>
        </section>
      )}

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="card-title">{speech.script ? 'Your performance script' : 'Your speech'}</span>
          {speech.script && (
            <a className="text-link" href={`#/script/${speech.id}`}>
              Key and audio
            </a>
          )}
        </div>
        {speech.script ? (
          <div className="script-card">
            <MarkedScript script={speech.script} watchWords={speech.watchWords} />
          </div>
        ) : (
          <div className="script">
            {speech.text.split(/\n+/).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        )}
      </section>

      {confirmDelete ? (
        <div className="card" role="alert">
          <span className="card-title">Delete this speech and its recordings?</span>
          <p className="small">This can't be undone.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-danger" style={{ flex: 1 }} onClick={() => deleteSpeech(speech.id).then(() => (window.location.hash = '#/speeches'))}>
              Delete
            </button>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setConfirmDelete(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button className="link-center danger" onClick={() => setConfirmDelete(true)}>
          Delete speech
        </button>
      )}
    </main>
  )
}
