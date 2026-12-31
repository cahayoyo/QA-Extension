// Pure helpers for the Cache & Storage tool: sizing, safe value display, summaries, URL scope.

export type PageCacheEntry = {
  method: string
  url: string
  size: number
}

export type PageCacheInfo = {
  name: string
  count: number
  entries: PageCacheEntry[]
  truncated: boolean
}

export type PageCacheResult = {
  supported: boolean
  error: string
  caches: PageCacheInfo[]
}

export type PageStorageEntry = {
  key: string
  value: string
  truncated: boolean
}

export type PageStorageAreaResult = {
  supported: boolean
  error: string
  entries: PageStorageEntry[]
}

export type PageStorageScan = {
  url: string
  origin: string
  secure: boolean
  caches: PageCacheResult
  local: PageStorageAreaResult
  session: PageStorageAreaResult
}

export type StorageEntry = {
  key: string
  text: string
  size: number
}

export const DEFAULT_PREVIEW_CHARS = 160

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit++
  }
  if (unit > 0 && value >= 1023.5 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit++
  }
  let text: string
  if (unit === 0) {
    text = value.toFixed(0)
  } else {
    const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
    text = value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')
  }
  return `${text} ${BYTE_UNITS[unit]}`
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

// Storage values can hold BigInts, cycles or non-finite numbers; keep the preview readable.
export function serializeValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === undefined) return 'undefined'
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'symbol') return value.toString()
  if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`
  if (typeof value === 'number') return String(value)
  const seen = new WeakSet<object>()
  try {
    const json = JSON.stringify(value, (_key, item: unknown) => {
      if (typeof item === 'bigint') return `${item}n`
      if (typeof item === 'number' && !Number.isFinite(item)) return String(item)
      if (typeof item === 'object' && item !== null) {
        if (seen.has(item)) return '[Circular]'
        seen.add(item)
      }
      return item
    })
    return json ?? String(value)
  } catch {
    try {
      return String(value)
    } catch {
      return '[Unserializable]'
    }
  }
}

export function storageEntry(key: string, value: unknown): StorageEntry {
  const text = serializeValue(value)
  return { key, text, size: utf8ByteLength(text) }
}

export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function storageEntriesFromRecord(record: Record<string, unknown>): StorageEntry[] {
  return Object.keys(record)
    .sort(compareKeys)
    .map((key) => storageEntry(key, record[key]))
}

export function storageEntriesFromPage(entries: readonly PageStorageEntry[]): StorageEntry[] {
  return entries.map((entry) => ({
    key: entry.key,
    text: entry.value,
    size: utf8ByteLength(entry.value),
  }))
}

export function truncateText(text: string, maxChars: number): string {
  const limit = Number.isFinite(maxChars) ? Math.max(0, Math.floor(maxChars)) : 0
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}…`
}

export function previewValue(text: string, maxChars = DEFAULT_PREVIEW_CHARS): string {
  if (!text) return '(empty)'
  const flat = text.replace(/\s+/g, ' ').trim()
  if (!flat) return '(whitespace only)'
  return truncateText(flat, maxChars)
}

export function needsExpansion(text: string, maxChars = DEFAULT_PREVIEW_CHARS): boolean {
  if (!text) return false
  return previewValue(text, maxChars) !== text
}

export function summarizeEntries(entries: readonly { size: number }[]): { count: number; totalBytes: number } {
  let totalBytes = 0
  for (const entry of entries) {
    if (Number.isFinite(entry.size) && entry.size > 0) totalBytes += entry.size
  }
  return { count: entries.length, totalBytes }
}

export function summarizeCaches(caches: readonly PageCacheInfo[]): {
  cacheCount: number
  entryCount: number
  totalBytes: number
} {
  let entryCount = 0
  let totalBytes = 0
  for (const cache of caches) {
    entryCount += Number.isFinite(cache.count) ? cache.count : cache.entries.length
    for (const entry of cache.entries) {
      if (Number.isFinite(entry.size) && entry.size > 0) totalBytes += entry.size
    }
  }
  return { cacheCount: caches.length, entryCount, totalBytes }
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function originOfUrl(url: string | undefined | null): string {
  const raw = (url ?? '').trim()
  if (!raw) return ''
  try {
    const parsed = new URL(raw)
    if (parsed.origin && parsed.origin !== 'null') return parsed.origin
    return parsed.host ? `${parsed.protocol}//${parsed.host}` : parsed.protocol
  } catch {
    return ''
  }
}

const RESTRICTED_SCHEME_RE =
  /^(chrome|brave|edge|about|view-source|devtools|chrome-extension|moz-extension|opera|vivaldi|arc|data|blob|javascript|filesystem):/i
const RESTRICTED_WEB_RE = /^https?:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i

export function isRestrictedPageUrl(url: string | undefined | null): boolean {
  const raw = (url ?? '').trim()
  if (!raw) return true
  return RESTRICTED_SCHEME_RE.test(raw) || RESTRICTED_WEB_RE.test(raw)
}
