// Shows a performance script with its delivery marks:
//   /  short pause      //  pause and breathe      *word*  stress it
//   ↗  voice up          ↘  voice down              [slow]…[/slow]  slow down

import { parseScript } from './lib/script'

export default function MarkedScript({ script, watchWords = [] }: { script: string; watchWords?: string[] }) {
  const watch = new Set(watchWords.map((w) => w.toLowerCase()))
  const mark = (text: string, key: string) => {
    if (!watch.size) return text
    return text.split(/(\b[\w']+\b)/).map((w, i) =>
      watch.has(w.toLowerCase()) ? (
        <span key={key + i} className="mk-watch">
          {w}
        </span>
      ) : (
        w
      ),
    )
  }
  return (
    <div className="marked">
      {parseScript(script).map((para, pi) => (
        <p key={pi}>
          {para.map((t, ti) => {
            const k = `${pi}-${ti}`
            const cls = t.slow ? ' mk-slow' : ''
            if (t.kind === 'stress')
              return (
                <span key={k} className={'mk-stress' + cls}>
                  {mark(t.text, k)}
                </span>
              )
            if (t.kind === 'pause')
              return (
                <span key={k} className={'mk-pause' + cls} aria-label="short pause">
                  {' / '}
                </span>
              )
            if (t.kind === 'stop')
              return (
                <span key={k} className={'mk-stop' + cls} aria-label="pause and breathe">
                  {' // '}
                </span>
              )
            if (t.kind === 'up' || t.kind === 'down')
              return (
                <span key={k} className={'mk-arrow' + cls} aria-label={t.kind === 'up' ? 'voice up' : 'voice down'}>
                  {t.text}
                </span>
              )
            return (
              <span key={k} className={cls.trim() || undefined}>
                {mark(t.text, k)}
              </span>
            )
          })}
        </p>
      ))}
    </div>
  )
}

export function ScriptKey() {
  return (
    <div className="key" aria-label="Key to the marks">
      <span>
        <span className="mk-stress">Word</span> stress it
      </span>
      <span>
        <span className="mk-pause">/</span> short pause
      </span>
      <span>
        <span className="mk-stop">//</span> pause, breathe, look up
      </span>
      <span>
        <span className="mk-arrow">↗</span> voice up <span className="mk-arrow">↘</span> down
      </span>
      <span className="mk-slow-chip">slow down</span>
      <span>
        <span className="mk-watch">word</span> in My Words
      </span>
    </div>
  )
}
