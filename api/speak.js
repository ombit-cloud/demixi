// Demixi's voice: turns a short text into natural speech with Gemini's text-to-speech.
// Returns a WAV file as base64. The phone caches each clip, so the same words never cost twice.

const VOICE = process.env.GEMINI_VOICE || 'Sulafat' // listed by Google as "Warm"
const DEFAULT_STYLE = 'warm, calm and encouraging, like a kind mentor, with a gentle Indian English accent, at a relaxed pace'

// Models with a free tier come first. Older models use generateContent; the newest use the Interactions API.
const ATTEMPTS = [
  ...(process.env.GEMINI_TTS_MODEL ? [{ api: 'interactions', model: process.env.GEMINI_TTS_MODEL }, { api: 'generate', model: process.env.GEMINI_TTS_MODEL }] : []),
  { api: 'generate', model: 'gemini-3.1-flash-tts-preview' },
  { api: 'generate', model: 'gemini-2.5-flash-preview-tts' },
  { api: 'interactions', model: 'gemini-3.8-flash-tts' },
]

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
  for (const a of ATTEMPTS) {
    try {
      const out = a.api === 'generate' ? await viaGenerate(a.model, key, text, style) : await viaInteractions(a.model, key, text, style)
      if (out.ok) return res.status(200).json({ audioBase64: out.wav, mimeType: 'audio/wav', model: a.model })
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
  return { ok: true, wav: toWavBase64(part.inlineData.data, part.inlineData.mimeType) }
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
      if (c?.type === 'audio' && c.data) return { ok: true, wav: toWavBase64(c.data, c.mime_type || c.mimeType) }
    }
  }
  return { ok: false, status: 502, error: 'No audio came back.' }
}

// Older models return raw 16-bit PCM (24 kHz mono); wrap it in a WAV header so phones can play it.
function toWavBase64(b64, mime) {
  const pcm = Buffer.from(b64, 'base64')
  if (pcm.subarray(0, 4).toString('ascii') === 'RIFF') return b64
  const rate = Number((/rate=(\d+)/.exec(mime || '') || [])[1]) || 24000
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20) // PCM
  h.writeUInt16LE(1, 22) // mono
  h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm]).toString('base64')
}
