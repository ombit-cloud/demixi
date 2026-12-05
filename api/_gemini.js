// Shared helper for talking to Gemini from Demixi's server functions.
// Files starting with "_" are not published as their own endpoints on Vercel.

export const TEXT_MODELS = [process.env.GEMINI_MODEL, 'gemini-3.5-flash', 'gemini-2.5-flash'].filter(Boolean)

export class GeminiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/**
 * Ask Gemini for JSON. Tries each model in turn when one isn't available.
 * @returns {Promise<{ data: any, model: string }>}
 */
export async function askJson({ system, parts, schema, temperature = 0.3, models = TEXT_MODELS }) {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new GeminiError(503, "Demixi's brain isn't connected yet: the Gemini key is missing in Vercel.")
  let last = new GeminiError(502, 'Demixi could not get an answer right now. Please try again in a minute.')
  for (const model of [...new Set(models)]) {
    let r
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature },
        }),
      })
    } catch {
      last = new GeminiError(502, 'Demixi could not reach Gemini. Please check the internet and try again.')
      continue
    }
    if (r.status === 404) continue
    if (r.status === 429) throw new GeminiError(429, "Demixi has reached today's free limit. Please try again a little later.")
    const body = await r.json().catch(() => null)
    if (!r.ok) {
      last = new GeminiError(502, body?.error?.message ? `Gemini: ${body.error.message}` : last.message)
      if (r.status === 400 && /model/i.test(last.message)) continue
      throw last
    }
    const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
    const data = parseJson(text)
    if (data) return { data, model }
    last = new GeminiError(502, 'Demixi got muddled writing the answer. Please try again.')
  }
  throw last
}

export function parseJson(s) {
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

export function readBody(req) {
  if (typeof req.body === 'string') return parseJson(req.body) || {}
  return req.body || {}
}

export const clip = (s, n) => String(s || '').slice(0, n)
export const list = (a) => (Array.isArray(a) && a.length ? a.slice(0, 30).map((x) => clip(x, 120)).join('; ') : 'none')

export function sendError(res, e) {
  const status = e instanceof GeminiError ? e.status : 500
  return res.status(status).json({ error: e?.message || 'Something went wrong.' })
}
