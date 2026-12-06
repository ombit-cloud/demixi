import { useEffect, useRef, useState } from 'react'
import { BookmarkIcon, DocIcon, HomeIcon } from './components'
import FeedbackView from './screens/FeedbackView'
import { haptic } from './lib/haptics'
import Home, { type ServerState } from './screens/Home'
import NewSpeech from './screens/NewSpeech'
import Prepare from './screens/Prepare'
import Rehearse from './screens/Rehearse'
import ScriptView from './screens/ScriptView'
import SpeechDetail from './screens/SpeechDetail'
import Speeches from './screens/Speeches'
import CheckIn from './screens/CheckIn'
import Daily from './screens/Daily'
import Settings from './screens/Settings'
import WordCard from './screens/WordCard'
import Words from './screens/Words'

const APP_VERSION = '1.0'

// Android Chrome fires this event when Demixi can be installed.
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

type Route =
  | { name: 'home' }
  | { name: 'speeches' }
  | { name: 'words' }
  | { name: 'new' }
  | { name: 'daily' }
  | { name: 'settings' }
  | { name: 'checkin'; id: string }
  | { name: 'word'; id: string }
  | { name: 'speech'; id: string }
  | { name: 'prepare'; id: string }
  | { name: 'script'; id: string }
  | { name: 'rehearse'; id: string }
  | { name: 'feedback'; id: string }

// How "deep" each screen is, so moving deeper slides in from the right and going back slides from the left.
const DEPTH: Record<Route['name'], number> = { home: 0, speeches: 0, words: 0, new: 1, speech: 1, daily: 1, word: 1, settings: 1, checkin: 2, prepare: 2, script: 2, rehearse: 3, feedback: 4 }
const routeKey = (r: Route) => r.name + ('id' in r ? '/' + r.id : '')

function parseRoute(): Route {
  const [name, id] = window.location.hash.replace(/^#\/?/, '').split('/')
  if (name === 'speeches' || name === 'words' || name === 'new' || name === 'daily' || name === 'settings') return { name }
  if (name === 'word' && id) return { name, id: decodeURIComponent(id) }
  if ((name === 'speech' || name === 'checkin' || name === 'prepare' || name === 'script' || name === 'rehearse' || name === 'feedback') && id) return { name, id }
  return { name: 'home' }
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseRoute())
  const [server, setServer] = useState<ServerState>('checking')
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null)
  const [dir, setDir] = useState<'fwd' | 'back' | 'same'>('same')
  const prev = useRef<Route>(route)

  // A barely-there vibration on every button press.
  useEffect(() => {
    const onTap = (e: Event) => {
      const t = e.target as HTMLElement | null
      if (t?.closest('button, a[href], [role="tab"]')) haptic.tap()
    }
    document.addEventListener('click', onTap, true)
    return () => document.removeEventListener('click', onTap, true)
  }, [])

  useEffect(() => {
    const onHash = () => {
      const next = parseRoute()
      const a = DEPTH[prev.current.name]
      const b = DEPTH[next.name]
      setDir(b > a ? 'fwd' : b < a ? 'back' : 'same')
      prev.current = next
      setRoute(next)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setServer(d?.ok ? (d.geminiReady ? 'ok' : 'no-key') : 'unreachable'))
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

  const showNav = route.name === 'home' || route.name === 'speeches' || route.name === 'words'

  return (
    <div className={'app' + (route.name === 'rehearse' ? ' app-dark' : '')}>
      <div key={routeKey(route)} className={'page ' + dir}>
      {route.name === 'home' && <Home server={server} canInstall={!!installEvent} onInstall={install} version={APP_VERSION} />}
      {route.name === 'speeches' && <Speeches />}
      {route.name === 'words' && <Words />}
      {route.name === 'word' && <WordCard key={route.id} word={route.id} />}
      {route.name === 'daily' && <Daily />}
      {route.name === 'settings' && <Settings server={server} version={APP_VERSION} />}
      {route.name === 'checkin' && <CheckIn key={route.id} id={route.id} />}
      {route.name === 'new' && <NewSpeech />}
      {route.name === 'speech' && <SpeechDetail key={route.id} id={route.id} />}
      {route.name === 'prepare' && <Prepare key={route.id} id={route.id} />}
      {route.name === 'script' && <ScriptView key={route.id} id={route.id} />}
      {route.name === 'rehearse' && <Rehearse key={route.id} id={route.id} />}
      {route.name === 'feedback' && <FeedbackView key={route.id} id={route.id} />}
      </div>
      {showNav && <Nav current={route.name} />}
    </div>
  )
}

function Nav({ current }: { current: string }) {
  const items = [
    { to: 'home', href: '#/', label: 'Home', icon: <HomeIcon /> },
    { to: 'speeches', href: '#/speeches', label: 'Speeches', icon: <DocIcon /> },
    { to: 'words', href: '#/words', label: 'My Words', icon: <BookmarkIcon /> },
  ]
  return (
    <nav className="nav" aria-label="Main">
      {items.map((i) => (
        <a key={i.to} href={i.href} aria-current={current === i.to ? 'page' : undefined}>
          {i.icon}
          {i.label}
        </a>
      ))}
    </nav>
  )
}
