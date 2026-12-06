// One player for every sound in Demixi: her recordings, Demixi's voice, and practice words.
// Starting any sound always stops the one before, so nothing overlaps.
import { useSyncExternalStore } from 'react'
import { getVoiceClip, saveVoiceClip } from './db'

export type PlayerState = { id: string | null; status: 'idle' | 'loading' | 'playing' }

let state: PlayerState = { id: null, status: 'idle' }
const listeners = new Set<() => void>()
const set = (s: PlayerState) => {
  state = s
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Which sound is playing or loading right now, for showing play/stop buttons. */
export function usePlayer() {
  return useSyncExternalStore(subscribe, () => state)
}
export const isActive = (s: PlayerState, id: string) => s.id === id && s.status !== 'idle'

let audio: HTMLAudioElement | null = null
let url: string | null = null
let token = 0 // bumps on every stop, so late-arriving sounds don't start

export function stopAll() {
  token++
  if (audio) {
    audio.onended = audio.onerror = audio.ontimeupdate = null
    audio.pause()
  }
  if (url) URL.revokeObjectURL(url)
  audio = null
  url = null
  window.speechSynthesis?.cancel()
  if (state.status !== 'idle') set({ id: null, status: 'idle' })
}

function playBlob(id: string, blob: Blob, fromSec = 0, seconds?: number) {
  const mine = token
  url = URL.createObjectURL(blob)
  const el = new Audio(url)
  audio = el
  const done = () => mine === token && stopAll()
  el.onended = done
  el.onerror = done
  if (seconds !== undefined) {
    const stopAt = fromSec + seconds
    el.ontimeupdate = () => el.currentTime >= stopAt && done()
  }
  const start = () => {
    if (mine !== token) return
    if (fromSec > 0) el.currentTime = fromSec
    set({ id, status: 'playing' })
    el.play().catch(done)
  }
  if (fromSec > 0 && el.readyState < 1) el.onloadedmetadata = start
  else start()
}

/** Play part of her own recording, starting a moment before the point Demixi mentioned. */
export function playRecording(id: string, recording: Blob, fromSec = 0, seconds?: number) {
  stopAll()
  playBlob(id, recording, Math.max(0, fromSec - 1), seconds)
}

/** Demixi says something in her natural Gemini voice (falls back to the phone's voice if needed). */
export async function say(id: string, text: string, opts: { slow?: boolean } = {}) {
  stopAll()
  const mine = token
  set({ id, status: 'loading' })
  try {
    const clip = await getClip(text, !!opts.slow)
    if (mine === token) playBlob(id, clip)
  } catch {
    if (mine === token) deviceSpeak(id, text, !!opts.slow)
  }
}

/** Tap once to play, tap again to stop. */
export function toggle(id: string, start: () => void) {
  if (isActive(state, id)) stopAll()
  else start()
}

/** Fetch a voice clip ahead of time (e.g. while feedback is being prepared). */
export function prefetchVoice(text: string) {
  return getClip(text, false).then(
    () => true,
    () => false,
  )
}

/** Prepare several clips in the background, one at a time (gentle on the free limit). */
let queue: Promise<unknown> = Promise.resolve()
export function prefetchMany(texts: string[]) {
  for (const t of [...new Set(texts.filter(Boolean))]) {
    queue = queue.then(() => getClip(t, false).catch(() => undefined))
  }
  return queue
}

const WORD_STYLE = 'clearly and naturally, with correct word stress, in a warm voice with a gentle Indian English accent'
const SLOW_STYLE = 'slowly and very clearly, keeping the natural word stress, in a warm voice with a gentle Indian English accent'

const inflight = new Map<string, Promise<Blob>>()

function getClip(text: string, slow: boolean): Promise<Blob> {
  const key = (slow ? 'slow|' : '') + text
  const running = inflight.get(key)
  if (running) return running
  const p = fetchClip(text, slow, key).finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

async function fetchClip(text: string, slow: boolean, key: string): Promise<Blob> {
  const cached = await getVoiceClip(key).catch(() => undefined)
  if (cached) return cached
  const isShort = text.split(/\s+/).length <= 3
  const res = await fetch('/api/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, style: slow ? SLOW_STYLE : isShort ? WORD_STYLE : undefined }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.audioBase64) throw new Error(data?.error || 'voice unavailable')
  const blob = await (await fetch(`data:${data.mimeType || 'audio/mpeg'};base64,${data.audioBase64}`)).blob()
  saveVoiceClip(key, blob).catch(() => {})
  return blob
}

// Backup voice: the phone's own text-to-speech, preferring Indian English.
function deviceSpeak(id: string, text: string, slow: boolean) {
  const synth = window.speechSynthesis
  if (!synth) return stopAll()
  const mine = token
  const u = new SpeechSynthesisUtterance(text)
  const voices = synth.getVoices()
  const v = voices.find((x) => x.lang.replace('_', '-').toLowerCase() === 'en-in') ?? voices.find((x) => x.lang.startsWith('en'))
  if (v) u.voice = v
  u.lang = v?.lang ?? 'en-IN'
  u.rate = slow ? 0.55 : 0.95
  u.onend = u.onerror = () => mine === token && stopAll()
  set({ id, status: 'playing' })
  synth.speak(u)
}
