import { useEffect, useState } from 'react'
import { CheckIcon, MicIcon, PauseIcon, PlayIcon, Spinner, TopBar } from '../components'
import { formatTime, playClip } from '../lib/audio'
import { addTrustedWord, getRehearsal, getSpeech, listRehearsals, saveRehearsal } from '../lib/db'
import { speak, stopSpeaking } from '../lib/voice'
import type { Fix, Rehearsal, Speech } from '../types'
import { getFeedback } from '../lib/feedback'

export default function FeedbackView({ id }: { id: string }) {
  const [r, setR] = useState<Rehearsal | null | undefined>(undefined)
  const [speech, setSpeech] = useState<Speech | null>(null)
  const [number, setNumber] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const [retrying, setRetrying] = useState('')

  useEffect(() => {
    getRehearsal(id).then(async (x) => {
      setR(x ?? null)
      if (!x) return
      const s = await getSpeech(x.speechId)
      setSpeech(s ?? null)
      const all = await listRehearsals(x.speechId)
      setNumber(all.findIndex((y) => y.id === x.id) + 1)
      // Speak straight away after a new rehearsal.
      if (x.feedback?.spoken && sessionStorage.getItem('demixi-autoplay') === x.id) {
        sessionStorage.removeItem('demixi-autoplay')
        setSpeaking(true)
        speak(x.feedback.spoken, { onEnd: () => setSpeaking(false) })
      }
    })
    return () => stopSpeaking()
  }, [id])

  if (r === undefined) return <Spinner>Opening feedback…</Spinner>
  if (r === null)
    return (
      <main className="screen">
        <TopBar back="#/" label="Feedback" />
        <p className="lead">This rehearsal couldn't be found.</p>
      </main>
    )
  if (retrying) return <Spinner>{retrying}</Spinner>

  const fb = r.feedback
  const retry = async () => {
    if (!speech) return
    setRetrying('Demixi is listening back…')
    const updated = await getFeedback(r, speech, setRetrying)
    setRetrying('')
    setR({ ...updated })
  }
  const toggleSpeak = () => {
    if (!fb) return
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
    } else {
      setSpeaking(true)
      speak(fb.spoken, { onEnd: () => setSpeaking(false) })
    }
  }
  const dispute = async (f: Fix) => {
    const next = { ...r, disputed: [...r.disputed, f.title] }
    if (f.word) await addTrustedWord(f.word)
    await saveRehearsal(next)
    setR(next)
  }

  const open = fb?.fixes.filter((f) => !r.disputed.includes(f.title)) ?? []
  const disputed = fb?.fixes.filter((f) => r.disputed.includes(f.title)) ?? []

  return (
    <main className="screen">
      <TopBar back={`#/speech/${r.speechId}`} label={`Rehearsal ${number} · ${formatTime(r.durationSec)}`} />
      <h1>{fb ? "Here's what I heard" : 'No feedback yet'}</h1>

      {!fb && (
        <section className="card">
          <p className="card-text">{r.error || 'Demixi has not listened to this rehearsal yet.'}</p>
          <p className="small">Your recording is saved on this phone, so you don't need to record again.</p>
          <button className="btn btn-primary" onClick={retry}>
            Try again
          </button>
          <button className="btn btn-outline" onClick={() => playClip(r.audio, 0, r.durationSec + 1)}>
            <PlayIcon /> Play my recording
          </button>
        </section>
      )}

      {fb && (
        <>
          <section className="card card-indigo">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button className="play-big" onClick={toggleSpeak} aria-label={speaking ? 'Stop Demixi' : 'Play Demixi'}>
                {speaking ? <PauseIcon /> : <PlayIcon size={20} />}
              </button>
              <span className="card-title">Demixi talks you through it</span>
            </div>
            <p className="card-text">“{fb.spoken}”</p>
          </section>

          <h2>Fix these</h2>
          {open.length === 0 && <p className="lead">Nothing to fix that I'm sure about. Well done.</p>}
          {open.map((f, i) => (
            <section key={f.title} className="card">
              <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
                <span className="num">{i + 1}</span>
                <span className="card-title">{f.title}</span>
              </div>
              {(f.said || f.correct) && (
                <div className="said-row">
                  {f.said && (
                    <span className="said">
                      <small>YOU SAID</small>
                      {f.said}
                    </span>
                  )}
                  {f.correct && (
                    <span className="correct">
                      <small>SAY IT</small>
                      {f.correct}
                    </span>
                  )}
                </div>
              )}
              <p className="card-text body">{f.explanation}</p>
              <div className="actions">
                {f.timeSec !== undefined && (
                  <button className="btn-pill btn-line" onClick={() => playClip(r.audio, f.timeSec)}>
                    <PlayIcon size={14} /> Hear yours
                  </button>
                )}
                {f.word && (
                  <button className="btn-pill btn-soft" onClick={() => speak(f.word!, { rate: 0.8 })}>
                    <PlayIcon size={14} /> Hear correct
                  </button>
                )}
                {f.word && (
                  <button className="btn-pill btn-soft" onClick={() => speak(f.word!, { rate: 0.5 })}>
                    Slowly
                  </button>
                )}
              </div>
              <button className="text-btn" onClick={() => dispute(f)}>
                {f.kind === 'pronunciation' ? 'I said it right' : 'I disagree'}
              </button>
            </section>
          ))}
          {disputed.map((f) => (
            <section key={f.title} className="card muted-card">
              <span className="card-title">{f.title}</span>
              <span className="ok-text">Noted. Demixi won't count this one{f.word ? ` and will trust you on “${f.word}”` : ''}.</span>
            </section>
          ))}

          {fb.notSure.length > 0 && (
            <>
              <h2>Not sure</h2>
              {fb.notSure.map((n) => (
                <section key={n.word} className="card dashed">
                  <span className="card-title">“{n.word}”</span>
                  <p className="card-text body">{n.note}</p>
                  <div className="actions">
                    {n.timeSec !== undefined && (
                      <button className="btn-pill btn-line" onClick={() => playClip(r.audio, n.timeSec)}>
                        <PlayIcon size={14} /> Hear yours
                      </button>
                    )}
                    <button className="btn-pill btn-soft" onClick={() => speak(n.word, { rate: 0.8 })}>
                      <PlayIcon size={14} /> Hear correct
                    </button>
                  </div>
                </section>
              ))}
            </>
          )}

          {fb.better.length > 0 && (
            <>
              <h2>Better than last time</h2>
              <section className="card card-teal">
                {fb.better.map((b) => (
                  <span key={b} className="better">
                    <CheckIcon /> {b}
                  </span>
                ))}
              </section>
            </>
          )}

          <a className="btn btn-primary" href={`#/rehearse/${r.speechId}`}>
            <MicIcon /> Rehearse again
          </a>
          <button className="btn btn-outline" onClick={() => playClip(r.audio, 0, r.durationSec + 1)}>
            <PlayIcon /> Play my whole recording
          </button>
        </>
      )}
    </main>
  )
}
