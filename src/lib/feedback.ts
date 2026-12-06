import type { Rehearsal, Speech } from '../types'
import { requestFeedback } from './api'
import { getTrustedWords, listRehearsals, saveRehearsal } from './db'
import { prefetchVoice } from './player'
import { learnFromRehearsal } from './words'

// Ask Gemini for feedback on a saved rehearsal. Used after recording, and again from "Try again".
export async function getFeedback(r: Rehearsal, speech: Speech, onMsg: (m: string) => void = () => {}) {
  const previous = (await listRehearsals(speech.id)).filter((x) => x.id !== r.id && x.feedback).pop()
  const previousIssues = previous?.feedback?.fixes.map((f) => (f.word ? `${f.title} (${f.word})` : f.title)) ?? []
  onMsg('Demixi is listening back…')
  try {
    const feedback = await requestFeedback({
      audio: r.audio,
      durationSec: r.durationSec,
      script: speech.text,
      performanceScript: speech.script,
      title: speech.title,
      audience: speech.audience,
      previousIssues,
      trustedWords: await getTrustedWords(),
    })
    r.feedback = feedback
    r.error = undefined
    await learnFromRehearsal(r, feedback, speech).catch(() => {})
    // Prepare Demixi's spoken summary now, so it plays straight away on the feedback screen.
    if (feedback.spoken) {
      onMsg('Demixi is getting ready to talk you through it…')
      await prefetchVoice(feedback.spoken)
    }
  } catch (e) {
    r.error = e instanceof Error ? e.message : 'Something went wrong.'
  }
  await saveRehearsal(r)
  return r
}

