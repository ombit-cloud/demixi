// Demixi's voice: the phone's own text-to-speech, preferring an Indian English voice.

let chosen: SpeechSynthesisVoice | null = null

function pickVoice(): SpeechSynthesisVoice | null {
  if (chosen) return chosen
  const voices = window.speechSynthesis?.getVoices() ?? []
  const byLang = (l: string) => voices.filter((v) => v.lang.replace('_', '-').toLowerCase() === l)
  const pool = [...byLang('en-in'), ...byLang('en-gb'), ...voices.filter((v) => v.lang.toLowerCase().startsWith('en'))]
  // Prefer a natural-sounding female voice when the phone labels them.
  chosen = pool.find((v) => /female|neerja|heera|veena/i.test(v.name)) ?? pool[0] ?? null
  return chosen
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => {
    chosen = null
    pickVoice()
  }
}

export function speak(text: string, opts: { rate?: number; onEnd?: () => void } = {}) {
  const synth = window.speechSynthesis
  if (!synth) {
    opts.onEnd?.()
    return
  }
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  const v = pickVoice()
  if (v) {
    u.voice = v
    u.lang = v.lang
  } else {
    u.lang = 'en-IN'
  }
  u.rate = opts.rate ?? 0.95
  u.onend = () => opts.onEnd?.()
  u.onerror = () => opts.onEnd?.()
  synth.speak(u)
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel()
}
