export type Speech = {
  id: string
  title: string
  audience: string
  date: string // yyyy-mm-dd, may be empty
  minutes: number
  text: string
  createdAt: number
}

export type Confidence = 'high' | 'medium' | 'low'

export type Fix = {
  kind: 'pronunciation' | 'pace' | 'fillers' | 'pausing' | 'skipped' | 'other'
  title: string
  explanation: string
  word?: string // the word to say correctly, for "Hear correct"
  said?: string // how she said it, e.g. DE-vel-op-ment
  correct?: string // how to say it, e.g. de-VEL-op-ment
  timeSec?: number // roughly where in the recording
  confidence: Confidence
}

export type NotSure = {
  word: string
  note: string
  timeSec?: number
}

export type Feedback = {
  spoken: string // what Demixi says aloud first
  fixes: Fix[]
  notSure: NotSure[]
  better: string[]
  fillerCount: number
}

export type Rehearsal = {
  id: string
  speechId: string
  createdAt: number
  durationSec: number
  audio: Blob // MP3
  feedback?: Feedback
  error?: string
  disputed: string[] // titles of fixes she marked "I said it right"
}
