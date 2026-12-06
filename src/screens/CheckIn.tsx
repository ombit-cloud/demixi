import { useEffect, useState } from 'react'
import { DemixiMark, MicIcon, SoundButton, Spinner, StopIcon, TopBar } from '../components'
import { requestReflection } from '../lib/api'
import { getSpeech, listRehearsals, listWords, saveSpeech } from '../lib/db'
import { haptic } from '../lib/haptics'
import { say, stopAll, toggle, usePlayer } from '../lib/player'
import { useClip } from '../lib/useClip'
import type { Rehearsal, Speech } from '../types'
import ThenAndNow from '../ThenAndNow'

const QUICK = [
  '',
  "Thank you for being honest. We'll work on what made it hard.",
  'Nerves are normal. Tell me which moment felt hardest.',
  "A solid middle. Let's find what would lift it next time.",
  "That's real progress. What helped most?",
  'Wonderful. You earned that.',
]

export default function CheckIn({ id }: { id: string }) {
  const [speech, setSpeech] = useState<Speech | null | undefined>(undefined)
  const [rehearsals, setRehearsals] = useState<Rehearsal[]>([])
  const [fixedWords, setFixedWords] = useState<string[]>([])
  const [confidence, setConfidence] = useState(0)
  const [note, setNote] = useState('')
  const [voiceNote, setVoiceNote] = useState<Blob | null>(null)
  const [thinking, setThinking] = useState(false)
  const [error, setError] = useState('')
  const player = usePlayer()
  const clip = useClip(120, (mp3) => setVoiceNote(mp3))

  useEffect(() => {
    let live = true
    ;(async () => {
      const s = await getSpeech(id)
      const rs = s ? await listRehearsals(id) : []
      const ws = (await listWords()).filter((w) => w.speechId === id && w.status !== 'practising').map((w) => w.word)
      if (!live) return
      setSpeech(s ?? null)
      setRehearsals(rs)
      setFixedWords(ws)
    })()
    return () => {
      live = false
      stopAll()
    }
  }, [id])

  if (speech === undefined) return <Spinner>Opening…</Spinner>
  if (speech === null)
    return (
      <main className="screen">
        <TopBar back="#/" label="Check-in" />
        <p className="lead">This speech couldn't be found.</p>
      </main>
    )
  if (thinking) return <Spinner>Demixi is listening…</Spinner>

  const done = speech.checkIn
  const last = [...rehearsals].reverse().find((r) => r.feedback)

  const save = async () => {
    if (!confidence) {
      haptic.warn()
      return setError('Tap a number first: how confident did you feel?')
    }
    setError('')
    setThinking(true)
    let reply: string | undefined
    let takeaway: string | undefined
    let heard: string | undefined
    try {
      const r = await requestReflection({
        audio: voiceNote ?? undefined,
        note,
        confidence,
        title: speech.title,
        rehearsals: rehearsals.length,
        fixedWords: fixedWords.join(', '),
        lastIssues: last?.feedback?.fixes.map((f) => f.title).join('; ') ?? '',
      })
      reply = r.reply
      takeaway = r.takeaway
      heard = r.heard
    } catch {
      // Still save her check-in; Demixi's reply is a bonus.
    }
    const updated: Speech = {
      ...speech,
      checkIn: { confidence, note: [note.trim(), heard?.trim()].filter(Boolean).join('\n') || undefined, reply, takeaway, at: Date.now() },
    }
    await saveSpeech(updated)
    haptic.ready()
    setSpeech(updated)
    setThinking(false)
    if (reply) say('reflect', reply)
  }

  if (done)
    return (
      <main className="screen stagger">
        <TopBar back={`#/speech/${speech.id}`} label={speech.title} />
        <h1>Thank you for telling me.</h1>
        <section className="card">
          <span className="label">HOW CONFIDENT YOU FELT</span>
          <span className="confidence-big">{done.confidence} / 5</span>
        </section>
        {done.reply && (
          <section className="card card-indigo">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <DemixiMark size={28} light />
              <span className="card-title">Demixi</span>
            </div>
            <p className="card-text">“{done.reply}”</p>
            <SoundButton
              className="btn-pill btn-white"
              label="Hear Demixi"
              active={player.id === 'reflect' && player.status === 'playing'}
              loading={player.id === 'reflect' && player.status === 'loading'}
              onClick={() => toggle('reflect', () => say('reflect', done.reply!))}
            />
          </section>
        )}
        {done.takeaway && (
          <section className="card card-marigold">
            <span className="card-title">For your next speech</span>
            <p className="card-text">{done.takeaway}</p>
          </section>
        )}
        <ThenAndNow rehearsals={rehearsals} />
        <a className="btn btn-primary" href="#/">
          Back home
        </a>
      </main>
    )

  return (
    <main className="screen stagger">
      <TopBar back={`#/speech/${speech.id}`} label={speech.title} />
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <DemixiMark size={40} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1>How did it go?</h1>
          <p className="lead" style={{ fontSize: 15 }}>
            However it went, you prepared properly: {rehearsals.length} rehearsal{rehearsals.length === 1 ? '' : 's'}
            {fixedWords.length ? ` and ${fixedWords.length} word${fixedWords.length === 1 ? '' : 's'} practised` : ''}.
          </p>
        </div>
      </div>

      <section className="card">
        <span id="conf" className="card-title">
          How confident did you feel on stage?
        </span>
        <div role="group" aria-labelledby="conf" className="scale">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className={confidence === n ? 'on' : ''} aria-pressed={confidence === n} onClick={() => setConfidence(n)}>
              {n}
            </button>
          ))}
        </div>
        <div className="scale-labels">
          <span>Very nervous</span>
          <span>Very confident</span>
        </div>
        {confidence > 0 && <span className="ok-text">{QUICK[confidence]}</span>}
      </section>

      <section className="card">
        <span className="card-title">Tell me about it</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            className={'try-mic small-mic' + (clip.phase === 'recording' ? ' live' : '')}
            onClick={clip.toggle}
            disabled={clip.phase === 'working'}
            aria-label={clip.phase === 'recording' ? 'Stop recording' : 'Speak your answer'}
          >
            {clip.phase === 'recording' ? <StopIcon size={20} /> : <MicIcon size={22} />}
          </button>
          <span className="small" style={{ fontSize: 14 }}>
            {clip.phase === 'recording'
              ? `Listening… ${clip.seconds}s. Tap to stop.`
              : voiceNote
                ? 'Got it. Tap again to record over it.'
                : 'What went well? Was there a moment you felt stuck? Just talk.'}
          </span>
        </div>
        <div className="field">
          <label htmlFor="note">Or type it</label>
          <textarea id="note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </section>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary" onClick={save}>
        Save
      </button>
    </main>
  )
}
