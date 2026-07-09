/**
 * Queues failed audio uploads in IndexedDB and retries when online.
 */
import { openDB } from 'idb'
import { useEffect } from 'react'
import { api } from '../api/client'

const DB_NAME = 'sayso-offline'
const STORE = 'pending-uploads'

async function getDB() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
    },
  })
}

export async function queueOfflineUpload(jobId: string, blob: Blob, durationSeconds: number) {
  const db = await getDB()
  await db.add(STORE, {
    jobId,
    blobData: await blob.arrayBuffer(),
    mimeType: blob.type,
    durationSeconds,
    queuedAt: Date.now(),
  })
}

async function flushQueue() {
  const db = await getDB()
  const all = await db.getAll(STORE)
  for (const item of all) {
    try {
      const blob = new Blob([item.blobData], { type: item.mimeType })
      await api.uploadCapture(item.jobId, blob, item.durationSeconds)
      await db.delete(STORE, item.id)
    } catch {
      // Will retry on next online event
    }
  }
}

export function useOfflineSync() {
  useEffect(() => {
    const handler = () => flushQueue()
    window.addEventListener('online', handler)
    if (navigator.onLine) flushQueue()
    return () => window.removeEventListener('online', handler)
  }, [])
}
