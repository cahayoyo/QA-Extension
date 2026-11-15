import type { NetworkEntry, NetworkLogEntry } from './types'

// One log per tab, kept off storage.session: that area is capped at 10 MB and
// would start failing writes once a long QA session passes the cap.
const DB_NAME = 'qa-network'
const STORE = 'network'

// webRequest sees the call, the page hook sees its bodies; match the two so one
// API hit stays one entry. Same rule the old in-memory merge used.
const MERGE_WINDOW_MS = 3000

type StoredEntry = NetworkLogEntry & { tabId: number }

let opening: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
      store.createIndex('tab', 'tabId')
      store.createIndex('tabAt', ['tabId', 'at'])
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return opening
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export function mergeEntry<T extends NetworkEntry>(existing: T, incoming: NetworkEntry): T {
  return {
    ...existing,
    at: Math.min(existing.at, incoming.at),
    status: incoming.status || existing.status,
    durationMs: incoming.durationMs || existing.durationMs,
    type: incoming.type ?? existing.type,
    error: incoming.error ?? existing.error,
    requestBody: incoming.requestBody ?? existing.requestBody,
    responseBody: incoming.responseBody ?? existing.responseBody,
    requestHeaders: incoming.requestHeaders ?? existing.requestHeaders,
    responseHeaders: incoming.responseHeaders ?? existing.responseHeaders,
  }
}

export async function appendNetwork(tabId: number, entry: NetworkEntry): Promise<NetworkLogEntry> {
  const database = await db()
  const tx = database.transaction(STORE, 'readwrite')
  const store = tx.objectStore(STORE)
  const around = IDBKeyRange.bound(
    [tabId, entry.at - MERGE_WINDOW_MS],
    [tabId, entry.at + MERGE_WINDOW_MS],
  )
  const nearby = await result(store.index('tabAt').getAll(around) as IDBRequest<StoredEntry[]>)
  const existing = nearby
    .reverse()
    .find((item) => item.method === entry.method && item.url === entry.url)
  const merged = existing ? mergeEntry(existing, entry) : entry
  const rev = Date.now()
  const record: Omit<StoredEntry, 'id'> & { id?: number } = {
    ...merged,
    tabId,
    rev,
    ...(existing ? { id: existing.id } : {}),
  }
  const id = Number(await result(store.put(record)))
  await committed(tx)
  return { ...merged, id, rev }
}

export async function listNetwork(tabId: number): Promise<NetworkLogEntry[]> {
  const database = await db()
  const store = database.transaction(STORE, 'readonly').objectStore(STORE)
  const rows = await result(store.index('tab').getAll(tabId) as IDBRequest<StoredEntry[]>)
  return rows.sort((a, b) => a.at - b.at).map(({ tabId: _, ...entry }) => entry)
}

export async function clearNetwork(tabId: number): Promise<void> {
  const database = await db()
  const tx = database.transaction(STORE, 'readwrite')
  const store = tx.objectStore(STORE)
  const keys = await result(store.index('tab').getAllKeys(tabId))
  for (const key of keys) store.delete(key)
  await committed(tx)
}

export async function clearAllNetwork(): Promise<void> {
  const database = await db()
  const tx = database.transaction(STORE, 'readwrite')
  tx.objectStore(STORE).clear()
  await committed(tx)
}
