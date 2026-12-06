// Stage 4: quick practice help.
//   mode "word-info":  everything for a My Words card (how to say it, a tip, an example)
//   mode "word-check": listens to her saying one word and says whether it was right
//   mode "talk":       short feedback on a 60-second on-the-spot talk
//   mode "reflect":    Demixi's reply after the real event, with one thing to carry forward
import { askJson, clip, readBody, sendError } from './_gemini.js'

const PERSONA = `You are Demixi, a personal speech coach for an experienced English teacher in India. Her first language is English and her Indian English accent is correct: never push a British or American sound, never flag accent features (retroflex t/d, syllable-timed rhythm, v/w closeness, unaspirated p/t/k, Indian English vowels). Friendly mentor: warm, honest, brief.`

const INFO = {
  system: `${PERSONA}
Explain one word she wants to practise. Use simple capitalised-stress spelling (e.g. ih-PIT-uh-mee), never IPA.
"pronounce": the correct pronunciation. "beats": number of syllables. "tip": one or two short sentences that make it stick (compare to an everyday word, or tap out the beats); mention what she said wrong if given. "example": one natural sentence she might say at school or on stage. "meaning": a short plain meaning. "simpler": a simpler word or phrase with the same meaning, or empty.`,
  schema: {
    type: 'OBJECT',
    properties: {
      pronounce: { type: 'STRING' },
      beats: { type: 'INTEGER' },
      tip: { type: 'STRING' },
      example: { type: 'STRING' },
      meaning: { type: 'STRING' },
      simpler: { type: 'STRING' },
    },
    required: ['pronounce', 'beats', 'tip', 'example', 'meaning'],
  },
}

const CHECK = {
  system: `${PERSONA}
Listen to a short recording of her saying ONE practice word. Judge only what matters for clarity: which syllable is stressed, and whether any sounds are added, missing or wrong. Her accent is correct.
"verdict": "right" if a listener would hear the word correctly, "not-yet" if the stress or a sound is clearly wrong, "unclear" if the recording is too quiet, cut off, noisy, or the word isn't there. Be strict about honesty: if you are not sure, say "unclear" rather than guessing.
"heardAs": how it sounded, in capitalised-stress spelling. "tip": one short, warm, specific sentence (for "right", a brief well done; for "not-yet", exactly what to change; for "unclear", how to record better).`,
  schema: {
    type: 'OBJECT',
    properties: {
      heardAs: { type: 'STRING' },
      verdict: { type: 'STRING', enum: ['right', 'not-yet', 'unclear'] },
      tip: { type: 'STRING' },
    },
    required: ['heardAs', 'verdict', 'tip'],
    propertyOrdering: ['heardAs', 'verdict', 'tip'],
  },
}

const TALK = {
  system: `${PERSONA}
She just spoke on the spot, with no script, for about a minute, on the prompt given. Listen and give short, practical feedback on delivery only: structure (did she open clearly, make a point, close), filler words, and pace. Don't judge pronunciation of single words here.
"heard": a verbatim transcript including fillers. "fillerCount": how many um/uh/you know/basically-as-filler. "pace": "too fast", "good" or "too slow". "wentWell": one short genuine strength. "nextTime": the single most useful change, one short sentence. "spoken": what you say to her aloud: 2 or 3 short sentences, under 50 words, no symbols.`,
  schema: {
    type: 'OBJECT',
    properties: {
      heard: { type: 'STRING' },
      fillerCount: { type: 'INTEGER' },
      pace: { type: 'STRING', enum: ['too fast', 'good', 'too slow'] },
      wentWell: { type: 'STRING' },
      nextTime: { type: 'STRING' },
      spoken: { type: 'STRING' },
    },
    required: ['heard', 'fillerCount', 'pace', 'wentWell', 'nextTime', 'spoken'],
    propertyOrdering: ['heard', 'fillerCount', 'pace', 'wentWell', 'nextTime', 'spoken'],
  },
}

