import { useEffect, useState, type ReactNode } from 'react'

type Route = 'home' | 'speeches' | 'words'
type ServerState = 'checking' | 'ok' | 'unreachable'

// Android Chrome fires this event when Demixi can be installed.
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

const APP_VERSION = '0.1'

function routeFromHash(): Route {
  const h = window.location.hash.replace('#/', '')
  return h === 'speeches' || h === 'words' ? h : 'home'
}

export default function App() {
  const [route, setRoute] = useState<Route>(routeFromHash())
  const [server, setServer] = useState<ServerState>('checking')
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null)

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setServer(d && d.ok ? 'ok' : 'unreachable'))
      .catch(() => setServer('unreachable'))
  }, [])

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setInstallEvent(e as InstallPromptEvent)
    }
    const onInstalled = () => setInstallEvent(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = async () => {
    if (!installEvent) return
    await installEvent.prompt()
    await installEvent.userChoice
    setInstallEvent(null)
  }

  return (
    <div className="app">
      {route === 'home' && <Home server={server} canInstall={!!installEvent} onInstall={install} />}
      {route === 'speeches' && (
        <Empty title="Speeches">Your speeches will live here. Adding and rehearsing a speech arrives in the next update.</Empty>
      )}
      {route === 'words' && (
        <Empty title="My Words">As you rehearse, any word worth practising will collect here, with a tip and the correct pronunciation.</Empty>
      )}
      <Nav route={route} />
    </div>
  )
}

function Home({ server, canInstall, onInstall }: { server: ServerState; canInstall: boolean; onInstall: () => void }) {
  const statusText =
    server === 'checking' ? 'Checking server…' : server === 'ok' ? 'Server connected' : 'Server not reachable yet'
  return (
    <main className="screen">
      <div className="brand">
        <DemixiMark size={32} />
        Demixi
      </div>
      <h1>Hello. I'm Demixi.</h1>

      <section className="card card-indigo" aria-label="Message from Demixi">
        <p className="card-text">
          I'll help you prepare your speeches, rehearse them out loud, and find the words worth practising. I'm still
          being built. Rehearsing your first speech arrives in the next update.
        </p>
      </section>

      {canInstall && (
        <section className="card card-marigold">
          <span className="card-title">Put Demixi on your home screen</span>
          <p className="card-text">It opens like any other app, full screen, with its own icon.</p>
          <button className="btn btn-primary" onClick={onInstall}>
            Install Demixi
          </button>
        </section>
      )}

      <section className="card">
        <span className="label">NEXT ON STAGE</span>
        <span className="card-title">No speech yet</span>
        <button className="btn btn-primary" disabled>
          <MicIcon /> Add your first speech
        </button>
        <span className="soon">Coming in the next update</span>
      </section>

      <div className="grid-2">
        <section className="card card-marigold">
          <span className="card-title">Today's 5 minutes</span>
          <p className="card-text" style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
            Built from your own rehearsals.
          </p>
          <span className="soon">Coming soon</span>
        </section>
        <a className="card" href="#/words" style={{ color: 'inherit', textDecoration: 'none' }}>
          <span className="card-title">My Words</span>
          <p className="card-text" style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
            0 practising · 0 mastered
          </p>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--indigo)' }}>Open list</span>
        </a>
      </div>

      <p className="status" role="status">
        <span className={'dot ' + (server === 'ok' ? 'ok' : server === 'unreachable' ? 'bad' : '')} />
        Version {APP_VERSION} · {statusText}
      </p>
    </main>
  )
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="screen">
      <h1>{title}</h1>
      <div className="empty">
        <DemixiMark size={56} />
        <p>{children}</p>
      </div>
    </main>
  )
}

function Nav({ route }: { route: Route }) {
  const item = (to: Route, href: string, label: string, icon: ReactNode) => (
    <a href={href} aria-current={route === to ? 'page' : undefined}>
      {icon}
      {label}
    </a>
  )
  return (
    <nav className="nav" aria-label="Main">
      {item('home', '#/', 'Home', <HomeIcon />)}
      {item('speeches', '#/speeches', 'Speeches', <DocIcon />)}
      {item('words', '#/words', 'My Words', <BookmarkIcon />)}
    </nav>
  )
}

function DemixiMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#3D3A9E" />
      <rect x="9" y="12" width="3" height="8" rx="1.5" fill="#F2A93B" />
      <rect x="14.5" y="8" width="3" height="16" rx="1.5" fill="#FFFFFF" />
      <rect x="20" y="11" width="3" height="10" rx="1.5" fill="#F2A93B" />
    </svg>
  )
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function MicIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  )
}
function HomeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </svg>
  )
}
function DocIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </svg>
  )
}
function BookmarkIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  )
}
