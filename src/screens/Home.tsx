import { useEffect, useState } from 'react'
import { CheckIcon, DemixiMark, MicIcon, PlusIcon, SoundButton } from '../components'
import { listRehearsals, listSpeeches } from '../lib/db'
import { isActive, say, stopAll, toggle, usePlayer } from '../lib/player'
import { daysUntil, niceDate, today } from '../lib/dates'
import { getSetting } from '../lib/db'
import { wordCounts } from '../lib/words'
import { hapticsOn, setHaptics } from '../lib/haptics'
import type { Rehearsal, Speech } from '../types'

export type ServerState = 'checking' | 'ok' | 'no-key' | 'unreachable'

function pickNext(speeches: Speech[]): Speech | undefined {
  const upcoming = speeches.filter((s) => s.date && s.date >= today()).sort((a, b) => a.date.localeCompare(b.date))
  return upcoming[0] ?? speeches[0]
}

export default function Home({
  server,
  canInstall,
  onInstall,
  version,
}: {
  server: ServerState
  canInstall: boolean
  onInstall: () => void
  version: string
}) {
  const [next, setNext] = useState<Speech | null | undefined>(undefined)
  const [rehearsals, setRehearsals] = useState<Rehearsal[]>([])
  const player = usePlayer()
  const [buzzOn, setBuzzOn] = useState(hapticsOn())
  const [counts, setCounts] = useState({ practising: 0, mastered: 0 })
  const [dailyDone, setDailyDone] = useState(false)

  useEffect(() => () => stopAll(), [])

  useEffect(() => {
    wordCounts().then(setCounts)
    getSetting<string>('dailyDone').then((d) => setDailyDone(d === today()))
    listSpeeches().then(async (all) => {
      const n = pickNext(all) ?? null
      setNext(n)
      if (n) setRehearsals(await listRehearsals(n.id))
    })
  }, [])

  const message = buildMessage(next, rehearsals)
  const statusText = {
    checking: 'Checking server…',
    ok: 'Server connected',
    'no-key': 'Server connected · Gemini key missing',
    unreachable: 'Server not reachable',
  }[server]

  return (
    <main className="screen stagger">
      <div className="brand">
        <DemixiMark size={32} />
        Demixi
      </div>
      <h1>{next ? 'Ready when you are.' : "Hello. I'm Demixi."}</h1>

      <section className="card card-indigo" aria-label="Message from Demixi">
        <p className="card-text">{message}</p>
        <SoundButton
          className="btn-pill btn-white"
          label="Hear Demixi"
          active={isActive(player, 'home') && player.status === 'playing'}
          loading={player.id === 'home' && player.status === 'loading'}
          onClick={() => toggle('home', () => say('home', message))}
        />
      </section>

      {canInstall && (
        <section className="card card-marigold">
          <span className="card-title">Put Demixi on your home screen</span>
          <button className="btn btn-primary" onClick={onInstall}>
            Install Demixi
          </button>
        </section>
      )}

      {next === undefined ? null : next ? (
        <section className="card">
          <span className="label">NEXT ON STAGE</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="card-title">{next.title}</span>
            <span className="meta">{[niceDate(next.date), `${next.minutes} min`, next.audience].filter(Boolean).join(' · ')}</span>
          </div>
          <div className="pills">
            <span className="pill pill-indigo">
              {rehearsals.length} rehearsal{rehearsals.length === 1 ? '' : 's'}
            </span>
          </div>
          <a className="btn btn-primary" href={`#/rehearse/${next.id}`}>
            <MicIcon /> {rehearsals.length ? 'Rehearse again' : 'Start first rehearsal'}
          </a>
          <a className="link-center" href={`#/speech/${next.id}`}>
            Open speech
          </a>
        </section>
      ) : (
        <section className="card">
          <span className="label">NEXT ON STAGE</span>
          <span className="card-title">No speech yet</span>
          <a className="btn btn-primary" href="#/new">
            <PlusIcon /> Add your first speech
          </a>
        </section>
      )}

      <div className="grid-2">
        <a className="card card-marigold card-link" href="#/daily">
          <span className="card-title">Today's 5 minutes</span>
          <p className="small">{counts.practising ? `${Math.min(3, counts.practising)} words · 1 line · 1 quick talk` : '1 line · 1 quick talk'}</p>
          {dailyDone ? (
            <span className="ok-text" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <CheckIcon /> Done today
            </span>
          ) : (
            <span className="go">Start</span>
          )}
        </a>
        <a className="card card-link" href="#/words">
          <span className="card-title">My Words</span>
          <p className="small">
            {counts.practising} practising · {counts.mastered} mastered
          </p>
          <span className="go">Open list</span>
        </a>
      </div>

      {next && (
        <a className="btn btn-outline" href="#/new">
          <PlusIcon /> New speech
        </a>
      )}

      <button
        className="link-center"
        aria-pressed={buzzOn}
        onClick={() => {
          setHaptics(!buzzOn)
          setBuzzOn(!buzzOn)
        }}
      >
        Vibration: {buzzOn ? 'On' : 'Off'}
      </button>

      <p className="status" role="status">
        <span className={'dot ' + (server === 'ok' ? 'ok' : server === 'checking' ? '' : 'bad')} />
        Version {version} · {statusText}
      </p>
    </main>
  )
}

function buildMessage(next: Speech | null | undefined, rehearsals: Rehearsal[]) {
  if (!next) {
    return "I'll help you prepare your speeches, rehearse them out loud, and tell you honestly what to fix. Let's start by adding your next speech."
  }
  const d = daysUntil(next.date)
  const when = d === null ? '' : d === 0 ? 'Your speech is today. ' : d === 1 ? 'Your speech is tomorrow. ' : d > 1 ? `Your speech is in ${d} days. ` : ''
  const last = [...rehearsals].reverse().find((r) => r.feedback)
  if (!last?.feedback) return `${when}Let's hear it out loud. Find a quiet spot and do a full run.`
  const top = last.feedback.fixes.find((f) => !last.disputed.includes(f.title))
  return top
    ? `${when}Last time, the main thing to fix was: ${top.title}. Let's see if it's better this run.`
    : `${when}Your last rehearsal was clean. One more full run will make it feel natural.`
}
