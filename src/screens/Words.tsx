import { useEffect, useState } from 'react'
import { CheckIcon, DemixiMark } from '../components'
import { listWords } from '../lib/db'
import { GOOD_TRIES_NEEDED } from '../lib/words'
import type { WordEntry } from '../types'

export default function Words() {
  const [words, setWords] = useState<WordEntry[] | null>(null)
  useEffect(() => {
    listWords().then((all) => setWords(all.sort((a, b) => b.addedAt - a.addedAt)))
  }, [])

  const practising = words?.filter((w) => w.status === 'practising') ?? []
  const ready = words?.filter((w) => w.status === 'ready') ?? []
  const mastered = words?.filter((w) => w.status === 'mastered') ?? []

  const row = (w: WordEntry) => (
    <a key={w.word} className="word-row" href={`#/word/${encodeURIComponent(w.word)}`}>
      <span className="word-row-main">
        <strong>{w.word}</strong>
        <span className="meta">{w.info?.pronounce ?? w.correct ?? ''}</span>
      </span>
      {w.status === 'mastered' ? (
        <span className="ok-text" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <CheckIcon /> Mastered
        </span>
      ) : (
        <span className="dots small-dots" aria-label={`${w.goodTries} of ${GOOD_TRIES_NEEDED} good tries`}>
          {Array.from({ length: GOOD_TRIES_NEEDED }, (_, i) => (
            <span key={i} className={i < w.goodTries ? 'on' : ''} />
          ))}
        </span>
      )}
    </a>
  )

  return (
    <main className="screen stagger">
      <h1>My Words</h1>
      {words && words.length === 0 && (
        <div className="empty">
          <DemixiMark size={56} />
          <p>Words worth practising will collect here: ones Demixi hears you stumble on, and ones you choose to practise while preparing a speech.</p>
        </div>
      )}
      {words && words.length > 0 && (
        <a className="btn btn-primary" href="#/daily">
          Start today's 5 minutes
        </a>
      )}
      {practising.length > 0 && (
        <section className="card">
          <span className="card-title">Practising ({practising.length})</span>
          {practising.map(row)}
        </section>
      )}
      {ready.length > 0 && (
        <section className="card">
          <span className="card-title">Ready for your next speech ({ready.length})</span>
          <p className="small">Practised well. Demixi will check them when you next rehearse.</p>
          {ready.map(row)}
        </section>
      )}
      {mastered.length > 0 && (
        <section className="card card-teal">
          <span className="card-title">Mastered ({mastered.length})</span>
          {mastered.map(row)}
        </section>
      )}
    </main>
  )
}
