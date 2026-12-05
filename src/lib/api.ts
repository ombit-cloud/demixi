import type { Feedback } from '../types'
import { blobToBase64 } from './audio'

export type FeedbackRequest = {
  audio: Blob
  durationSec: number
  script: string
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
