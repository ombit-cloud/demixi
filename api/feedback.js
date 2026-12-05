// Demixi's feedback: sends one rehearsal recording plus the speech script to Gemini,
// and returns structured, honest feedback. The Gemini key stays here on the server.

const MODELS = [process.env.GEMINI_MODEL, 'gemini-3.5-flash', 'gemini-2.5-flash'].filter(Boolean)

const SYSTEM = `You are Demixi, a personal speech coach for one person: an experienced English teacher in India who is rehearsing a speech she will give on stage. Her first language is English.

Your personality: a friendly mentor. Warm in tone, but honest and direct in content. No flattery, no sugar-coating, no filler praise.

Core rules:
1. Her Indian English accent is CORRECT. Never flag accent features (for example retroflex t/d, syllable-timed rhythm, "v/w" closeness, unaspirated p/t/k, vowel qualities typical of Indian English). Never suggest she sound British or American.
2. Only flag GENUINE problems that a listener would notice or that affect clarity: a word with the wrong syllable stressed (e.g. DE-vel-op-ment instead of de-VEL-op-ment), a word with added, missing or wrong sounds (e.g. "pronounciation", EP-i-tome instead of ih-PIT-uh-mee), skipped or garbled words from the script, rushed sections, missing pauses, monotone stretches, and filler words (um, uh, you know, basically, actually used as filler).
3. Be honest about certainty. Only put a pronunciation problem in "fixes" when you are confident from the audio. If audio is unclear or you are unsure, put the word in "notSure" instead. A wrong correction is worse than a missed one, because it damages her trust.
4. Compare what she said with the script she meant to say.
5. Order fixes by importance. At most 6 fixes. Merge filler words into one fix.
6. "said" and "correct" use simple capitalised-stress spelling like de-VEL-op-ment, never IPA.
7. "word" is the single word to practise, lowercase, when the fix is about one word.
8. "timeSec" is roughly where in the recording the issue happens, in seconds, if you can tell.
9. "better" lists real improvements compared with the previous rehearsal's issues (only if they are now fixed), plus at most one genuine strength of this rehearsal. Keep each item short. Empty list if nothing qualifies.
10. "spoken" is what you say to her aloud first: 2 to 4 short sentences, under 70 words, plain spoken English, no lists, no symbols, no stress spellings. Mention the most important thing to fix. If the recording has no speech, or is clearly not this speech, say so plainly and return no fixes.
11. Write everything in clear, simple, warm British-Indian English. Address her as "you".`

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    spoken: { type: 'STRING' },
    fixes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: { type: 'STRING', enum: ['pronunciation', 'pace', 'fillers', 'pausing', 'skipped', 'other'] },
          title: { type: 'STRING' },
          explanation: { type: 'STRING' },
          word: { type: 'STRING' },
          said: { type: 'STRING' },
          correct: { type: 'STRING' },
          timeSec: { type: 'NUMBER' },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        },
        required: ['kind', 'title', 'explanation', 'confidence'],
      },
    },
    notSure: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { word: { type: 'STRING' }, note: { type: 'STRING' }, timeSec: { type: 'NUMBER' } },
        required: ['word', 'note'],
      },
    },
    better: { type: 'ARRAY', items: { type: 'STRING' } },
    fillerCount: { type: 'INTEGER' },
  },
  required: ['spoken', 'fixes', 'notSure', 'better', 'fillerCount'],
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })

  const key = process.env.GEMINI_API_KEY
  if (!key) return res.status(503).json({ error: "Demixi's brain isn't connected yet: the Gemini key is missing in Vercel." })

  const body = typeof req.body === 'string' ? safeJson(req.body) : req.body
  const { audioBase64, mimeType, durationSec, script, title, audience, previousIssues, trustedWords } = body || {}
  if (!audioBase64 || !script) return res.status(400).json({ error: 'The recording or the speech text was missing.' })

  const prompt = [
    `Speech title: ${clip(title, 200)}`,
    `Audience: ${clip(audience, 300)}`,
    `Recording length: about ${Math.round(Number(durationSec) || 0)} seconds.`,
    `Words she says she pronounces correctly (do not flag these unless the error is unmistakable): ${list(trustedWords)}`,
    `Issues from her previous rehearsal of this speech: ${list(previousIssues)}`,
    'The script she meant to say:',
    '"""',
    clip(script, 20000),
    '"""',
    'Listen to the attached recording and give your feedback.',
  ].join('\n')

  const payload = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mimeType || 'audio/mp3', data: audioBase64 } }, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.3 },
  }

  let lastError = 'Demixi could not get feedback right now. Please try again in a minute.'
  for (const model of [...new Set(MODELS)]) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(payload),
      })
      if (r.status === 404) continue // model name not available: try the next one
      if (r.status === 429) {
        return res.status(429).json({ error: "Demixi has reached today's free limit. Please try again a little later." })
      }
      const data = await r.json().catch(() => null)
      if (!r.ok) {
        lastError = data?.error?.message ? `Gemini: ${data.error.message}` : lastError
        if (r.status === 400 && /model/i.test(lastError)) continue
        break
      }
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
      const parsed = safeJson(text)
      if (!parsed) {
        lastError = 'Demixi heard you but got muddled writing the feedback. Please try again.'
        continue
      }
      return res.status(200).json({ feedback: tidy(parsed, trustedWords), model })
    } catch {
      lastError = 'Demixi could not reach Gemini. Please try again.'
    }
  }
  return res.status(502).json({ error: lastError })
}

// Keep only confident pronunciation corrections; anything less certain becomes "Not sure".
function tidy(fb, trustedWords) {
  const trusted = new Set((Array.isArray(trustedWords) ? trustedWords : []).map((w) => String(w).toLowerCase()))
  const fixes = []
  const notSure = Array.isArray(fb.notSure) ? fb.notSure.filter((n) => n && n.word) : []
  for (const f of Array.isArray(fb.fixes) ? fb.fixes : []) {
    if (!f || !f.title) continue
    const word = f.word ? String(f.word).toLowerCase() : ''
    if (word && trusted.has(word) && f.confidence !== 'high') continue
    if (f.kind === 'pronunciation' && f.confidence !== 'high') {
      notSure.push({ word: f.word || f.title, note: f.explanation, timeSec: f.timeSec })
      continue
    }
    if (f.confidence === 'low') continue
    fixes.push({ ...f, word: word || undefined })
  }
  return {
    spoken: String(fb.spoken || '').trim(),
    fixes: fixes.slice(0, 6),
    notSure: notSure.slice(0, 4),
    better: (Array.isArray(fb.better) ? fb.better : []).filter(Boolean).slice(0, 4),
    fillerCount: Number.isFinite(fb.fillerCount) ? fb.fillerCount : 0,
  }
}

function safeJson(s) {
  try {
    return JSON.parse(s)
  } catch {
    const m = String(s).match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0])
    } catch {
      return null
    }
  }
}
const clip = (s, n) => String(s || '').slice(0, n)
const list = (a) => (Array.isArray(a) && a.length ? a.slice(0, 30).map((x) => clip(x, 120)).join('; ') : 'none')
