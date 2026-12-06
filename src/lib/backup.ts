// Back up and restore everything Demixi keeps on the phone: speeches, rehearsals, My Words.
// The backup is one file she can save to Google Drive, WhatsApp to herself, or keep in Downloads.
import type { Rehearsal, Speech, WordEntry } from '../types'
import { blobToBase64 } from './audio'
import { getSetting, getTrustedWords, listAllRehearsals, listSpeeches, listWords, saveRehearsal, saveSpeech, saveWord, setSetting } from './db'
import { today } from './dates'

type StoredRehearsal = Omit<Rehearsal, 'audio'> & { audio?: string; audioType?: string }

type BackupFile = {
  app: 'demixi'
  format: 1
  exportedAt: string
  speeches: Speech[]
  rehearsals: StoredRehearsal[]
  words: WordEntry[]
  trustedWords: string[]
  dailyDone?: string
}

export async function makeBackup(includeRecordings: boolean): Promise<File> {
  const rehearsals = await listAllRehearsals()
  const data: BackupFile = {
    app: 'demixi',
    format: 1,
    exportedAt: new Date().toISOString(),
    speeches: await listSpeeches(),
    rehearsals: await Promise.all(
      rehearsals.map(async ({ audio, ...r }) =>
        includeRecordings && audio ? { ...r, audio: await blobToBase64(audio), audioType: audio.type || 'audio/mpeg' } : r,
      ),
    ),
    words: await listWords(),
    trustedWords: await getTrustedWords(),
    dailyDone: await getSetting<string>('dailyDone'),
  }
  return new File([JSON.stringify(data)], `Demixi backup ${today()}.json`, { type: 'application/json' })
}

/** Share the file (Android share sheet) or, if sharing isn't available, download it. */
export async function shareOrDownload(file: File) {
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Demixi backup' })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return 'downloaded'
}

export async function readBackup(file: File): Promise<BackupFile> {
  let data: BackupFile
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error("This file isn't a Demixi backup.")
  }
  if (data?.app !== 'demixi' || !Array.isArray(data.speeches)) throw new Error("This file isn't a Demixi backup.")
  return data
}

/** Adds everything from the backup. Items with the same name are replaced; nothing else is deleted. */
export async function restoreBackup(data: BackupFile) {
  for (const s of data.speeches) await saveSpeech(s)
  for (const r of data.rehearsals ?? []) {
    const { audio, audioType, ...rest } = r
    const blob = audio ? await (await fetch(`data:${audioType || 'audio/mpeg'};base64,${audio}`)).blob() : new Blob([], { type: 'audio/mpeg' })
    await saveRehearsal({ ...rest, audio: blob })
  }
  for (const w of data.words ?? []) await saveWord(w)
  const trusted = new Set([...(await getTrustedWords()), ...(data.trustedWords ?? [])])
  await setSetting('trustedWords', [...trusted])
  return { speeches: data.speeches.length, rehearsals: data.rehearsals?.length ?? 0, words: data.words?.length ?? 0 }
}
