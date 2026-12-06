// Demixi's voice: turns a short text into natural speech with Gemini's text-to-speech.
// Returns a small MP3 as base64 (about 10x smaller than WAV, so it reaches the phone fast).
// The phone caches each clip, so the same words never cost twice.
import { Mp3Encoder } from '@breezystack/lamejs'

const VOICE = process.env.GEMINI_VOICE || 'Sulafat' // listed by Google as "Warm"
const DEFAULT_STYLE = 'warm, calm and encouraging, like a kind mentor, with a gentle Indian English accent, at a relaxed pace'

// Models with a free tier come first. Older models use generateContent; the newest use the Interactions API.
const ATTEMPTS = [
  ...(process.env.GEMINI_TTS_MODEL ? [{ api: 'interactions', model: process.env.GEMINI_TTS_MODEL }, { api: 'generate', model: process.env.GEMINI_TTS_MODEL }] : []),
  { api: 'generate', model: 'gemini-3.1-flash-tts-preview' },
  { api: 'generate', model: 'gemini-2.5-flash-preview-tts' },
  { api: 'interactions', model: 'gemini-3.8-flash-tts' },
]

let preferred = null // remembered while this server instance stays warm

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })
  const key = process.env.GEMINI_API_KEY
  if (!key) return res.status(503).json({ error: 'The Gemini key is missing in Vercel.' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const text = String(body.text || '').trim().slice(0, 700)
  const style = String(body.style || DEFAULT_STYLE).slice(0, 200)
  if (!text) return res.status(400).json({ error: 'Nothing to say.' })

  let lastError = 'Demixi could not make her voice right now.'
  let limited = false
  // Try the model that worked last time first, so we don't waste time on ones that aren't available.
  const order = preferred ? [preferred, ...ATTEMPTS.filter((a) => a !== preferred)] : ATTEMPTS
  for (const a of order) {
    try {
      const out = a.api === 'generate' ? await viaGenerate(a.model, key, text, style) : await viaInteractions(a.model, key, text, style)
      if (out.ok) {
        preferred = a
        return res.status(200).json({ audioBase64: toMp3Base64(out.pcm, out.rate), mimeType: 'audio/mpeg', model: a.model })
      }
      if (out.status === 429) limited = true
      lastError = out.error || lastError
    } catch {
      // try the next model
    }
  }
  return res.status(limited ? 429 : 502).json({ error: limited ? "Today's free voice limit is used up." : lastError })
}

async function viaGenerate(model, key, text, style) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Say this, ${style}: ${text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
      },
    }),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok) return { ok: false, status: r.status, error: data?.error?.message }
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)
  if (!part) return { ok: false, status: 502, error: 'No audio came back.' }
  return { ok: true, ...toPcm(part.inlineData.data, part.inlineData.mimeType) }
}

async function viaInteractions(model, key, text, style) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      model,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: VOICE }] },
    }),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok) return { ok: false, status: r.status, error: data?.error?.message }
  for (const step of data?.steps || []) {
    for (const c of step?.content || []) {
      if (c?.type === 'audio' && c.data) return { ok: true, ...toPcm(c.data, c.mime_type || c.mimeType) }
    }
  }
  return { ok: false, status: 502, error: 'No audio came back.' }
}

// Gemini returns either raw 16-bit PCM (usually 24 kHz mono) or a WAV file. Get the raw samples either way.
function toPcm(b64, mime) {
  const buf = Buffer.from(b64, 'base64')
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF') {
    const rate = buf.readUInt32LE(24)
    let off = 12
    while (off + 8 <= buf.length) {
      const id = buf.subarray(off, off + 4).toString('ascii')
      const size = buf.readUInt32LE(off + 4)
      if (id === 'data') return { pcm: buf.subarray(off + 8, off + 8 + size), rate }
      off += 8 + size
    }
    return { pcm: buf.subarray(44), rate }
  }
  const rate = Number((/rate=(\d+)/.exec(mime || '') || [])[1]) || 24000
  return { pcm: buf, rate }
}

function toMp3Base64(pcmBuf, rate) {
  // Copy into a fresh, aligned buffer (Node may hand us an oddly aligned slice).
  const n = Math.floor(pcmBuf.length / 2)
  const ab = new ArrayBuffer(n * 2)
  new Uint8Array(ab).set(pcmBuf.subarray(0, n * 2))
  const samples = new Int16Array(ab)
  const enc = new Mp3Encoder(1, rate, 48)
  const parts = []
  for (let i = 0; i < samples.length; i += 11520) {
    const out = enc.encodeBuffer(samples.subarray(i, i + 11520))
    if (out.length) parts.push(Buffer.from(out))
  }
  const end = enc.flush()
  if (end.length) parts.push(Buffer.from(end))
  return Buffer.concat(parts).toString('base64')
}
