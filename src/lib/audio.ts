// Recording on the phone, then shrinking the recording to a small MP3 so it can be sent for feedback.
import { Mp3Encoder } from '@breezystack/lamejs'

export type Recorder = {
  pause: () => void
  resume: () => void
  stop: () => Promise<Blob>
  level: () => number // 0..1, for the live sound bars
  cancel: () => void
}

export async function startRecording(): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m))
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  rec.start(1000)

  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  ctx.createMediaStreamSource(stream).connect(analyser)
  const buf = new Uint8Array(analyser.fftSize)

  const release = () => {
    stream.getTracks().forEach((t) => t.stop())
    ctx.close().catch(() => {})
  }

  return {
    pause: () => rec.state === 'recording' && rec.pause(),
    resume: () => rec.state === 'paused' && rec.resume(),
    level: () => {
      analyser.getByteTimeDomainData(buf)
      let peak = 0
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128))
      return Math.min(1, peak / 64)
    },
    stop: () =>
      new Promise<Blob>((resolve) => {
        rec.onstop = () => {
          release()
          resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }))
        }
        rec.stop()
      }),
    cancel: () => {
      rec.onstop = null
      if (rec.state !== 'inactive') rec.stop()
      release()
    },
  }
}

// Turn any recording into a 16 kHz mono MP3 (about 1 MB for 5 minutes).
// Gemini understands MP3, and a small file uploads quickly on a phone connection.
export async function toMp3(recording: Blob): Promise<{ mp3: Blob; durationSec: number }> {
  const raw = await recording.arrayBuffer()
  const decodeCtx = new AudioContext()
  const decoded = await decodeCtx.decodeAudioData(raw)
  decodeCtx.close().catch(() => {})

  const rate = 16000
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate)
  const src = offline.createBufferSource()
  src.buffer = decoded
  src.connect(offline.destination)
  src.start()
  const mono = (await offline.startRendering()).getChannelData(0)

  const pcm = new Int16Array(mono.length)
  for (let i = 0; i < mono.length; i++) {
    const s = Math.max(-1, Math.min(1, mono[i]))
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }

  const enc = new Mp3Encoder(1, rate, 32)
  const parts: Uint8Array[] = []
  const block = 1152 * 20
  for (let i = 0; i < pcm.length; i += block) {
    const out = enc.encodeBuffer(pcm.subarray(i, i + block))
    if (out.length) parts.push(new Uint8Array(out))
    // Let the screen breathe while encoding long speeches.
    if (i % (block * 50) === 0) await new Promise((r) => setTimeout(r, 0))
  }
  const end = enc.flush()
  if (end.length) parts.push(new Uint8Array(end))
  return { mp3: new Blob(parts as BlobPart[], { type: 'audio/mpeg' }), durationSec: decoded.duration }
}

export function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })
}

// Play a few seconds of her own recording, starting a little before the moment Demixi pointed to.
let current: HTMLAudioElement | null = null
export function playClip(audio: Blob, fromSec = 0, seconds = 4) {
  current?.pause()
  const url = URL.createObjectURL(audio)
  const el = new Audio(url)
  current = el
  el.currentTime = Math.max(0, fromSec - 1)
  el.play().catch(() => {})
  const stopAt = Math.max(0, fromSec - 1) + seconds
  el.ontimeupdate = () => {
    if (el.currentTime >= stopAt) el.pause()
  }
  el.onpause = () => URL.revokeObjectURL(url)
}

export function formatTime(sec: number) {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
