import type { Feedback, Reflection, Speech, Suggestion, TalkResult, WordCheck, WordInfo } from '../types'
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

export async function requestWordInfo(word: string, said?: string, sentence?: string): Promise<WordInfo> {
  return (await post<{ info: WordInfo }>('/api/practice', { mode: 'word-info', word, said, sentence })).info
}

export async function checkWord(audio: Blob, word: string, pronounce?: string): Promise<WordCheck> {
  const audioBase64 = await blobToBase64(audio)
  return (await post<{ check: WordCheck }>('/api/practice', { mode: 'word-check', audioBase64, word, pronounce })).check
}

export async function requestTalk(audio: Blob, prompt: string, durationSec: number): Promise<TalkResult> {
  const audioBase64 = await blobToBase64(audio)
  return (await post<{ talk: TalkResult }>('/api/practice', { mode: 'talk', audioBase64, prompt, durationSec })).talk
}

export async function requestReflection(input: {
  audio?: Blob
  note?: string
  confidence: number
  title: string
  rehearsals: number
  fixedWords: string
  lastIssues: string
}): Promise<Reflection> {
  const audioBase64 = input.audio ? await blobToBase64(input.audio) : undefined
  const { audio, ...rest } = input
  void audio
  return (await post<{ reflection: Reflection }>('/api/practice', { mode: 'reflect', audioBase64, ...rest })).reflection
}
