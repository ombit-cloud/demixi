import { useEffect, useState } from 'react'
import { DemixiMark, PlusIcon } from '../components'
import { listSpeeches } from '../lib/db'
import type { Speech } from '../types'
import { niceDate } from '../lib/dates'

export default function Speeches() {
  const [speeches, setSpeeches] = useState<Speech[] | null>(null)
  useEffect(() => {
    listSpeeches().then(setSpeeches)
  }, [])

  return (
    <main className="screen">
      <h1>Speeches</h1>
      <a className="btn btn-primary" href="#/new">
        <PlusIcon /> New speech
      </a>
      {speeches && speeches.length === 0 && (
        <div className="empty">
          <DemixiMark size={56} />
          <p>Your speeches will live here. Add one to start rehearsing.</p>
        </div>
      )}
      {speeches?.map((s) => (
        <a key={s.id} className="card card-link" href={`#/speech/${s.id}`}>
          <span className="card-title">{s.title}</span>
          <span className="meta">{[niceDate(s.date), `${s.minutes} min`, s.audience].filter(Boolean).join(' · ')}</span>
          {s.checkIn && <span className="pill pill-teal">Done · felt {s.checkIn.confidence}/5</span>}
        </a>
      ))}
    </main>
  )
}
