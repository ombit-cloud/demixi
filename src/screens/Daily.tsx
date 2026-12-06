import { useEffect, useState } from 'react'
import { CheckIcon, DemixiMark, MicIcon, SoundButton, Spinner, StopIcon } from '../components'
import MarkedScript from '../MarkedScript'
import { requestTalk, requestWordInfo } from '../lib/api'
import { today } from '../lib/dates'
import { listSpeeches, saveWord, setSetting } from '../lib/db'
import { haptic } from '../lib/haptics'
import { playRecording, prefetchMany, say, stopAll, toggle, usePlayer } from '../lib/player'
import { useClip } from '../lib/useClip'
import { wordsForToday } from '../lib/words'
import type { Speech, TalkResult, WordEntry } from '../types'
import TryIt, { HearButtons } from '../WordPractice'

const PROMPTS = [
  'Welcome a new colleague to the staff room.',
  'Thank the parents for coming to the parent-teacher meeting.',
  'Congratulate the winning sports team at assembly.',
  'Introduce the chief guest at a school function.',
  'Give a short vote of thanks after a cultural programme.',
  'Wish the Class 10 students luck before their board exams.',
  'Announce a change to the timetable at morning assembly.',
  "Say a few words on Teachers' Day about why you teach.",
]

type Step =
  | { kind: 'word'; entry: WordEntry }
  | { kind: 'line'; marked: string; plain: string; speech: Speech }
  | { kind: 'talk'; prompt: string }

const strip = (s: string) => s.replace(/\[\/?slow\]/g, '').replace(/[*↗↘]/g, '').replace(/\s\/\/?(?=\s|$)/g, '').replace(/\s+/g, ' ').trim()

// One line from her current speech to practise delivery on: the "slow down" line if there is one.
function pickLine(s: Speech): { marked: string; plain: string } | null {
  if (s.script) {
    const slow = /\[slow\]([\s\S]+?)\[\/slow\]/.exec(s.script)
    const marked = slow ? `[slow]${slow[1].trim()}[/slow]` : s.script.split(/\n\s*\n/)[0].split(/\s\/\/\s/)[0]
    return { marked, plain: strip(marked) }
  }
  const first = s.text.split(/(?<=[.!?])\s+/)[0]
  return first ? { marked: first, plain: first } : null
}

export default function Daily() {
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [i, setI] = useState(0)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      const words = await wordsForToday(3)
      const speeches = await listSpeeches()
      const current = speeches.find((s) => s.date && s.date >= today()) ?? speeches[0]
      const line = current ? pickLine(current) : null
      const dayNo = Math.floor(Date.now() / 86400000)
      const built: Step[] = [
        ...words.map((entry) => ({ kind: 'word' as const, entry })),
        ...(line && current ? [{ kind: 'line' as const, ...line, speech: current }] : []),
        { kind: 'talk' as const, prompt: PROMPTS[dayNo % PROMPTS.length] },
      ]
      prefetchMany([...words.map((w) => w.word), line?.plain ?? ''])
      if (live) setSteps(built)
    })()
    return () => {
      live = false
      stopAll()
    }
  }, [])

  if (!steps) return <Spinner>Getting today's practice ready…</Spinner>

  const finish = async () => {
    stopAll()
    await setSetting('dailyDone', today())
    haptic.ready()
    setFinished(true)
  }

  if (finished)
    return (
      <main className="screen stagger">
        <div className="empty">
          <DemixiMark size={64} />
          <h1>Done for today</h1>
          <p>
            {steps.length} {steps.length === 1 ? 'step' : 'steps'} practised. Small and often is exactly how it sticks.
          </p>
          <a className="btn btn-primary" href="#/" style={{ alignSelf: 'stretch' }}>
            Back home
          </a>
        </div>
      </main>
    )

  const step = steps[i]
  const last = i === steps.length - 1
  const label = step.kind === 'word' ? 'MY WORD' : step.kind === 'line' ? 'FROM YOUR SPEECH' : 'ON THE SPOT · 60 SECONDS'

  return (
    <main className="screen">
      <div className="topbar" style={{ justifyContent: 'space-between' }}>
        <a href="#/" className="round-btn" aria-label="Close" onClick={stopAll}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </a>
        <span className="topbar-label">
          {i + 1} of {steps.length}
        </span>
        <span style={{ width: 44 }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1>Today's 5 minutes</h1>
        <div className="progress" aria-hidden="true">
          {steps.map((_, k) => (
            <span key={k} className={k < i ? 'done' : k === i ? 'now' : ''} />
          ))}
        </div>
      </div>

      <div key={i} className="page fwd" style={{ gap: 14 }}>
        <span className="tag">{label}</span>
        {step.kind === 'word' && <WordStep entry={step.entry} />}
        {step.kind === 'line' && <LineStep marked={step.marked} plain={step.plain} />}
        {step.kind === 'talk' && <TalkStep prompt={step.prompt} />}
      </div>

      <button
        className={'btn ' + (last ? 'btn-primary' : 'btn-outline')}
        onClick={() => {
          stopAll()
          if (last) finish()
          else setI(i + 1)
        }}
      >
        {last ? 'Finish for today' : 'Next'}
      </button>
    </main>
  )
}

