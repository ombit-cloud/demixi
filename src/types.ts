export type Speech = {
  id: string
  title: string
  audience: string
  date: string // yyyy-mm-dd, may be empty
  minutes: number
  text: string // the final speech she rehearses
  createdAt: number
  originalText?: string // what she pasted, before any suggestions
  script?: string // performance script with marks: / // *stress* ^up ^down [slow]...[/slow]
  watchWords?: string[] // words she chose to practise (feeds My Words in stage 4)
  prepared?: 'done' | 'skipped'
  checkIn?: CheckIn
}

export type CheckIn = {
  confidence: number // 1 very nervous … 5 very confident
  note?: string // what she said or typed about it
  reply?: string // Demixi's answer
  takeaway?: string // one thing to carry into the next speech
  at: number
}

export type SuggestionKind = 'easier' | 'breath' | 'word'

export type Suggestion = {
  id: string
  kind: SuggestionKind
  original: string // exact text from the speech
  replacement: string // what to say instead (for 'word', the simpler alternative)
  why: string
  word?: string // for 'word': the tricky word
  pronounce?: string // for 'word': e.g. ih-PIT-uh-mee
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

export type WordInfo = {
  pronounce: string // e.g. ih-PIT-uh-mee
  beats: number
  tip: string
  example: string
  meaning: string
  simpler?: string
}

export type WordStatus = 'practising' | 'ready' | 'mastered'

export type WordEntry = {
  word: string // lowercase, the key
  status: WordStatus
  said?: string // how she said it, e.g. EP-i-tome
  correct?: string
  info?: WordInfo
  goodTries: number // good tries in practice; 3 makes it "ready"
  speechId?: string
  rehearsalId?: string
  timeSec?: number
  addedAt: number
  lastPractisedAt?: number
  masteredAt?: number
}

export type WordCheck = { heardAs: string; verdict: 'right' | 'not-yet' | 'unclear'; tip: string }

export type TalkResult = {
  heard: string
  fillerCount: number
  pace: 'too fast' | 'good' | 'too slow'
  wentWell: string
  nextTime: string
  spoken: string
}

export type Reflection = { heard: string; reply: string; takeaway: string }
