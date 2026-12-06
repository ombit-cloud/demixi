import { useEffect, useState } from 'react'
import { CheckIcon, DemixiMark, Spinner, TopBar } from '../components'
import { requestScript, requestSuggestions } from '../lib/api'
import { getSpeech, saveSpeech } from '../lib/db'
import { haptic } from '../lib/haptics'
import { addWord } from '../lib/words'
import type { Speech, Suggestion } from '../types'

// What she chose for each suggestion.
type Choice = 'use' | 'keep' | 'practise' | 'swap'

const TAG: Record<Suggestion['kind'], string> = { easier: 'EASIER TO SAY', breath: 'ONE BREATH', word: 'WORD TO WATCH' }

export default function Prepare({ id }: { id: string }) {
  const [speech, setSpeech] = useState<Speech | null>(null)
  const [items, setItems] = useState<Suggestion[] | null>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [busy, setBusy] = useState('Demixi is reading your speech aloud…')
  const [error, setError] = useState('')

  const load = async () => {
    setError('')
    setBusy('Demixi is reading your speech aloud…')
    const s = await getSpeech(id)
    if (!s) return setBusy('')
    setSpeech(s)
    try {
      setItems(await requestSuggestions(s))
    } catch (e) {
      haptic.warn()
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    }
    setBusy('')
  }
  useEffect(() => {
    let live = true
    getSpeech(id).then(async (s) => {
      if (!live) return
      if (!s) return setBusy('')
      setSpeech(s)
      try {
        const found = await requestSuggestions(s)
        if (live) setItems(found)
      } catch (e) {
        haptic.warn()
        if (live) setError(e instanceof Error ? e.message : 'Something went wrong.')
      }
      if (live) setBusy('')
    })
    return () => {
      live = false
    }
  }, [id])

  const build = async () => {
    if (!speech || !items) return
    setError('')
    setBusy('Demixi is marking up your performance script…')
    // Apply her choices to the speech she pasted.
    let text = speech.originalText ?? speech.text
    const watch = new Set(speech.watchWords ?? [])
    for (const s of items) {
      const c = choices[s.id]
      if ((c === 'use' && s.kind !== 'word') || (c === 'swap' && s.replacement)) text = text.replace(s.original, s.replacement)
      if (c === 'practise' && s.word) {
        watch.add(s.word)
        await addWord(s.word, { correct: s.pronounce, speechId: speech.id })
      }
    }
    try {
      const script = await requestScript(speech, text)
      const updated: Speech = { ...speech, originalText: speech.originalText ?? speech.text, text, script, watchWords: [...watch], prepared: 'done' }
      await saveSpeech(updated)
      haptic.ready()
      window.location.hash = `#/script/${speech.id}`
    } catch (e) {
      haptic.warn()
      setError(e instanceof Error ? e.message : 'Something went wrong.')
      setBusy('')
    }
  }

  const skip = async () => {
    if (speech) await saveSpeech({ ...speech, prepared: speech.prepared ?? 'skipped' })
    window.location.hash = `#/speech/${id}`
  }

  if (busy) return <Spinner>{busy}</Spinner>
  if (!speech)
    return (
      <main className="screen">
        <TopBar back="#/speeches" label="Speeches" />
        <p className="lead">This speech couldn't be found.</p>
      </main>
    )

  const set = (sid: string, c: Choice | undefined) => setChoices((prev) => ({ ...prev, [sid]: c as Choice }))

  return (
    <main className="screen stagger">
      <TopBar back={`#/speech/${speech.id}`} label={`Step 1 of 2 · ${speech.title}`} />
      <h1>Make it sound like you</h1>

      {error && (
        <section className="card">
          <p className="error" role="alert">
            {error}
          </p>
          <button className="btn btn-primary" onClick={items ? build : load}>
            Try again
          </button>
        </section>
      )}

      {items && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <DemixiMark size={28} />
          <p className="lead" style={{ fontSize: 15 }}>
            {items.length
              ? `I read your speech aloud. ${items.length === 1 ? 'This spot' : `These ${items.length} spots`} could trip you up on stage. You decide what stays.`
              : 'I read your speech aloud, and it already flows well. Nothing to change. Let’s mark it up for delivery.'}
          </p>
        </div>
      )}

      {items?.map((s) => {
        const c = choices[s.id]
        const isWord = s.kind === 'word'
        return (
          <section key={s.id} className="card">
            <span className="tag">{TAG[s.kind]}</span>
            {isWord ? (
              <>
                <p className="card-text body">
                  “{s.original}”{s.pronounce ? ' is said ' : ''}
                  {s.pronounce && <strong className="said-inline">{s.pronounce}</strong>}
                </p>
                {s.replacement && <p className="suggest">Simpler option: “{s.replacement}”</p>}
              </>
            ) : (
              <>
                <p className="original">“{s.original}”</p>
                <p className="suggest">“{s.replacement}”</p>
              </>
            )}
            <p className="small">{s.why}</p>
            {!c ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary btn-half" onClick={() => set(s.id, isWord ? 'practise' : 'use')}>
                  {isWord ? 'Practise it' : 'Use this'}
                </button>
                <button className="btn btn-outline btn-half" onClick={() => set(s.id, isWord ? (s.replacement ? 'swap' : 'keep') : 'keep')}>
                  {isWord ? (s.replacement ? 'Swap the word' : 'I know this one') : 'Keep mine'}
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span className="ok-text" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <CheckIcon />
                  {c === 'keep' && isWord ? 'Keeping it as it is' : { use: 'Using the new line', keep: 'Keeping your line', practise: 'Added to My Words', swap: 'Swapped the word' }[c]}
                </span>
                <button className="text-btn" onClick={() => set(s.id, undefined)}>
                  Change
                </button>
              </div>
            )}
          </section>
        )
      })}

      {items && (
        <>
          <button className="btn btn-primary" onClick={build}>
            Build my performance script
          </button>
          <button className="link-center" onClick={skip}>
            Skip for now
          </button>
        </>
      )}
    </main>
  )
}