function WordStep({ entry: initial }: { entry: WordEntry }) {
  const [entry, setEntry] = useState(initial)
  useEffect(() => {
    if (initial.info) return
    let live = true
    requestWordInfo(initial.word, initial.said)
      .then(async (info) => {
        const withInfo = { ...initial, info }
        await saveWord(withInfo)
        if (live) setEntry((e) => ({ ...e, info }))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [initial])
  return (
    <>
      <h2 className="big-word">{entry.word}</h2>
      <span className="say-it">{entry.info?.pronounce ?? entry.correct ?? ''}</span>
      {entry.info?.tip && <p className="card-text body">{entry.info.tip}</p>}
      <HearButtons entry={entry} />
      <TryIt entry={entry} onUpdate={setEntry} />
    </>
  )
}

function LineStep({ marked, plain }: { marked: string; plain: string }) {
  const [mine, setMine] = useState<Blob | null>(null)
  const player = usePlayer()
  const clip = useClip(40, (mp3) => setMine(mp3))
  return (
    <>
      <section className="card script-card">
        <MarkedScript script={marked} />
      </section>
      <p className="small">Say it as if it's the best news of the evening. Pause at the marks.</p>
      <div className="actions">
        <SoundButton
          className="btn-pill btn-soft"
          label="Hear it"
          active={player.id === 'line' && player.status === 'playing'}
          loading={player.id === 'line' && player.status === 'loading'}
          onClick={() => toggle('line', () => say('line', plain))}
        />
        {mine && (
          <SoundButton
            className="btn-pill btn-line"
            label="Hear mine"
            active={player.id === 'mine' && player.status === 'playing'}
            loading={false}
            onClick={() => toggle('mine', () => playRecording('mine', mine))}
          />
        )}
      </div>
      <RecordButton phase={clip.phase} seconds={clip.seconds} onClick={clip.toggle} idleLabel={mine ? 'Record again' : 'Record yourself'} />
      {clip.error && <p className="error">{clip.error}</p>}
    </>
  )
}

function TalkStep({ prompt }: { prompt: string }) {
  const [result, setResult] = useState<TalkResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const clip = useClip(75, async (mp3, dur) => {
    setBusy(true)
    setError('')
    try {
      const t = await requestTalk(mp3, prompt, dur)
      setResult(t)
      haptic.ready()
      say('talk', t.spoken)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    }
    setBusy(false)
  })
  return (
    <>
      <h2 style={{ fontSize: 22, lineHeight: 1.3 }}>{prompt}</h2>
      {!result && <p className="small">Take a few seconds to think: a welcome, one point, a warm close. Then speak for about a minute. No script.</p>}
      {busy ? (
        <div className="inline-wait" role="status">
          <span className="mini-spinner" aria-hidden="true" /> Demixi is listening back…
        </div>
      ) : result ? (
        <section className="card">
          <span className="better">
            <CheckIcon /> {result.wentWell}
          </span>
          <p className="card-text">
            <strong>Next time:</strong> {result.nextTime}
          </p>
          <p className="small">
            Pace: {result.pace} · Filler words: {result.fillerCount}
          </p>
          <button className="text-btn" onClick={() => setResult(null)}>
            Try it again
          </button>
        </section>
      ) : (
        <RecordButton phase={clip.phase} seconds={clip.seconds} onClick={clip.toggle} idleLabel="Start speaking" />
      )}
      {(error || clip.error) && <p className="error">{error || clip.error}</p>}
    </>
  )
}

function RecordButton({ phase, seconds, onClick, idleLabel }: { phase: string; seconds: number; onClick: () => void; idleLabel: string }) {
  return (
    <button className={'btn ' + (phase === 'recording' ? 'btn-recording' : 'btn-primary')} onClick={onClick} disabled={phase === 'working'}>
      {phase === 'recording' ? (
        <>
          <StopIcon size={16} /> Stop · {seconds}s
        </>
      ) : phase === 'working' ? (
        'Saving…'
      ) : (
        <>
          <MicIcon /> {idleLabel}
        </>
      )}
    </button>
  )
}