const REFLECT = {
  system: `${PERSONA}
She has just given a real speech on stage and is telling you how it went. She rated her confidence from 1 (very nervous) to 5 (very confident). She may have spoken (audio attached) or typed a note, or said nothing.
"heard": what she said, transcribed (empty if no audio). "reply": what you say to her aloud: 2 or 3 short, warm, honest sentences under 60 words that respond to what she actually said and acknowledge the work she put in. No generic praise, no symbols. If she felt nervous, be kind and practical, never dismissive. "takeaway": the single most useful thing to carry into her next speech, one short sentence, grounded in what she said or in her preparation.`,
  schema: {
    type: 'OBJECT',
    properties: { heard: { type: 'STRING' }, reply: { type: 'STRING' }, takeaway: { type: 'STRING' } },
    required: ['heard', 'reply', 'takeaway'],
    propertyOrdering: ['heard', 'reply', 'takeaway'],
  },
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })
  const b = readBody(req)
  try {
    if (b.mode === 'word-info') {
      const word = clip(b.word, 60).trim()
      if (!word) return res.status(400).json({ error: 'No word given.' })
      const text = `Word: ${word}\nHow she said it (may be empty): ${clip(b.said, 60)}\nA sentence from her speech that uses it (may be empty): ${clip(b.sentence, 400)}`
      const { data } = await askJson({ system: INFO.system, parts: [{ text }], schema: INFO.schema, temperature: 0.3 })
      return res.status(200).json({ info: { ...data, beats: Number(data.beats) || 0, simpler: data.simpler || '' } })
    }
    if (b.mode === 'word-check') {
      if (!b.audioBase64 || !b.word) return res.status(400).json({ error: 'The recording or the word was missing.' })
      const parts = [
        { inlineData: { mimeType: 'audio/mp3', data: b.audioBase64 } },
        { text: `The word she is practising: "${clip(b.word, 60)}". Correct pronunciation: ${clip(b.pronounce, 60) || 'standard'}. Listen and judge.` },
      ]
      const { data } = await askJson({ system: CHECK.system, parts, schema: CHECK.schema, temperature: 0.1 })
      return res.status(200).json({ check: data })
    }
    if (b.mode === 'talk') {
      if (!b.audioBase64) return res.status(400).json({ error: 'The recording was missing.' })
      const parts = [
        { inlineData: { mimeType: 'audio/mp3', data: b.audioBase64 } },
        { text: `Prompt she was given: "${clip(b.prompt, 300)}". Recording length: about ${Math.round(Number(b.durationSec) || 0)} seconds.` },
      ]
      const { data } = await askJson({ system: TALK.system, parts, schema: TALK.schema, temperature: 0.3 })
      return res.status(200).json({ talk: data })
    }
    if (b.mode === 'reflect') {
      const facts = [
        `Speech: ${clip(b.title, 200)}`,
        `Her confidence on stage: ${Math.max(1, Math.min(5, Number(b.confidence) || 3))} out of 5`,
        `Rehearsals she did: ${Number(b.rehearsals) || 0}`,
        `Words she fixed while preparing: ${clip(b.fixedWords, 300) || 'none recorded'}`,
        `The main things Demixi flagged in her last rehearsal: ${clip(b.lastIssues, 400) || 'none'}`,
        `What she typed (may be empty): ${clip(b.note, 1500)}`,
      ].join('\n')
      const parts = b.audioBase64 ? [{ inlineData: { mimeType: 'audio/mp3', data: b.audioBase64 } }, { text: facts }] : [{ text: facts }]
      const { data } = await askJson({ system: REFLECT.system, parts, schema: REFLECT.schema, temperature: 0.5 })
      return res.status(200).json({ reflection: data })
    }
    return res.status(400).json({ error: 'Unknown practice mode.' })
  } catch (e) {
    return sendError(res, e)
  }
}
