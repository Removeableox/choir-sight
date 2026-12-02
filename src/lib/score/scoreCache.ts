import type { ScoreDocument } from './types'

const DB_NAME = 'choir-sight-score-v1'
const STORE = 'accepts'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no indexedDB'))
      return
    }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('idb open failed'))
  })
}

/** Load a previously accepted SATB parse for this exact image bytes. */
export async function loadAcceptedScore(digest: string): Promise<ScoreDocument | null> {
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(digest)
      req.onsuccess = () => {
        const val = req.result as ScoreDocument | undefined
        resolve(val ?? null)
      }
      req.onerror = () => reject(req.error ?? new Error('idb get failed'))
    })
  } catch {
    return null
  }
}

/** Persist an accepted parse so re-uploads of the same file stay octave-stable. */
export async function saveAcceptedScore(digest: string, score: ScoreDocument): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(structuredClone(score), digest)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('idb put failed'))
    })
  } catch {
    /* ignore — memory cache still helps within the session */
  }
}

export async function clearAcceptedScoreCache(): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('idb clear failed'))
    })
  } catch {
    /* ignore */
  }
}
