import type { Feedback, Speech, Suggestion } from '../types'
import { blobToBase64 } from './audio'

export type FeedbackRequest = {
  audio: Blob
  durationSec: number
  script: string
  performanceScript?: string
  title: string
  audience: string
  previousIssues: string[]
  trustedWords: string[]
}

export async function requestFeedback(req: FeedbackRequest): Promise<Feedback> {
  const audioBase64 = await blobToBase64(req.audio)
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType: 'audio/mp3',
      durationSec: req.durationSec,
      script: req.script,
      performanceScript: req.performanceScript,
      title: req.title,
      audience: req.audience,
      previousIssues: req.previousIssues,
      trustedWords: req.trustedWords,
    }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.error) {
    throw new Error(data?.error || 'Demixi could not reach the server. Check the internet connection and try again.')
  }
  return data.feedback as Feedback
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.error) {
    throw new Error(data?.error || 'Demixi could not reach the server. Check the internet connection and try again.')
  }
  return data as T
}

const speechInfo = (s: Speech, text: string) => ({ text, title: s.title, audience: s.audience, minutes: s.minutes })

export async function requestSuggestions(s: Speech): Promise<Suggestion[]> {
  const data = await post<{ suggestions: Suggestion[] }>('/api/prepare', { mode: 'suggest', ...speechInfo(s, s.originalText ?? s.text) })
  return data.suggestions
}

export async function requestScript(s: Speech, finalText: string): Promise<string> {
  const data = await post<{ script: string }>('/api/prepare', { mode: 'script', ...speechInfo(s, finalText) })
  return data.script
}
