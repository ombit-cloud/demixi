// Demixi's feedback on one rehearsal.
// Accuracy: Gemini listens TWICE, independently, and first writes down exactly what it heard.
// A pronunciation mistake only counts as "Fix this" when both listens agree; otherwise it's "Not sure".
import { askJson, clip, list, readBody, sendError } from './_gemini.js'

const SYSTEM = `You are Demixi, a personal speech coach for one person: an experienced English teacher in India rehearsing a speech she will give on stage. Her first language is English.

Personality: a friendly mentor. Warm in tone, honest and direct in content. No flattery.

How to work:
1. FIRST, listen carefully and fill "heard" with a verbatim transcript of what she actually said: include every um, uh, false start, repeated word and skipped word. Where a word sounded wrong, write it the way it sounded using capitalised stress, e.g. DE-vel-op-ment or EP-i-tome. Do not tidy it up.
2. THEN compare "heard" with the script she meant to say, and only then write the feedback.

Rules:
- Her Indian English accent is CORRECT. Never flag accent features (retroflex t/d, syllable-timed rhythm, v/w closeness, unaspirated p/t/k, Indian English vowel qualities). Never suggest a British or American sound.
- Only flag genuine problems a listener would notice: a word with the wrong syllable stressed, a word with added, missing or wrong sounds, skipped or garbled words from the script, rushed sections, missing pauses where the script marks // or /, stress missing on *marked* words, not slowing at [slow] sections, monotone stretches, filler words.
- Be honest about certainty. "high" only when the audio clearly shows it. If unclear, put the word in "notSure". A wrong correction is worse than a missed one.
- Order fixes by importance, at most 6. Merge all filler words into one fix.
- "said" and "correct" use simple capitalised-stress spelling, never IPA. "word" is the single word to practise, lowercase.
- "timeSec" is roughly where in the recording the issue happens, in seconds.
- "better": real improvements compared with the previous rehearsal's issues, plus at most one genuine strength. Short items.
- Write in clear, warm, simple English, addressed to her as "you".`

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    heard: { type: 'STRING' },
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
        propertyOrdering: ['kind', 'word', 'said', 'correct', 'title', 'explanation', 'timeSec', 'confidence'],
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
    spoken: { type: 'STRING' },
  },
  required: ['heard', 'fixes', 'notSure', 'better', 'fillerCount', 'spoken'],
  propertyOrdering: ['heard', 'fixes', 'notSure', 'better', 'fillerCount', 'spoken'],
}

const SPOKEN_SYSTEM = `You are Demixi, a friendly but honest speech coach talking to an experienced teacher right after her rehearsal. Write what you will say aloud: 2 to 4 short sentences, under 70 words, plain spoken English, no lists, no symbols, no stress spellings. Mention the single most important thing to fix (or, if nothing, that it was clean). If something improved since last time, say so briefly. Only mention points from the feedback given to you.`

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })
  const { audioBase64, mimeType, durationSec, script, performanceScript, title, audience, previousIssues, trustedWords } = readBody(req)
  if (!audioBase64 || !script) return res.status(400).json({ error: 'The recording or the speech text was missing.' })

  const prompt = [
    `Speech title: ${clip(title, 200)}`,
    `Audience: ${clip(audience, 300)}`,
    `Recording length: about ${Math.round(Number(durationSec) || 0)} seconds.`,
    `Words she says she pronounces correctly (only flag these if the error is unmistakable): ${list(trustedWords)}`,
    `Issues from her previous rehearsal of this speech: ${list(previousIssues)}`,
    'The script she meant to say:',
    '"""',
    clip(script, 20000),
    '"""',
    performanceScript
      ? `Her performance script with delivery marks (/ short pause, // pause and breathe, *stress*, ↗ rise, ↘ fall, [slow]...[/slow] slow down):\n"""\n${clip(performanceScript, 24000)}\n"""`
      : '',
    'Listen to the attached recording. First write "heard", then the feedback.',
  ]
    .filter(Boolean)
    .join('\n')

  const parts = [{ inlineData: { mimeType: mimeType || 'audio/mp3', data: audioBase64 } }, { text: prompt }]
  const listen = (temperature) => askJson({ system: SYSTEM, parts, schema: SCHEMA, temperature }).then((r) => r.data)

  // Two independent listens, at the same time so it isn't slower.
  const [a, b] = await Promise.allSettled([listen(0.35), listen(0.6)])
  const passes = [a, b].filter((p) => p.status === 'fulfilled').map((p) => p.value)
  if (!passes.length) return sendError(res, a.reason || b.reason)

  const merged = passes.length === 2 ? mergeListens(passes[0], passes[1], trustedWords) : singleListen(passes[0], trustedWords)

  // Rewrite the spoken summary so it matches exactly what survived the double check.
  try {
    const { data } = await askJson({
      system: SPOKEN_SYSTEM,
      parts: [{ text: JSON.stringify({ fixes: merged.fixes.map((f) => f.title), notSure: merged.notSure.map((n) => n.word), better: merged.better }) }],
      schema: { type: 'OBJECT', properties: { spoken: { type: 'STRING' } }, required: ['spoken'] },
      temperature: 0.5,
    })
    if (data.spoken) merged.spoken = String(data.spoken).trim()
  } catch {
    // keep the first listen's summary
  }

  return res.status(200).json({ feedback: merged, listens: passes.length })
}

