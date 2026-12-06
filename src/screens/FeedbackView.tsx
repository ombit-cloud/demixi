import { useEffect, useState } from 'react'
import { CheckIcon, MicIcon, PauseIcon, PlayIcon, SoundButton, Spinner, TopBar } from '../components'
import { formatTime } from '../lib/audio'
import { addTrustedWord, getRehearsal, getSpeech, listRehearsals, saveRehearsal } from '../lib/db'
import { getFeedback } from '../lib/feedback'
import { haptic } from '../lib/haptics'
import { isActive, playRecording, prefetchMany, say, stopAll, toggle, usePlayer } from '../lib/player'
import { dropWord } from '../lib/words'
import type { Fix, Rehearsal, Speech } from '../types'

export default function FeedbackView({ id }: { id: string }) {
  const [r, setR] = useState<Rehearsal | null | undefined>(undefined)
  const [speech, setSpeech] = useState<Speech | null>(null)
  const [number, setNumber] = useState(0)
  const [retrying, setRetrying] = useState('')
  const player = usePlayer()

  useEffect(() => {
    getRehearsal(id).then(async (x) => {
      setR(x ?? null)
      if (!x) return
      setSpeech((await getSpeech(x.speechId)) ?? null)
      const all = await listRehearsals(x.speechId)
      setNumber(all.findIndex((y) => y.id === x.id) + 1)
      // Demixi talks straight away after a new rehearsal.
      if (x.feedback?.spoken && sessionStorage.getItem('demixi-autoplay') === x.id) {
        sessionStorage.removeItem('demixi-autoplay')
        say('summary', x.feedback.spoken)
      }
      // Get the practice words ready in the background, so "Hear correct" plays straight away.
      if (x.feedback) {
        prefetchMany([...x.feedback.fixes.map((f) => f.word ?? ''), ...x.feedback.notSure.map((n) => n.word)])
      }
    })
    return () => stopAll()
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
    stopAll()
    setRetrying('Demixi is listening back…')
    const updated = await getFeedback(r, speech, setRetrying)
    if (updated.feedback) haptic.ready()
    else haptic.warn()
    setRetrying('')
    setR({ ...updated })
  }
  const dispute = async (f: Fix) => {
    const next = { ...r, disputed: [...r.disputed, f.title] }
    if (f.word) {
      await addTrustedWord(f.word)
      await dropWord(f.word)
    }
    await saveRehearsal(next)
    setR(next)
  }

  // One button per sound. Every button stops whatever else is playing first.
  const sb = (key: string, label: string, start: () => void, className?: string) => (
    <SoundButton
      key={key}
      label={label}
      className={className}
      active={player.id === key && player.status === 'playing'}
      loading={player.id === key && player.status === 'loading'}
      onClick={() => toggle(key, start)}
    />
  )
  const yours = (key: string, t?: number) =>
    t !== undefined && sb(key + ':yours', 'Hear yours', () => playRecording(key + ':yours', r.audio, t, 4), 'btn-pill btn-line')
  const correct = (key: string, word?: string) =>
    word && [
      sb(key + ':correct', 'Hear correct', () => say(key + ':correct', word)),
      sb(key + ':slow', 'Slowly', () => say(key + ':slow', word, { slow: true })),
    ]

  const open = fb?.fixes.filter((f) => !r.disputed.includes(f.title)) ?? []
  const disputed = fb?.fixes.filter((f) => r.disputed.includes(f.title)) ?? []
  const summaryLoading = player.id === 'summary' && player.status === 'loading'
  const summaryActive = isActive(player, 'summary')

  return (
    <main className="screen stagger">
      <TopBar back={`#/speech/${r.speechId}`} label={`Rehearsal ${number} · ${formatTime(r.durationSec)}`} />
      <h1>{fb ? "Here's what I heard" : 'No feedback yet'}</h1>

      {!fb && (
        <section className="card">
          <p className="card-text">{r.error || 'Demixi has not listened to this rehearsal yet.'}</p>
          <p className="small">Your recording is saved on this phone, so you don't need to record again.</p>
          <button className="btn btn-primary" onClick={retry}>
            Try again
          </button>
          {sb('whole', 'Play my recording', () => playRecording('whole', r.audio), 'btn btn-outline')}
        </section>
      )}

      {fb && (
        <>
          <section className="card card-indigo">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                className="play-big"
                onClick={() => toggle('summary', () => say('summary', fb.spoken))}
                aria-label={summaryActive ? 'Stop Demixi' : 'Play Demixi'}
              >
                {summaryLoading ? <span className="mini-spinner" aria-hidden="true" /> : summaryActive ? <PauseIcon /> : <PlayIcon size={20} />}
              </button>
              <span className="card-title">{summaryLoading ? 'Demixi is getting ready…' : 'Demixi talks you through it'}</span>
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
                {yours('fix' + i, f.timeSec)}
                {correct('fix' + i, f.word)}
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
              {fb.notSure.map((n, i) => (
                <section key={n.word} className="card dashed">
                  <span className="card-title">“{n.word}”</span>
                  <p className="card-text body">{n.note}</p>
                  <div className="actions">
                    {yours('ns' + i, n.timeSec)}
                    {correct('ns' + i, n.word)}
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

          {open.some((f) => f.word) && (
            <a className="btn btn-outline" href={`#/word/${encodeURIComponent(open.find((f) => f.word)!.word!)}`} onClick={stopAll}>
              Practise “{open.find((f) => f.word)!.word}” now
            </a>
          )}
          <a className="btn btn-primary" href={`#/rehearse/${r.speechId}`} onClick={stopAll}>
            <MicIcon /> Rehearse again
          </a>
          {sb('whole', 'Play my whole recording', () => playRecording('whole', r.audio), 'btn btn-outline')}
        </>
      )}
    </main>
  )
}
