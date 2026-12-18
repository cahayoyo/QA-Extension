// Note images live in IndexedDB: storage.session is capped at 10 MB and
// storage.local is for the note metadata, not binary blobs.
const DB_NAME = 'qa-notes'
const DB_VERSION = 1
const STORE = 'images'
const NOTE_IMAGE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/

type NoteImageRecord = {
  id: string
  blob: Blob
  createdAt: number
}

let opening: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (opening) return opening
  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch (error) {
      reject(error)
      return
    }
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => {
      const database = request.result
      database.onversionchange = () => {
        database.close()
        if (opening === promise) opening = null
      }
      database.onclose = () => {
        if (opening === promise) opening = null
      }
      resolve(database)
    }
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open note image storage.'))
    request.onblocked = () => reject(new Error('Note image storage is blocked.'))
  })
  opening = promise
  promise.catch(() => {
    if (opening === promise) opening = null
  })
  return promise
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Note image storage request failed.'))
  })
}

function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Note image storage write failed.'))
    tx.onabort = () => reject(tx.error ?? new Error('Note image storage write aborted.'))
  })
}

export async function putNoteImage(blob: Blob, id?: string): Promise<string> {
  const key = id ?? `img-${crypto.randomUUID()}`
  if (!NOTE_IMAGE_ID_RE.test(key)) throw new Error('Invalid note image id.')
  const database = await openDb()
  const tx = database.transaction(STORE, 'readwrite')
  const record: NoteImageRecord = { id: key, blob, createdAt: Date.now() }
  tx.objectStore(STORE).put(record)
  await committed(tx)
  return key
}

export async function getNoteImage(id: string): Promise<Blob | null> {
  if (!NOTE_IMAGE_ID_RE.test(id)) return null
  const database = await openDb()
  const tx = database.transaction(STORE, 'readonly')
  const request = tx.objectStore(STORE).get(id) as IDBRequest<NoteImageRecord | undefined>
  const record = await result(request)
  return record && record.blob instanceof Blob ? record.blob : null
}

export async function deleteNoteImages(ids: string[]): Promise<void> {
  const keys = [...new Set(ids)].filter((id) => NOTE_IMAGE_ID_RE.test(id))
  if (keys.length === 0) return
  const database = await openDb()
  const tx = database.transaction(STORE, 'readwrite')
  const store = tx.objectStore(STORE)
  for (const key of keys) store.delete(key)
  await committed(tx)
}
