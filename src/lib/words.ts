// My Words: the words worth practising, collected from her own rehearsals and preparation.
//
// Life of a word:
//   practising -> (3 good tries in practice) -> ready -> (said right in a real rehearsal) -> mastered
// If a later rehearsal flags it again, it goes back to practising.
import type { Feedback, Rehearsal, Speech, WordEntry } from '../types'
import { deleteWord, getWord, listWords, saveWord } from './db'

export const GOOD_TRIES_NEEDED = 3

const clean = (w: string) => w.toLowerCase().replace(/[^a-z'-]/g, '')

export async function addWord(word: string, extra: Partial<WordEntry> = {}) {
  const w = clean(word)
  if (!w) return
  const existing = await getWord(w)
  if (existing) {
    // Flagged again after being ready or mastered: back to practice.
    const reopened = existing.status !== 'practising' && extra.said
    await saveWord({
      ...existing,
      ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)),
      status: reopened ? 'practising' : existing.status,
      goodTries: reopened ? 0 : existing.goodTries,
      masteredAt: reopened ? undefined : existing.masteredAt,
    })
    return
  }
  await saveWord({ word: w, status: 'practising', goodTries: 0, addedAt: Date.now(), ...extra })
}

/** After a rehearsal: collect the words Demixi was sure about, and promote "ready" words she now says right. */
export async function learnFromRehearsal(r: Rehearsal, fb: Feedback, speech: Speech) {
  const flagged = new Set<string>()
  for (const f of fb.fixes) {
    if (f.kind !== 'pronunciation' || !f.word) continue
    flagged.add(clean(f.word))
    await addWord(f.word, { said: f.said, correct: f.correct, speechId: speech.id, rehearsalId: r.id, timeSec: f.timeSec })
  }
  const unsure = new Set(fb.notSure.map((n) => clean(n.word)))
  const spoken = new Set(speech.text.toLowerCase().split(/[^a-z'-]+/))
  for (const w of await listWords()) {
    if (w.status === 'ready' && spoken.has(w.word) && !flagged.has(w.word) && !unsure.has(w.word)) {
      await saveWord({ ...w, status: 'mastered', masteredAt: Date.now() })
    }
  }
}

/** She says she pronounces it right: take it off the list. */
export const dropWord = (word: string) => deleteWord(clean(word))

export async function recordTry(word: string, good: boolean): Promise<WordEntry | undefined> {
  const w = await getWord(clean(word))
  if (!w) return
  const goodTries = good ? Math.min(GOOD_TRIES_NEEDED, w.goodTries + 1) : w.goodTries
  const status = w.status === 'practising' && goodTries >= GOOD_TRIES_NEEDED ? 'ready' : w.status
  const next = { ...w, goodTries, status, lastPractisedAt: Date.now() } as WordEntry
  await saveWord(next)
  return next
}

/** Words for today's practice: still practising first, least recently practised first. */
export async function wordsForToday(n = 3) {
  const all = await listWords()
  const rank = (w: WordEntry) => (w.status === 'practising' ? 0 : w.status === 'ready' ? 1 : 2)
  return all
    .filter((w) => w.status !== 'mastered')
    .sort((a, b) => rank(a) - rank(b) || (a.lastPractisedAt ?? 0) - (b.lastPractisedAt ?? 0))
    .slice(0, n)
}

export async function wordCounts() {
  const all = await listWords()
  return {
    practising: all.filter((w) => w.status !== 'mastered').length,
    mastered: all.filter((w) => w.status === 'mastered').length,
  }
}
