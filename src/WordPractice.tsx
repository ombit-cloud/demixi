// The heart of a My Words card: hear it, then say it and get an instant check.
import { useState } from 'react'
import { MicIcon, SoundButton, StopIcon } from './components'
import { checkWord } from './lib/api'
import { haptic } from './lib/haptics'
import { playRecording, say, toggle, usePlayer } from './lib/player'
import { useClip } from './lib/useClip'
import { GOOD_TRIES_NEEDED, recordTry } from './lib/words'
import type { WordCheck, WordEntry } from './types'

export function HearButtons({ entry, recording }: { entry: WordEntry; recording?: Blob }) {
  const player = usePlayer()
  const b = (key: string, label: string, start: () => void, cls = 'btn-pill btn-soft') => (
    <SoundButton
      key={key}
      label={label}
      className={cls}
      active={player.id === key && player.status === 'playing'}
      loading={player.id === key && player.status === 'loading'}
      onClick={() => toggle(key, start)}
    />
  )
  const w = entry.word
  return (
    <div className="actions">
      {recording && entry.timeSec !== undefined && b(w + ':yours', 'Yours', () => playRecording(w + ':yours', recording, entry.timeSec, 3), 'btn-pill btn-line')}
      {b(w + ':correct', 'Correct', () => say(w + ':correct', w), 'btn-pill btn-primary-pill')}
      {b(w + ':slow', 'Slowly', () => say(w + ':slow', w, { slow: true }))}
    </div>
  )
}

export default function TryIt({ entry, onUpdate }: { entry: WordEntry; onUpdate: (e: WordEntry) => void }) {
  const [result, setResult] = useState<WordCheck | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [mine, setMine] = useState<Blob | null>(null)
  const player = usePlayer()

  const clip = useClip(4, async (mp3) => {
    setMine(mp3)
    setChecking(true)
    setError('')
    try {
      const check = await checkWord(mp3, entry.word, entry.info?.pronounce ?? entry.correct)
      setResult(check)
      if (check.verdict === 'right') haptic.ready()
      else if (check.verdict === 'not-yet') haptic.warn()
      if (check.verdict !== 'unclear') {
        const updated = await recordTry(entry.word, check.verdict === 'right')
        if (updated) onUpdate(updated)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    }
    setChecking(false)
  })

  const busy = checking || clip.phase === 'working'
  const dots = Array.from({ length: GOOD_TRIES_NEEDED }, (_, i) => i < entry.goodTries)
  const done = entry.status !== 'practising'

  return (
    <section className={'card try ' + (result?.verdict === 'right' ? 'try-right' : result?.verdict === 'not-yet' ? 'try-wrong' : '')}>
      <span className="card-title">
        {busy ? 'Listening…' : clip.phase === 'recording' ? 'Say it now, then tap to stop' : done ? 'Practised. Well done.' : 'Your turn. Say it once.'}
      </span>
      <button
        className={'try-mic' + (clip.phase === 'recording' ? ' live' : '')}
        onClick={clip.toggle}
        disabled={busy}
        aria-label={clip.phase === 'recording' ? 'Stop recording' : `Record yourself saying ${entry.word}`}
      >
        {busy ? <span className="mini-spinner big" aria-hidden="true" /> : clip.phase === 'recording' ? <StopIcon size={26} /> : <MicIcon size={28} />}
      </button>
      {result && !busy && (
        <div className="try-result" role="status">
          <strong>{result.verdict === 'right' ? 'That sounded right.' : result.verdict === 'not-yet' ? 'Not quite yet.' : "I couldn't hear it clearly."}</strong>
          {result.verdict !== 'right' && result.heardAs && <span className="small">I heard: {result.heardAs}</span>}
          <span className="small">{result.tip}</span>
        </div>
      )}
      {(error || clip.error) && (
        <p className="error" role="alert">
          {error || clip.error}
        </p>
      )}
      <div className="dots" aria-label={`${entry.goodTries} of ${GOOD_TRIES_NEEDED} good tries`}>
        {dots.map((on, i) => (
          <span key={i} className={on ? 'on' : ''} />
        ))}
      </div>
      <span className="small" style={{ textAlign: 'center' }}>
        {entry.status === 'mastered'
          ? 'Mastered: you said it right in a real rehearsal.'
          : done
            ? 'Demixi will listen for it in your next rehearsal.'
            : `${entry.goodTries} of ${GOOD_TRIES_NEEDED} good tries`}
      </span>
      {mine && !busy && (
        <SoundButton
          className="btn-pill btn-line"
          label="Hear my try"
          active={player.id === 'mytry' && player.status === 'playing'}
          loading={false}
          onClick={() => toggle('mytry', () => playRecording('mytry', mine))}
        />
      )}
    </section>
  )
}
