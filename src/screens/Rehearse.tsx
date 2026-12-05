import { useEffect, useRef, useState } from 'react'
import { MicIcon, PauseIcon, PlayIcon, Spinner, TopBar } from '../components'
import { formatTime, startRecording, toMp3, type Recorder } from '../lib/audio'
import { getSpeech, listRehearsals, newId, saveRehearsal } from '../lib/db'
import { getFeedback } from '../lib/feedback'
import { haptic } from '../lib/haptics'
import MarkedScript from '../MarkedScript'
import type { Rehearsal, Speech } from '../types'

const MAX_SECONDS = 12 * 60 // keeps each upload under the server's size limit
type Phase = 'ready' | 'recording' | 'paused' | 'working'

export default function Rehearse({ id }: { id: string }) {
  const [speech, setSpeech] = useState<Speech | null>(null)
  const [count, setCount] = useState(0)
  const [phase, setPhase] = useState<Phase>('ready')
  const [seconds, setSeconds] = useState(0)
  const [level, setLevel] = useState(0)
  const [workMsg, setWorkMsg] = useState('')
  const [error, setError] = useState('')
  const rec = useRef<Recorder | null>(null)
  const wake = useRef<{ release: () => Promise<void> } | null>(null)

  useEffect(() => {
    getSpeech(id).then((s) => setSpeech(s ?? null))
    listRehearsals(id).then((r) => setCount(r.length))
    return () => {
      rec.current?.cancel()
      wake.current?.release().catch(() => {})
    }
  }, [id])

  // Timer and sound level while recording.
  useEffect(() => {
    if (phase !== 'recording') return
    const t = setInterval(() => setSeconds((s) => s + 1), 1000)
    let raf = 0
    const tick = () => {
      setLevel(rec.current?.level() ?? 0)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      clearInterval(t)
      cancelAnimationFrame(raf)
    }
  }, [phase])

  const finishRef = useRef<() => void>(() => {})
  useEffect(() => {
    if (seconds >= MAX_SECONDS && phase === 'recording') finishRef.current()
  }, [seconds, phase])

  const start = async () => {
    setError('')
    try {
      rec.current = await startRecording()
      haptic.start()
      setSeconds(0)
      setPhase('recording')
      // Keep the screen awake during the speech, where the phone allows it.
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
      wake.current = (await nav.wakeLock?.request('screen').catch(() => null)) ?? null
    } catch {
      haptic.warn()
      setError('Demixi needs the microphone. Tap Start again and choose "Allow" when the phone asks.')
    }
  }

  const togglePause = () => {
    if (!rec.current) return
    haptic.pause()
    if (phase === 'recording') {
      rec.current.pause()
      setPhase('paused')
    } else {
      rec.current.resume()
      setPhase('recording')
    }
  }

  const finish = async () => {
    if (!rec.current || !speech) return
    haptic.stop()
    setPhase('working')
    wake.current?.release().catch(() => {})
    setWorkMsg('Saving your rehearsal…')
    const raw = await rec.current.stop()
    rec.current = null
    let rehearsal: Rehearsal
    try {
      const { mp3, durationSec } = await toMp3(raw)
      rehearsal = { id: newId(), speechId: speech.id, createdAt: Date.now(), durationSec, audio: mp3, disputed: [] }
      await saveRehearsal(rehearsal)
    } catch {
      setPhase('ready')
      haptic.warn()
      setError("Sorry, that recording couldn't be saved. Please try once more.")
      return
    }
    const done = await getFeedback(rehearsal, speech, setWorkMsg)
    if (done.feedback) haptic.ready()
    else haptic.warn()
    sessionStorage.setItem('demixi-autoplay', rehearsal.id)
    window.location.hash = `#/feedback/${rehearsal.id}`
  }
  useEffect(() => {
    finishRef.current = finish
  })

  if (!speech) return <Spinner>Opening your speech…</Spinner>
  if (phase === 'working') return <Spinner>{workMsg}</Spinner>

  const active = phase === 'recording' || phase === 'paused'

  return (
    <main className="screen stage">
      <TopBar back={`#/speech/${speech.id}`} label={`Rehearsal ${count + 1} · ${speech.title}`} dark />

      <div className="stage-timer">
        <span className="stage-status">
          <span className={'dot ' + (phase === 'recording' ? 'live' : '')} />
          {phase === 'recording' ? 'Demixi is listening' : phase === 'paused' ? 'Paused' : 'Ready when you are'}
        </span>
        <span className="stage-clock">{formatTime(seconds)}</span>
        <span className="stage-sub">of about {speech.minutes}:00</span>
      </div>

      <div className="stage-script" aria-label="Your speech">
        {speech.script ? (
          <MarkedScript script={speech.script} watchWords={speech.watchWords} />
        ) : (
          speech.text.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)
        )}
      </div>

      <div className="bars" aria-hidden="true">
        {Array.from({ length: 13 }, (_, i) => (
          <span key={i} style={{ height: 8 + Math.round(level * 36 * (0.5 + 0.5 * Math.abs(Math.sin(i * 1.7 + seconds)))) }} />
        ))}
      </div>

      {error && (
        <p className="error-dark" role="alert">
          {error}
        </p>
      )}

      {!active ? (
        <button className="stage-start" onClick={start}>
          <MicIcon size={22} /> Start
        </button>
      ) : (
        <div className="stage-controls">
          <button className="stage-round" onClick={togglePause} aria-label={phase === 'paused' ? 'Resume' : 'Pause'}>
            {phase === 'paused' ? <PlayIcon size={22} /> : <PauseIcon size={22} />}
          </button>
          <button className="stage-finish" onClick={finish} aria-label="Finish and get feedback">
            <span />
          </button>
          <span style={{ width: 60 }} />
        </div>
      )}
      <p className="stage-tip">{active ? 'Tap the square when you finish.' : 'Find a quiet spot and speak as if you were on stage.'}</p>
    </main>
  )
}
