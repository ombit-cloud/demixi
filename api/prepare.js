// Stage 3: preparing a speech for the stage.
//   mode "suggest": finds spots that could trip her up (hard phrasing, long sentences, tricky words).
//   mode "script":  marks up her final speech for delivery (pauses, stress, voice up/down, slow zones).
import { askJson, clip, readBody, sendError } from './_gemini.js'

const PERSONA = `You are Demixi, a personal speech coach for an experienced English teacher in India who gives prepared speeches on stage (school assemblies, annual days, special occasions). Her first language is English. Her Indian English is correct; never push a British or American style. Be a friendly mentor: warm, honest, practical.`

const SUGGEST_SYSTEM = `${PERSONA}

Task: read her speech as if saying it aloud on stage, and find the few spots that would genuinely trip a speaker up. Kinds:
- "easier": stiff, written-style or AI-sounding phrasing that is awkward to say aloud (e.g. "Furthermore, it is imperative that we acknowledge"). Give a natural spoken alternative in her voice, same meaning.
- "breath": a sentence too long to say comfortably in one breath (roughly 30+ words). Give it split into shorter sentences.
- "word": a word speakers commonly mispronounce or stumble on (e.g. epitome, hierarchy, colleague, entrepreneur, Wednesday, mischievous). "original" is the word exactly as written, "word" is the word in lowercase, "pronounce" is a simple capitalised-stress guide like ih-PIT-uh-mee, and "replacement" is a simpler alternative that fits the sentence (or an empty string if none fits).
Rules:
- "original" MUST be copied exactly, character for character, from the speech (a phrase, sentence or single word).
- At most 6 suggestions in total, most useful first. Fewer is fine. If the speech already reads well aloud, return an empty list.
- Keep her meaning, warmth and any Indian English expressions she uses. Don't make it fancier. Don't correct things that are fine.
- "why" is one short, plain sentence addressed to her as "you".`

const SCRIPT_SYSTEM = `${PERSONA}

Task: turn her final speech into a performance script by adding delivery marks. NEVER add, remove or change any of her words or punctuation; only insert marks.
Marks:
- " / " a short pause at a natural phrase break (every 4 to 10 words).
- " // " a full stop with a breath, where she should pause and look up at the audience (ends of sentences and key moments).
- *word* the one or two words per sentence that carry the meaning and should be stressed (names, numbers, contrasts, the key idea). Never stress small words like "the", "and", "of".
- ↗ before a word where her voice should rise (greetings, the start of a list, questions), ↘ before a word where it should fall to land a statement. Use these sparingly, at most one per sentence.
- [slow]...[/slow] around the 1 to 3 most important lines in the whole speech, where she should slow down.
Keep her paragraph breaks as blank lines.`

const SUGGEST_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: { type: 'STRING', enum: ['easier', 'breath', 'word'] },
          original: { type: 'STRING' },
          replacement: { type: 'STRING' },
          why: { type: 'STRING' },
          word: { type: 'STRING' },
          pronounce: { type: 'STRING' },
        },
        required: ['kind', 'original', 'replacement', 'why'],
      },
    },
  },
  required: ['suggestions'],
}

const SCRIPT_SCHEMA = { type: 'OBJECT', properties: { script: { type: 'STRING' } }, required: ['script'] }

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })
  const { mode, text, title, audience, minutes } = readBody(req)
  const speech = clip(text, 20000).trim()
  if (!speech) return res.status(400).json({ error: 'The speech text was missing.' })
  const context = `Speech title: ${clip(title, 200)}\nAudience: ${clip(audience, 300)}\nPlanned length: about ${Number(minutes) || 5} minutes.\n\nThe speech:\n"""\n${speech}\n"""`

  try {
    if (mode === 'script') {
      const { data } = await askJson({ system: SCRIPT_SYSTEM, parts: [{ text: context }], schema: SCRIPT_SCHEMA, temperature: 0.2 })
      const script = String(data.script || '').trim()
      // Safety check: the words must be exactly hers. If the model changed them, don't use the marks.
      if (!sameWords(script, speech)) return res.status(502).json({ error: 'Demixi changed some words by mistake while marking the script. Please try again.' })
      return res.status(200).json({ script })
    }
    const { data } = await askJson({ system: SUGGEST_SYSTEM, parts: [{ text: context }], schema: SUGGEST_SCHEMA, temperature: 0.3 })
    const seen = new Set()
    const suggestions = (Array.isArray(data.suggestions) ? data.suggestions : [])
      .filter((s) => s && s.original && speech.includes(s.original) && s.original !== s.replacement)
      .filter((s) => !seen.has(s.original) && seen.add(s.original))
      .slice(0, 6)
      .map((s, i) => ({
        id: 's' + i,
        kind: s.kind,
        original: s.original,
        replacement: String(s.replacement || ''),
        why: String(s.why || ''),
        word: s.kind === 'word' ? String(s.word || s.original).toLowerCase() : undefined,
        pronounce: s.kind === 'word' ? String(s.pronounce || '') : undefined,
      }))
    return res.status(200).json({ suggestions })
  } catch (e) {
    return sendError(res, e)
  }
}

export function stripMarks(s) {
  return String(s)
    .replace(/\[\/?slow\]/g, ' ')
    .replace(/[↗↘*]/g, '')
    .replace(/\s\/\/?\s/g, ' ')
}

function words(s) {
  return stripMarks(s)
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

export function sameWords(script, original) {
  const a = words(script)
  const b = words(original)
  if (!a.length || Math.abs(a.length - b.length) > Math.max(2, b.length * 0.02)) return false
  let same = 0
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) same++
  return same / b.length >= 0.97
}
