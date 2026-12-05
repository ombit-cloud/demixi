import { useState } from 'react'
import { TopBar } from '../components'
import { newId, saveSpeech } from '../lib/db'
import { haptic } from '../lib/haptics'

export default function NewSpeech() {
  const [title, setTitle] = useState('')
  const [audience, setAudience] = useState('')
  const [date, setDate] = useState('')
  const [minutes, setMinutes] = useState(5)
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const save = async () => {
    if (!title.trim()) {
      haptic.warn()
      return setError('Please give the speech a title.')
    }
    if (text.trim().split(/\s+/).length < 15) {
      haptic.warn()
      return setError('Please paste the full speech text.')
    }
    const id = newId()
    await saveSpeech({ id, title: title.trim(), audience: audience.trim(), date, minutes, text: text.trim(), createdAt: Date.now() })
    window.location.hash = `#/prepare/${id}`
  }

  return (
    <main className="screen">
      <TopBar back="#/" label="New speech" />
      <h1>What's the occasion?</h1>

      <div className="field">
        <label htmlFor="title">Speech title</label>
        <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Annual Day welcome address" />
      </div>

      <div className="field">
        <label htmlFor="aud">Who will be listening?</label>
        <input id="aud" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. Parents, students, chief guest" />
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div className="field" style={{ flex: '1 1 140px' }}>
          <label htmlFor="date">Date</label>
          <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <span className="field-label" id="len">
            Length
          </span>
          <div role="group" aria-labelledby="len" style={{ display: 'flex', gap: 6 }}>
            {[3, 5, 10].map((m) => (
              <button key={m} className={'seg' + (minutes === m ? ' on' : '')} aria-pressed={minutes === m} onClick={() => setMinutes(m)}>
                {m} min
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="field">
        <label htmlFor="speech">Paste your speech</label>
        <textarea id="speech" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the full text here." />
        <span className="hint">Drafted it with AI? Paste it exactly as it is.</span>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary" onClick={save}>
        Save and prepare
      </button>
    </main>
  )
}