const norm = (w) => String(w || '').toLowerCase().replace(/[^a-z'-]/g, '')
const trustedSet = (t) => new Set((Array.isArray(t) ? t : []).map(norm))

// Combine two listens: agreement on a pronunciation mistake = sure; seen only once = not sure.
export function mergeListens(a, b, trustedWords) {
  const trusted = trustedSet(trustedWords)
  const pron = (p) => (p.fixes || []).filter((f) => f && f.kind === 'pronunciation' && f.confidence !== 'low' && norm(f.word || f.title))
  const bWords = new Map(pron(b).map((f) => [norm(f.word || f.title), f]))
  const fixes = []
  const notSure = []

  for (const f of pron(a)) {
    const w = norm(f.word || f.title)
    if (trusted.has(w) && f.confidence !== 'high') continue
    if (bWords.has(w)) {
      fixes.push({ ...f, word: w, confidence: 'high' })
      bWords.delete(w)
    } else notSure.push({ word: f.word || f.title, note: 'I noticed this on one listen but not the other. Listen to yours and decide.', timeSec: f.timeSec })
  }
  for (const [w, f] of bWords) {
    if (trusted.has(w)) continue
    notSure.push({ word: f.word || w, note: 'I noticed this on one listen but not the other. Listen to yours and decide.', timeSec: f.timeSec })
  }

  // Delivery points (pace, pauses, fillers…): keep when sure, or when both listens raised the same kind.
  const bKinds = new Set((b.fixes || []).filter((f) => f && f.kind !== 'pronunciation').map((f) => f.kind))
  const seenKinds = new Set()
  for (const f of a.fixes || []) {
    if (!f || f.kind === 'pronunciation' || seenKinds.has(f.kind)) continue
    if (f.confidence === 'high' || bKinds.has(f.kind)) {
      fixes.push({ ...f, word: f.word ? norm(f.word) : undefined })
      seenKinds.add(f.kind)
    }
  }

  const fixed = new Set(fixes.map((f) => f.word).filter(Boolean))
  const nsSeen = new Set()
  const allNotSure = [...notSure, ...(a.notSure || []), ...(b.notSure || [])].filter((n) => {
    const w = norm(n && n.word)
    if (!w || fixed.has(w) || trusted.has(w) || nsSeen.has(w)) return false
    nsSeen.add(w)
    return true
  })

  return finish({
    fixes,
    notSure: allNotSure,
    better: (a.better && a.better.length ? a.better : b.better) || [],
    fillerCount: Math.round(((Number(a.fillerCount) || 0) + (Number(b.fillerCount) || 0)) / 2),
    spoken: a.spoken || b.spoken || '',
  })
}

// Only one listen succeeded: be extra careful with pronunciation.
export function singleListen(a, trustedWords) {
  const trusted = trustedSet(trustedWords)
  const fixes = []
  const notSure = [...(a.notSure || [])]
  for (const f of a.fixes || []) {
    if (!f || !f.title) continue
    const w = norm(f.word)
    if (w && trusted.has(w) && f.confidence !== 'high') continue
    if (f.kind === 'pronunciation' && f.confidence !== 'high') {
      notSure.push({ word: f.word || f.title, note: f.explanation, timeSec: f.timeSec })
      continue
    }
    if (f.confidence === 'low') continue
    fixes.push({ ...f, word: w || undefined })
  }
  return finish({ fixes, notSure, better: a.better || [], fillerCount: Number(a.fillerCount) || 0, spoken: a.spoken || '' })
}

function finish(fb) {
  return {
    spoken: String(fb.spoken || '').trim(),
    fixes: fb.fixes.slice(0, 6),
    notSure: fb.notSure.filter((n) => n && n.word).slice(0, 4),
    better: (Array.isArray(fb.better) ? fb.better : []).filter(Boolean).slice(0, 4),
    fillerCount: Number.isFinite(fb.fillerCount) ? fb.fillerCount : 0,
  }
}
