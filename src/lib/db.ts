// Everything Demixi saves lives on the phone, in the browser's IndexedDB.
// Nothing is kept on a server.
import type { Rehearsal, Speech, WordEntry } from '../types'

const DB_NAME = 'demixi'
const DB_VERSION = 3

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('speeches')) db.createObjectStore('speeches', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('rehearsals')) {
        const store = db.createObjectStore('rehearsals', { keyPath: 'id' })
        store.createIndex('speechId', 'speechId')
      }
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings')
      if (!db.objectStoreNames.contains('voice')) db.createObjectStore('voice')
      if (!db.objectStoreNames.contains('words')) db.createObjectStore('words', { keyPath: 'word' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  // Ask the browser not to clear Demixi's data when the phone is low on space.
  navigator.storage?.persist?.().catch(() => {})
  return dbPromise
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = fn(tx.objectStore(store))
        req.onsuccess = () => resolve(req.result as T)
        req.onerror = () => reject(req.error)
      }),
  )
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export const saveSpeech = (s: Speech) => run<IDBValidKey>('speeches', 'readwrite', (st) => st.put(s))
export const getSpeech = (id: string) => run<Speech | undefined>('speeches', 'readonly', (st) => st.get(id))
export const deleteSpeech = async (id: string) => {
  const rs = await listRehearsals(id)
  await Promise.all(rs.map((r) => run('rehearsals', 'readwrite', (st) => st.delete(r.id))))
  await run('speeches', 'readwrite', (st) => st.delete(id))
}
export const listSpeeches = async () => {
  const all = await run<Speech[]>('speeches', 'readonly', (st) => st.getAll())
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export const saveRehearsal = (r: Rehearsal) => run<IDBValidKey>('rehearsals', 'readwrite', (st) => st.put(r))
export const getRehearsal = (id: string) => run<Rehearsal | undefined>('rehearsals', 'readonly', (st) => st.get(id))
export const listRehearsals = async (speechId: string) => {
  const all = await run<Rehearsal[]>('rehearsals', 'readonly', (st) => st.index('speechId').getAll(speechId))
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

// Words she has said she pronounces correctly ("I said it right"), so Demixi stops flagging them.
export const getTrustedWords = async () =>
  (await run<string[] | undefined>('settings', 'readonly', (st) => st.get('trustedWords'))) ?? []
export const addTrustedWord = async (word: string) => {
  const words = await getTrustedWords()
  const w = word.toLowerCase()
  if (!words.includes(w)) words.push(w)
  await run('settings', 'readwrite', (st) => st.put(words, 'trustedWords'))
}

// Demixi's voice clips, kept so the same sentence or word never needs fetching twice.
export const getVoiceClip = (key: string) => run<Blob | undefined>('voice', 'readonly', (st) => st.get(key))
export const saveVoiceClip = (key: string, clip: Blob) => run('voice', 'readwrite', (st) => st.put(clip, key))

// My Words
export const getWord = (word: string) => run<WordEntry | undefined>('words', 'readonly', (st) => st.get(word.toLowerCase()))
export const saveWord = (w: WordEntry) => run<IDBValidKey>('words', 'readwrite', (st) => st.put(w))
export const deleteWord = (word: string) => run('words', 'readwrite', (st) => st.delete(word.toLowerCase()))
export const listWords = () => run<WordEntry[]>('words', 'readonly', (st) => st.getAll())

// Small settings (e.g. the day the daily practice was last finished)
export const getSetting = <T,>(key: string) => run<T | undefined>('settings', 'readonly', (st) => st.get(key))
export const setSetting = (key: string, value: unknown) => run('settings', 'readwrite', (st) => st.put(value, key))

export const listAllRehearsals = () => run<Rehearsal[]>('rehearsals', 'readonly', (st) => st.getAll())
