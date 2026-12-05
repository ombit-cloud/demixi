// Reading a performance script's marks. See MarkedScript.tsx for how they look.

export type Token = { kind: 'text' | 'stress' | 'pause' | 'stop' | 'up' | 'down'; text: string; slow: boolean }

export function parseScript(script: string): Token[][] {
  let slow = false
  return script
    .split(/\n\s*\n/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => {
      const out: Token[] = []
      for (const piece of para.split(/(\[slow\]|\[\/slow\]|\s\/\/(?=\s|$)|\s\/(?=\s|$)|↗|↘|\*[^*\n]+\*)/)) {
        if (!piece) continue
        if (piece === '[slow]') slow = true
        else if (piece === '[/slow]') slow = false
        else if (piece.trim() === '//') out.push({ kind: 'stop', text: '//', slow })
        else if (piece.trim() === '/') out.push({ kind: 'pause', text: '/', slow })
        else if (piece === '↗') out.push({ kind: 'up', text: '↗', slow })
        else if (piece === '↘') out.push({ kind: 'down', text: '↘', slow })
        else if (piece.startsWith('*') && piece.endsWith('*') && piece.length > 2) out.push({ kind: 'stress', text: piece.slice(1, -1), slow })
        else out.push({ kind: 'text', text: piece, slow })
      }
      return out
    })
}

/** The words only, without marks (for reading aloud). */
export function plainText(paragraph: Token[]) {
  return paragraph
    .filter((t) => t.kind === 'text' || t.kind === 'stress')
    .map((t) => t.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}
