import { useEffect, useState } from 'react'
import { MicIcon, SoundButton, Spinner, TopBar } from '../components'
import MarkedScript, { ScriptKey } from '../MarkedScript'
import { parseScript, plainText } from '../lib/script'
import { getSpeech } from '../lib/db'
import { say, stopAll, toggle, usePlayer } from '../lib/player'
import type { Speech } from '../types'

// Rough speaking time at a calm stage pace (about 130 words a minute, plus marked pauses).
function estimate(script: string) {
  const words = script.replace(/[*↗↘]|\[\/?slow\]/g, '').split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length
  const pauses = (script.match(/\s\/\/(\s|$)/g) || []).length
  const secs = Math.round((words / 130) * 60 + pauses * 1.2)
  if (secs < 60) return `${secs} seconds`
  return `${Math.floor(secs / 60)} min ${String(secs % 60).padStart(2, '0')} s`
}

export default function ScriptView({ id }: { id: string }) {
  const [speech, setSpeech] = useState<Speech | null | undefined>(undefined)
  const player = usePlayer()

  useEffect(() => {
    getSpeech(id).then((s) => setSpeech(s ?? null))
    return () => stopAll()
  }, [id])

  if (speech === undefined) return <Spinner>Opening your script…</Spinner>
  if (!speech?.script)
    return (
      <main className="screen">
        <TopBar back={`#/speech/${id}`} label="Script" />
        <p className="lead">This speech doesn't have a performance script yet.</p>
        <a className="btn btn-primary" href={`#/prepare/${id}`}>
          Prepare it now
        </a>
      </main>
    )

  const paragraphs = parseScript(speech.script)

  return (
    <main className="screen stagger">
      <TopBar back={`#/speech/${speech.id}`} label={`Step 2 of 2 · ${speech.title}`} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1>Your performance script</h1>
        <span className="meta">About {estimate(speech.script)} at a calm pace</span>
      </div>
      <ScriptKey />
      <section className="card script-card">
        <MarkedScript script={speech.script} watchWords={speech.watchWords} />
      </section>
      <div className="actions">
        {paragraphs.map((p, i) => {
          const key = 'para' + i
          return (
            <SoundButton
              key={key}
              className="btn-pill btn-soft"
              label={paragraphs.length === 1 ? 'Hear it read' : `Hear part ${i + 1}`}
              active={player.id === key && player.status === 'playing'}
              loading={player.id === key && player.status === 'loading'}
              onClick={() => toggle(key, () => say(key, plainText(p)))}
            />
          )
        })}
      </div>
      <a className="btn btn-primary" href={`#/rehearse/${speech.id}`}>
        <MicIcon /> Start rehearsal
      </a>
      <a className="link-center" href={`#/prepare/${speech.id}`}>
        Change my choices
      </a>
    </main>
  )
}
