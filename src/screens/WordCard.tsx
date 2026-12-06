import { useEffect, useState } from 'react'
import { Spinner, TopBar } from '../components'
import { requestWordInfo } from '../lib/api'
import { getRehearsal, getSpeech, getWord, saveWord } from '../lib/db'
import { prefetchMany, stopAll } from '../lib/player'
import { dropWord } from '../lib/words'
import type { WordEntry } from '../types'
import TryIt, { HearButtons } from '../WordPractice'

export default function WordCard({ word }: { word: string }) {
  const [entry, setEntry] = useState<WordEntry | null | undefined>(undefined)
  const [source, setSource] = useState('')
  const [recording, setRecording] = useState<Blob | undefined>()
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    let live = true
    getWord(word).then(async (w) => {
      if (!live) return
      setEntry(w ?? null)
      if (!w) return
      prefetchMany([w.word])
      const speech = w.speechId ? await getSpeech(w.speechId) : undefined
      if (w.rehearsalId) setRecording((await getRehearsal(w.rehearsalId))?.audio)
      if (speech && live) setSource(`Found in “${speech.title}”${w.rehearsalId ? '' : ' while preparing'}`)
      if (!w.info) {
        // First time: ask Demixi for the details, then keep them on the phone.
        const sentence = speech?.text.split(/(?<=[.!?])\s+/).find((s) => s.toLowerCase().includes(w.word))
        try {
          const info = await requestWordInfo(w.word, w.said, sentence)
          const withInfo = { ...w, info }
          await saveWord(withInfo)
          if (live) setEntry(withInfo)
        } catch {
          // the card still works without the extra details
        }
      }
    })
    return () => {
      live = false
      stopAll()
    }
  }, [word])

  if (entry === undefined) return <Spinner>Opening your word…</Spinner>
  if (entry === null)
    return (
      <main className="screen">
        <TopBar back="#/words" label="My Words" />
        <p className="lead">This word isn't in My Words any more.</p>
      </main>
    )

  const info = entry.info
  return (
    <main className="screen stagger">
      <TopBar back="#/words" label="My Words" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {source && <span className="meta">{source}</span>}
        <h1 className="big-word">{entry.word}</h1>
      </div>

      <div className="said-row">
        {entry.said ? (
          <span className="said">
            <small>YOU SAID</small>
            {entry.said}
          </span>
        ) : (
          <span className="said soft">
            <small>WATCH OUT FOR</small>
            {info ? `${info.beats} beats` : '…'}
          </span>
        )}
        <span className="correct">
          <small>SAY IT</small>
          {info?.pronounce ?? entry.correct ?? '…'}
        </span>
      </div>

      <HearButtons entry={entry} recording={recording} />

      {info ? (
        <>
          <section className="card">
            <span className="card-title">Demixi's tip</span>
            <p className="card-text body">{info.tip}</p>
          </section>
          <section className="card">
            <span className="card-title">Use it naturally</span>
            <p className="card-text">“{info.example}”</p>
            <p className="small">
              Means: {info.meaning.replace(/\.?\s*$/, '.')}
              {info.simpler ? ` A simpler choice on stage: “${info.simpler}”.` : ''}
            </p>
          </section>
        </>
      ) : (
        <p className="small">Getting Demixi's tip…</p>
      )}

      <TryIt key={entry.word} entry={entry} onUpdate={setEntry} />

      {confirm ? (
        <div className="card" role="alert">
          <span className="card-title">Take “{entry.word}” off My Words?</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => dropWord(entry.word).then(() => (window.location.hash = '#/words'))}>
              Yes, I know it
            </button>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setConfirm(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button className="link-center" onClick={() => setConfirm(true)}>
          I already say this one right
        </button>
      )}
    </main>
  )
}
