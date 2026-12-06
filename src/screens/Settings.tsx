import { useRef, useState } from 'react'
import { TopBar } from '../components'
import { makeBackup, readBackup, restoreBackup, shareOrDownload } from '../lib/backup'
import { haptic, hapticsOn, setHaptics } from '../lib/haptics'
import type { ServerState } from './Home'

export default function Settings({ server, version }: { server: ServerState; version: string }) {
  const [buzzOn, setBuzzOn] = useState(hapticsOn())
  const [withRecordings, setWithRecordings] = useState(true)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<Awaited<ReturnType<typeof readBackup>> | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const backup = async () => {
    setMessage('')
    setBusy('Preparing your backup…')
    try {
      const file = await makeBackup(withRecordings)
      const how = await shareOrDownload(file)
      const mb = (file.size / 1048576).toFixed(1)
      setMessage(
        how === 'cancelled'
          ? 'Backup cancelled.'
          : `Backup ready (${mb} MB). Keep it somewhere safe, such as Google Drive or a WhatsApp message to yourself.`,
      )
      if (how !== 'cancelled') haptic.ready()
    } catch {
      haptic.warn()
      setMessage("Sorry, the backup couldn't be made. Please try again.")
    }
    setBusy('')
  }

  const pick = async (file: File | undefined) => {
    if (!file) return
    setMessage('')
    try {
      setPending(await readBackup(file))
    } catch (e) {
      haptic.warn()
      setMessage(e instanceof Error ? e.message : "That file couldn't be read.")
    }
    if (fileInput.current) fileInput.current.value = ''
  }

  const restore = async () => {
    if (!pending) return
    setBusy('Restoring…')
    try {
      const n = await restoreBackup(pending)
      haptic.ready()
      setMessage(`Restored ${n.speeches} speeches, ${n.rehearsals} rehearsals and ${n.words} words.`)
    } catch {
      haptic.warn()
      setMessage("Sorry, the restore didn't finish. Your existing data is unchanged where it wasn't restored.")
    }
    setPending(null)
    setBusy('')
  }

  const serverText = { checking: 'Checking…', ok: 'Connected', 'no-key': 'Connected, but the Gemini key is missing', unreachable: 'Not reachable' }[server]

  return (
    <main className="screen stagger">
      <TopBar back="#/" label="Home" />
      <h1>Settings</h1>

      <section className="card">
        <div className="setting-row">
          <span>
            <span className="card-title">Vibration</span>
            <span className="small" style={{ display: 'block' }}>
              Gentle taps and pulses at key moments
            </span>
          </span>
          <button
            className={'switch' + (buzzOn ? ' on' : '')}
            role="switch"
            aria-checked={buzzOn}
            aria-label="Vibration"
            onClick={() => {
              setHaptics(!buzzOn)
              setBuzzOn(!buzzOn)
            }}
          >
            <span />
          </button>
        </div>
      </section>

      <section className="card">
        <span className="card-title">Back up your Demixi</span>
        <p className="small">
          Your speeches, rehearsals and words are kept only on this phone. A backup file keeps them safe if the phone is lost or reset.
        </p>
        <label className="check">
          <input type="checkbox" checked={withRecordings} onChange={(e) => setWithRecordings(e.target.checked)} />
          Include recordings (bigger file)
        </label>
        <button className="btn btn-primary" onClick={backup} disabled={!!busy}>
          {busy && !pending ? busy : 'Back up now'}
        </button>
      </section>

      <section className="card">
        <span className="card-title">Restore from a backup</span>
        <p className="small">Adds everything from a Demixi backup file to this phone. Nothing already here is deleted.</p>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => pick(e.target.files?.[0])} />
        {pending ? (
          <div className="card" role="alert" style={{ background: 'var(--marigold-soft)', border: 0 }}>
            <span className="card-title">
              Restore {pending.speeches.length} speeches and {pending.words?.length ?? 0} words?
            </span>
            <span className="small">From a backup made on {new Date(pending.exportedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={restore} disabled={!!busy}>
                {busy || 'Restore'}
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button className="btn btn-outline" onClick={() => fileInput.current?.click()}>
            Choose backup file
          </button>
        )}
      </section>

      {message && (
        <p className="note" role="status">
          {message}
        </p>
      )}

      <section className="card">
        <span className="card-title">About</span>
        <p className="small">
          Demixi {version} · Server: {serverText}
        </p>
        <p className="small">Made for one speaker, with care. Her accent is correct; Demixi only helps with clarity and confidence.</p>
      </section>
    </main>
  )
}
