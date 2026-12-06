// Records a short clip (a word, a sentence, a one-minute talk) and hands back a small MP3.
import { useEffect, useRef, useState } from 'react'
import { startRecording, toMp3, type Recorder } from './audio'
import { haptic } from './haptics'
import { stopAll } from './player'

export type ClipPhase = 'idle' | 'recording' | 'working'

export function useClip(maxSec: number, onDone: (mp3: Blob, durationSec: number) => Promise<void> | void) {
  const [phase, setPhase] = useState<ClipPhase>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const rec = useRef<Recorder | null>(null)
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })

  const stop = async () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    haptic.stop()
    setPhase('working')
    try {
      const { mp3, durationSec } = await toMp3(await r.stop())
      await doneRef.current(mp3, durationSec)
    } catch {
      setError("That didn't record properly. Please try again.")
    }
    setPhase('idle')
  }
  const stopRef = useRef(stop)
  useEffect(() => {
    stopRef.current = stop
  })

  useEffect(() => {
    if (phase !== 'recording') return
    const t = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [phase])

  useEffect(() => {
    if (phase === 'recording' && seconds >= maxSec) stopRef.current()
  }, [seconds, maxSec, phase])

  useEffect(() => () => rec.current?.cancel(), [])

  const start = async () => {
    setError('')
    stopAll()
    try {
      rec.current = await startRecording()
      haptic.start()
      setSeconds(0)
      setPhase('recording')
    } catch {
      haptic.warn()
      setError('Demixi needs the microphone. Tap again and choose "Allow".')
    }
  }

  return { phase, seconds, error, start, stop, toggle: () => (phase === 'recording' ? stop() : phase === 'idle' ? start() : undefined) }
}
