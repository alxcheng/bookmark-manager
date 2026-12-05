import { createStore, del, get, keys, set } from 'idb-keyval'
import { useEffect, useState } from 'react'
import type { Nodes, Settings } from '../types'

const db = createStore('bookmarks-db', 'kv')

export async function loadState() {
  const [nodes, settings] = await Promise.all([get<Nodes>('nodes', db), get<Settings>('settings', db)])
  return { nodes, settings }
}

export const saveNodes = (nodes: Nodes) => set('nodes', nodes, db)
export const saveSettings = (settings: Settings) => set('settings', settings, db)

const pending = new Map<string, Promise<string | null>>()
const resolved = new Map<string, string>()

export async function putBlob(blob: Blob, id = 'blob:' + crypto.randomUUID()) {
  await set(id, blob, db)
  const url = URL.createObjectURL(blob)
  resolved.set(id, url)
  pending.set(id, Promise.resolve(url))
  return id
}

export const getBlob = (id: string) => get<Blob>(id, db)

export function blobUrl(id: string) {
  let p = pending.get(id)
  if (!p) {
    p = getBlob(id).then((b) => {
      if (!b) return null
      const url = URL.createObjectURL(b)
      resolved.set(id, url)
      return url
    })
    pending.set(id, p)
  }
  return p
}

export function useBlobUrl(id: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(() => (id ? resolved.get(id) ?? null : null))
  useEffect(() => {
    let live = true
    setUrl(id ? resolved.get(id) ?? null : null)
    if (id) blobUrl(id).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [id])
  return url
}

export async function pruneBlobs(keep: Set<string>) {
  for (const k of await keys(db)) {
    if (typeof k === 'string' && k.startsWith('blob:') && !keep.has(k)) await del(k, db)
  }
}
