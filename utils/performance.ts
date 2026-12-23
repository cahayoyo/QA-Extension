import { redactSecrets } from './bug-context.ts'
import { envLabel, envOf } from './env.ts'
import type { ConsoleEntry, Environment, NetworkEntry, PageInfo, StepEvent } from './types.ts'

export type PerfMetricStatus = 'good' | 'ni' | 'poor' | 'na'
export type PerfMetricKey = 'lcp' | 'cls' | 'inp' | 'fcp'
export type PerfMode = 'snapshot' | 'reload'

export type RawResourceEntry = {
  name: string
  initiatorType: string
  startTime: number
  duration: number
  responseEnd?: number
  transferSize: number
  encodedBodySize: number
  decodedBodySize: number
  responseStatus: number
  contentType?: string
  sizeKnown: boolean
  at?: number
}

export type RawShift = {
  startTime: number
  value: number
  hadRecentInput: boolean
  source?: string
}

export type RawLongTask = {
  startTime: number
  duration: number
}

export type RawEventSample = {
  interactionId: number
  duration: number
  startTime?: number
  target?: string
}

export type RawLcp = {
  value: number
  startTime: number
  url: string
  selector: string
  size: number
}

export type RawInp = {
  value: number
  interactionCount: number
  target?: string
}

export type RawNavigation = {
  ttfb: number | null
  responseEnd: number | null
  domContentLoaded: number | null
  load: number | null
}

export type RawPerfSnapshot = {
  url: string
  loadUrl?: string
  title?: string
  userAgent?: string
  browser?: string
  timeOrigin: number
  collectedAt: number
  visibilityState?: string
  viewport?: { width: number; height: number } | null
  navigation: RawNavigation | null
  fcp: number | null
  lcp: RawLcp | null
  lcpImageBytes?: number | null
  cls: number | null
  clsSource?: string | null
  shifts?: RawShift[]
  inp: RawInp | null
  events?: RawEventSample[]
  longTasks: RawLongTask[]
  resources: RawResourceEntry[]
  resourceSummary?: ResourceSummary
  resourceCount: number
  resourceBufferFull: boolean
  supportedEntryTypes: string[]
}

export type MetricEvaluation = {
  key: PerfMetricKey
  label: string
  status: PerfMetricStatus
  statusLabel: string
  shortStatusLabel: string
  value: number | null
  displayValue: string
  sublabel: string
}

export type ResourceCategory = 'js' | 'css' | 'image' | 'font' | 'api' | 'other'

export type ResourceItem = {
  url: string
  name: string
  bytes: number | null
  category: ResourceCategory
}

export type ResourceCategorySummary = {
  category: ResourceCategory
  label: string
  bytes: number
  count: number
  knownCount: number
  top: ResourceItem[]
}

export type ResourceSummary = {
  totalCount: number
  knownCount: number
  unknownSizeCount: number
  totalBytes: number
  categories: ResourceCategorySummary[]
  topFiles: ResourceItem[]
}

export type ApiTrigger = {
  label: string
  at: number
  kind: StepEvent['kind']
}

export type SlowApiItem = {
  url: string
  shortUrl: string
  method: string | null
  status: number
  statusText: string
  durationMs: number
  responseBytes: number | null
  startAt: number
  failed: boolean
  message: string
  consoleMessage: string
  trigger: ApiTrigger | null
  source: 'log+timing' | 'timing'
}

export type QuickWin = {
  id: string
  severity: 'high' | 'medium'
  severityLabel: 'HIGH' | 'MEDIUM'
  text: string
}

export type ApiViewFilter = {
  thresholdMs: number
  failedOnly: boolean
}

export type PerfReport = {
  pageUrl: string
  tabUrl: string
  loadUrl: string
  env: Environment
  envLabel: string
  device: 'Desktop' | 'Mobile'
  viewport: { width: number; height: number } | null
  browser: string
  userId: string | null
  mode: PerfMode
  collectedAt: number
  timeOrigin: number
  metrics: Record<PerfMetricKey, MetricEvaluation>
  navigation: RawNavigation
  longTasks: { count: number; totalDurationMs: number; blockingMs: number }
  apis: SlowApiItem[]
  apiSource: { loggingEnabled: boolean; matchedCount: number; label: string }
  resources: ResourceSummary
  lcpImageBytes: number | null
  quickWins: QuickWin[]
  spaWarning: string | null
  notes: string[]
  visibilityState: string
  resourceBufferFull: boolean
}

export type CorrelateOptions = {
  timeOrigin?: number
  thresholdMs?: number
  failedOnly?: boolean
  toleranceMs?: number
  /** Max age of a trigger step relative to request start (default MAX_TRIGGER_AGE_MS). */
  triggerWindowMs?: number
  consoleErrors?: ConsoleEntry[]
  redactor?: (value: string) => string
}

export type BuildPerfReportInput = {
  raw: RawPerfSnapshot
  tabUrl?: string
  page?: PageInfo | null
  steps?: StepEvent[]
  console?: ConsoleEntry[]
  networkLog?: NetworkEntry[]
  networkLogLoaded?: boolean
  mode?: PerfMode
}

export const PERF_THRESHOLDS: Record<PerfMetricKey, { good: number; poor: number }> = {
  lcp: { good: 2500, poor: 4000 },
  cls: { good: 0.1, poor: 0.25 },
  inp: { good: 200, poor: 500 },
  fcp: { good: 1800, poor: 3000 },
}

export const DEFAULT_API_THRESHOLD_MS = 1000
export const API_MATCH_TOLERANCE_MS = 3000
export const MAX_TRIGGER_AGE_MS = 60_000

const METRIC_NAMES: Record<PerfMetricKey, string> = {
  lcp: 'LCP',
  cls: 'CLS',
  inp: 'INP',
  fcp: 'FCP',
}

const STATUS_LABELS: Record<PerfMetricStatus, { label: string; short: string }> = {
  good: { label: 'Good', short: 'GOOD' },
  ni: { label: 'Needs Improvement', short: 'NEEDS IMP.' },
  poor: { label: 'Poor', short: 'POOR' },
  na: { label: 'No data', short: 'NO DATA' },
}

export function rateMetric(key: PerfMetricKey, value: number | null | undefined): MetricEvaluation {
  const base = { key, label: METRIC_NAMES[key] }
  if (value == null || !Number.isFinite(value) || value < 0) {
    const s = STATUS_LABELS.na
    return {
      ...base,
      status: 'na',
      statusLabel: s.label,
      shortStatusLabel: s.short,
      value: null,
      displayValue: '—',
      sublabel:
        key === 'inp'
          ? 'Click the page then Snapshot to measure INP'
          : `${METRIC_NAMES[key]} is not available in this browser/session`,
    }
  }
  const threshold = PERF_THRESHOLDS[key]
  const status: PerfMetricStatus =
    value <= threshold.good ? 'good' : value <= threshold.poor ? 'ni' : 'poor'
  const s = STATUS_LABELS[status]
  const displayValue =
    key === 'cls'
      ? formatDecimal(value, 2)
      : key === 'inp'
        ? `${Math.round(value)} ms`
        : formatMs(value)
  let sublabel = ''
  if (key === 'lcp') sublabel = 'Largest Contentful Paint'
  else if (key === 'cls') sublabel = 'Cumulative Layout Shift'
  else if (key === 'inp') sublabel = 'Interaction to Next Paint'
  else sublabel = 'First Contentful Paint'
  return {
    ...base,
    status,
    statusLabel: s.label,
    shortStatusLabel: s.short,
    value,
    displayValue,
    sublabel,
  }
}

export function formatDecimal(value: number, digits = 2): string {
  return value.toFixed(digits)
}

export function formatMs(ms: number | null | undefined, opts?: { digits?: number; trim?: boolean }): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—'
  if (ms < 1000) {
    const rounded = Math.round(ms)
    if (rounded < 1000) return `${rounded} ms`
    // Rounding rollover (e.g. 999.6 ms): fall through to seconds so we never print "1000 ms".
  }
  const digits = opts?.digits ?? 2
  let text = (ms / 1000).toFixed(digits)
  if (opts?.trim) text = text.replace(/\.?0+$/, '')
  return `${text} s`
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return 'n/a'
  const KB = 1024
  const MB = KB * 1024
  if (bytes < KB) {
    const b = Math.round(bytes)
    if (b < KB) return `${b} B`
    // 1023.5..1024 B rounds to 1024 B -> express as KB.
  }
  if (bytes < MB) {
    const kb = bytes / KB
    if (kb < 10) {
      if (Number(kb.toFixed(1)) >= 10) return `${Math.round(kb)} KB`
      return `${formatDecimal(kb, 1)} KB`
    }
    const kbRounded = Math.round(kb)
    if (kbRounded < 1024) return `${kbRounded} KB`
    // 1023.5..1024 KB rounds to 1024 KB -> fall through to MB so we never print "1024 KB".
  }
  return `${formatDecimal(bytes / MB, 2)} MB`
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function wibParts(at: number): Record<string, string> | null {
  if (!Number.isFinite(at)) return null
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(at))
    const out: Record<string, string> = {}
    for (const part of parts) out[part.type] = part.value
    return out
  } catch {
    return null
  }
}

export function formatTimeWib(at: number | null | undefined): string {
  if (at == null) return '—'
  const p = wibParts(at)
  if (!p) return '—'
  return `${p.hour}:${p.minute}:${p.second}`
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDateTimeWib(at: number | null | undefined): string {
  if (at == null) return '—'
  const p = wibParts(at)
  if (!p) return '—'
  const month = MONTHS_EN[Number(p.month) - 1] ?? p.month
  return `${Number(p.day)} ${month} ${p.year} ${p.hour}:${p.minute} WIB`
}

function cleanText(value: string, max: number, redactor: (s: string) => string = redactSecrets): string {
  const cleaned = redactor(value).replace(/\s+/g, ' ').trim()
  return cleaned.length > max ? `${cleaned.slice(0, max)}…` : cleaned
}

// URL helper that tolerates non-absolute strings; never throws.
function parseUrlSafe(raw: string, base?: string): URL | null {
  try {
    return new URL(raw, base || undefined)
  } catch {
    return null
  }
}

function shortUrlOf(redactedUrl: string, base?: string): string {
  const u = parseUrlSafe(redactedUrl, base)
  if (!u) return redactedUrl
  const query = u.search ? (u.search.length > 72 ? `${u.search.slice(0, 72)}…` : u.search) : ''
  return `${u.pathname || '/'}${query}`
}

function resourceFileName(redactedUrl: string): string {
  const u = parseUrlSafe(redactedUrl)
  if (!u) return redactedUrl
  const parts = u.pathname.split('/').filter(Boolean)
  return parts[parts.length - 1] || u.hostname
}

export function resourceSize(entry: RawResourceEntry): number | null {
  const known =
    entry.sizeKnown != null
      ? entry.sizeKnown
      : (entry.transferSize || 0) > 0 || (entry.encodedBodySize || 0) > 0
  if (!known) return null
  const size = (entry.transferSize || 0) > 0 ? entry.transferSize : entry.encodedBodySize || 0
  return size > 0 ? size : null
}

function isApiUrl(url: string, pageUrl?: string): boolean {
  const u = parseUrlSafe(url, pageUrl)
  if (!u) return /\/api\//i.test(url)
  const host = u.hostname.toLowerCase()
  const path = u.pathname.toLowerCase()
  if (host.startsWith('api-sebari.') || host.startsWith('api.')) return true
  if (path.startsWith('/api/') || path.includes('/api/')) return true
  return false
}

export function categorizeResource(entry: RawResourceEntry, pageUrl?: string): ResourceCategory {
  const initiator = (entry.initiatorType || '').toLowerCase()
  const type = (entry.contentType || '').toLowerCase()
  const u = parseUrlSafe(entry.name, pageUrl)
  const path = (u ? u.pathname : entry.name).toLowerCase()
  if (initiator === 'fetch' || initiator === 'xmlhttprequest') return 'api'
  if (initiator === 'script' || /\.m?js$/.test(path) || type.includes('javascript')) return 'js'
  if (path.endsWith('.css') || type.includes('text/css')) return 'css'
  if (
    initiator === 'img' ||
    initiator === 'image' ||
    /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp)$/.test(path) ||
    type.startsWith('image/')
  ) {
    return 'image'
  }
  if (initiator === 'font' || /\.(woff2?|ttf|otf|eot)$/.test(path) || type.includes('font')) return 'font'
  if (isApiUrl(entry.name, pageUrl)) return 'api'
  return 'other'
}

const CATEGORY_META: { category: ResourceCategory; label: string }[] = [
  { category: 'js', label: 'JS' },
  { category: 'image', label: 'Image' },
  { category: 'css', label: 'CSS' },
  { category: 'font', label: 'Font' },
  { category: 'api', label: 'API' },
  { category: 'other', label: 'Other' },
]

function toResourceItem(entry: RawResourceEntry, category: ResourceCategory, redactor: (s: string) => string): ResourceItem {
  const url = redactSecrets(redactor(entry.name))
  return {
    url,
    name: cleanText(resourceFileName(url), 60, redactor),
    bytes: resourceSize(entry),
    category,
  }
}

export function sanitizeResourceSummary(summary: ResourceSummary, redactor: (s: string) => string = redactSecrets): ResourceSummary {
  const cleanItem = (item: ResourceItem): ResourceItem => ({
    ...item,
    url: redactSecrets(redactor(item.url)),
    name: cleanText(resourceFileName(redactSecrets(redactor(item.url))) || item.name, 60, redactor),
  })
  return {
    ...summary,
    categories: summary.categories.map((c) => ({ ...c, top: c.top.map(cleanItem) })),
    topFiles: summary.topFiles.map(cleanItem),
  }
}

export function summarizeResources(
  entries: RawResourceEntry[],
  pageUrl?: string,
  redactor: (s: string) => string = redactSecrets,
): ResourceSummary {
  const buckets: Record<ResourceCategory, { bytes: number; count: number; knownCount: number; items: ResourceItem[] }> = {
    js: { bytes: 0, count: 0, knownCount: 0, items: [] },
    css: { bytes: 0, count: 0, knownCount: 0, items: [] },
    image: { bytes: 0, count: 0, knownCount: 0, items: [] },
    font: { bytes: 0, count: 0, knownCount: 0, items: [] },
    api: { bytes: 0, count: 0, knownCount: 0, items: [] },
    other: { bytes: 0, count: 0, knownCount: 0, items: [] },
  }
  let totalBytes = 0
  let knownCount = 0
  for (const entry of entries) {
    const category = categorizeResource(entry, pageUrl)
    const bucket = buckets[category]
    const size = resourceSize(entry)
    const item = toResourceItem(entry, category, redactor)
    bucket.count += 1
    if (size != null) {
      bucket.bytes += size
      bucket.knownCount += 1
      totalBytes += size
      knownCount += 1
      bucket.items.push(item)
    }
  }
  const sortDesc = (a: ResourceItem, b: ResourceItem) => (b.bytes ?? 0) - (a.bytes ?? 0)
  const categories: ResourceCategorySummary[] = CATEGORY_META.map(({ category, label }) => {
    const bucket = buckets[category]
    bucket.items.sort(sortDesc)
    return {
      category,
      label,
      bytes: bucket.bytes,
      count: bucket.count,
      knownCount: bucket.knownCount,
      top: bucket.items.slice(0, 3),
    }
  })
  const allKnown = entries
    .map((entry) => {
      const category = categorizeResource(entry, pageUrl)
      const size = resourceSize(entry)
      return size != null ? { item: toResourceItem(entry, category, redactor), size } : null
    })
    .filter((x): x is { item: ResourceItem; size: number } => x != null)
    .sort((a, b) => b.size - a.size)
  return {
    totalCount: entries.length,
    knownCount,
    unknownSizeCount: entries.length - knownCount,
    totalBytes,
    categories,
    topFiles: allKnown.slice(0, 8).map((x) => x.item),
  }
}

export function computeClsSessionWindow(shifts: RawShift[]): { value: number; source: string | null } {
  const valid = shifts
    .filter((s) => !s.hadRecentInput && Number.isFinite(s.value) && s.value > 0)
    .slice()
    .sort((a, b) => a.startTime - b.startTime)
  if (!valid.length) return { value: 0, source: null }

  let currentValue = 0
  let current: RawShift[] = []
  let bestValue = 0
  let bestSource: string | null = null
  let bestLargest = -1

  const closeWindow = () => {
    if (!current.length) return
    const largest = current.reduce((m, s) => (s.value > m ? s.value : m), 0)
    if (currentValue > bestValue + 1e-9 || (Math.abs(currentValue - bestValue) <= 1e-9 && largest > bestLargest)) {
      bestValue = currentValue
      bestLargest = largest
      const top = current.reduce((a, b) => (b.value > a.value ? b : a))
      bestSource = top.source || null
    }
  }

  for (const shift of valid) {
    const first = current[0]
    const prev = current[current.length - 1]
    if (
      first &&
      prev &&
      (shift.startTime - prev.startTime >= 1000 || shift.startTime - first.startTime > 5000)
    ) {
      closeWindow()
      current = []
      currentValue = 0
    }
    current.push(shift)
    currentValue += shift.value
  }
  closeWindow()
  return { value: bestValue, source: bestSource }
}

export function computeInp(events: RawEventSample[]): RawInp | null {
  const byId = new Map<number, RawEventSample>()
  for (const event of events) {
    if (!(event.interactionId > 0) || !Number.isFinite(event.duration)) continue
    const prev = byId.get(event.interactionId)
    if (!prev || event.duration > prev.duration) byId.set(event.interactionId, event)
  }
  if (!byId.size) return null
  let worst: RawEventSample | null = null
  for (const sample of byId.values()) {
    if (!worst || sample.duration > worst.duration) worst = sample
  }
  if (!worst) return null
  return {
    value: worst.duration,
    interactionCount: byId.size,
    ...(worst.target ? { target: worst.target } : {}),
  }
}

export function summarizeLongTasks(tasks: { duration: number }[]): {
  count: number
  totalDurationMs: number
  blockingMs: number
} {
  let count = 0
  let totalDurationMs = 0
  let blockingMs = 0
  for (const task of tasks) {
    if (!Number.isFinite(task.duration) || task.duration <= 50) continue
    count += 1
    totalDurationMs += task.duration
    blockingMs += task.duration - 50
  }
  return { count, totalDurationMs, blockingMs }
}

function urlsMatch(a: string, b: string): boolean {
  if (a === b) return true
  const ua = parseUrlSafe(a)
  const ub = parseUrlSafe(b)
  if (!ua || !ub) return false
  if (ua.origin === ub.origin && ua.pathname === ub.pathname) return true
  return false
}

function sameResourceUrl(a: string, b: string): boolean {
  if (a === b) return true
  const ua = parseUrlSafe(a)
  const ub = parseUrlSafe(b)
  return Boolean(ua && ub && ua.href.split('#')[0] === ub.href.split('#')[0])
}

function logDistance(log: NetworkEntry, startAt: number, durationMs: number): number {
  const endAt = startAt + Math.max(0, durationMs)
  if (log.at >= startAt && log.at <= endAt) return 0
  const candidates = [Math.abs(log.at - startAt), Math.abs(log.at - endAt)]
  if (Number.isFinite(log.durationMs) && log.durationMs > 0) {
    candidates.push(Math.abs(log.at - log.durationMs - startAt))
  }
  return Math.min(...candidates)
}

function extractApiMessage(entry: NetworkEntry, redactor: (s: string) => string): string {
  if (entry.error) return cleanText(entry.error, 160, redactor)
  const body = (entry.responseBody || '').trim()
  if (!body) return ''
  try {
    const parsed: unknown = JSON.parse(body)
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>
      for (const key of ['message', 'error', 'detail', 'title']) {
        const val = obj[key]
        if (typeof val === 'string' && val.trim()) return cleanText(val, 160, redactor)
        if (val && typeof val === 'object' && typeof (val as Record<string, unknown>).message === 'string') {
          return cleanText(String((val as Record<string, unknown>).message), 160, redactor)
        }
      }
    }
  } catch {
    // non-JSON error body: show clipped text
  }
  return cleanText(body, 160, redactor)
}

export function isApiResource(entry: RawResourceEntry, pageUrl?: string): boolean {
  return categorizeResource(entry, pageUrl) === 'api'
}

export function correlateApis(
  resources: RawResourceEntry[],
  networkLog: NetworkEntry[] = [],
  steps: StepEvent[] = [],
  opts: CorrelateOptions = {},
): SlowApiItem[] {
  const redactor = opts.redactor ?? redactSecrets
  const clean = (s: string, max: number) => cleanText(s, max, redactor)
  const tolerance = opts.toleranceMs ?? API_MATCH_TOLERANCE_MS
  const timeOrigin = opts.timeOrigin ?? 0
  const usedLogs = new Set<number>()
  const sortedSteps = [...steps].sort((a, b) => a.at - b.at)
  const logs = networkLog || []

  const candidates = (resources || []).filter((entry) => isApiResource(entry))
  const results: { item: SlowApiItem; rawAt: number }[] = []

  const ordered = [...candidates].sort((a, b) => a.startTime - b.startTime)
  for (const entry of ordered) {
    const durationMs = Math.max(0, Math.round(entry.duration || 0))
    const startAt = Math.round(entry.at ?? timeOrigin + (entry.startTime || 0))
    const endAt = startAt + durationMs

    let bestIdx = -1
    let bestScore = Infinity
    for (let i = 0; i < logs.length; i++) {
      if (usedLogs.has(i)) continue
      const log = logs[i]!
      if (!log || !log.url) continue
      const sameExact = log.url.split('#')[0] === entry.name.split('#')[0]
      if (!sameExact && !urlsMatch(log.url, entry.name)) continue
      const dist = logDistance(log, startAt, durationMs)
      if (dist > tolerance) continue
      // Prefer hook entries with body/detail when two logs are equally close.
      const score = dist - (log.responseBody || log.error ? 0.5 : 0)
      if (score < bestScore) {
        bestScore = score
        bestIdx = i
      }
    }

    let log: NetworkEntry | null = null
    if (bestIdx >= 0) {
      usedLogs.add(bestIdx)
      log = logs[bestIdx]!
    }

    const resourceStatus = Number(entry.responseStatus || 0)
    const status = resourceStatus > 0 ? resourceStatus : log ? Number(log.status || 0) : 0
    const errorText = log?.error ? clean(log.error, 160) : ''
    const failed = status === 0 || status >= 400 || Boolean(errorText)
    const method = log?.method ? log.method.toUpperCase() : null
    const responseBytes = resourceSize(entry)
    const statusText = status > 0 ? String(status) : 'ERR'
    const message = failed && log ? extractApiMessage(log, redactor) : errorText

    // Trigger must belong to the measured document (at >= timeOrigin) and be reasonably
    // recent: pre-reload clicks and stale actions from minutes ago are never attributed.
    const triggerWindowMs = opts.triggerWindowMs ?? MAX_TRIGGER_AGE_MS
    const minStepAt = Math.max(timeOrigin, startAt - triggerWindowMs)
    const maxStepAt = startAt + 150
    let triggerStep: StepEvent | null = null
    for (const step of sortedSteps) {
      if (step.at < minStepAt) continue
      if (step.at > maxStepAt) break
      triggerStep = step
    }

    let consoleMessage = ''
    if (failed && opts.consoleErrors?.length) {
      const match = opts.consoleErrors.find(
        (c) => c.level === 'error' && c.at >= startAt - 200 && c.at <= endAt + 1500,
      )
      if (match) consoleMessage = clean(match.message, 160)
    }

    const redactedUrl = clean(entry.name, 2000)
    results.push({
      item: {
        url: redactedUrl,
        shortUrl: shortUrlOf(redactedUrl),
        method,
        status,
        statusText,
        durationMs,
        responseBytes,
        startAt,
        failed,
        message,
        consoleMessage,
        trigger: triggerStep
          ? { label: clean(triggerStep.label, 120), at: triggerStep.at, kind: triggerStep.kind }
          : null,
        source: log ? 'log+timing' : 'timing',
      },
      rawAt: startAt,
    })
  }

  results.sort((a, b) => b.item.durationMs - a.item.durationMs || a.rawAt - b.rawAt)
  return filterApisByThreshold(
    results.map((r) => r.item),
    opts.thresholdMs ?? 0,
    opts.failedOnly ?? false,
  )
}

export function filterApisByThreshold(
  apis: SlowApiItem[],
  thresholdMs = DEFAULT_API_THRESHOLD_MS,
  failedOnly = false,
): SlowApiItem[] {
  // failedOnly ("Failed only") shows failures only; thresholdMs <= 0 ("All") shows everything.
  // Positive threshold views show slow APIs plus failed ones so a fast 500 never hides from default view.
  return apis.filter((api) =>
    failedOnly ? api.failed : thresholdMs > 0 ? api.durationMs > thresholdMs || api.failed : true,
  )
}

export type QuickWinInput = {
  metrics: Record<PerfMetricKey, MetricEvaluation>
  navigation: RawNavigation
  longTasks: { count: number; totalDurationMs: number; blockingMs: number }
  apis: SlowApiItem[]
  resources: ResourceSummary
  lcpUrl?: string
  lcpSelector?: string
  lcpBytes?: number | null
  apiThresholdMs?: number
}

export function buildQuickWins(input: QuickWinInput): QuickWin[] {
  const wins: QuickWin[] = []
  const push = (id: string, severity: 'high' | 'medium', text: string) => {
    wins.push({
      id,
      severity,
      severityLabel: severity === 'high' ? 'HIGH' : 'MEDIUM',
      text: redactSecrets(text),
    })
  }

  const lcp = input.metrics.lcp
  if (lcp.value != null && lcp.status !== 'good') {
    const isImage = Boolean(input.lcpUrl) || /^img\b/i.test(lcp.sublabel) || /^img\b/i.test(input.lcpSelector ?? '')
    if (isImage) {
      const size = input.lcpBytes != null ? ` (${formatBytes(input.lcpBytes)})` : ' (size n/a)'
      const urlPath = input.lcpUrl ? ` ${shortUrlOf(input.lcpUrl)}` : ''
      const extMatch = input.lcpUrl?.match(/\.(png|jpe?g)(?:$|\?)/i)
      const formatHint = extMatch ? `${extMatch[1]!.toUpperCase()} → WebP/AVIF` : 'to WebP/AVIF'
      push(
        'lcp-hero-image',
        'high',
        `Optimize LCP hero image ${lcp.displayValue}${size}${urlPath}: convert ${formatHint}, resize to display size, and set fetchpriority="high".`,
      )
    }
  }

  const threshold = input.apiThresholdMs ?? DEFAULT_API_THRESHOLD_MS
  const serverErrors = input.apis
    .filter((a) => a.status >= 500)
    .sort((a, b) => b.durationMs - a.durationMs)
  for (const api of serverErrors.slice(0, 3)) {
    const label = `${api.method ? api.method + ' ' : ''}${api.shortUrl}`
    const detail = api.message ? `: ${api.message}` : ''
    push(
      `api-5xx-${api.startAt}-${api.status}`,
      'high',
      `Fix ${label} ${api.status} (${formatMs(api.durationMs)})${detail} — check backend validation/logs and give fast feedback to the user.`,
    )
  }

  if (input.metrics.cls.value != null && input.metrics.cls.value > 0.1) {
    const source = lcpOrClsSource(input.metrics.cls)
    const sev = input.metrics.cls.value > 0.25 ? 'high' : 'medium'
    push(
      'cls-placeholder',
      sev,
      `Reserve placeholder space${source ? ` for ${source}` : ' for shifting elements'} to lower CLS ${formatDecimal(input.metrics.cls.value, 2)} to ≤0.10 (min-height / aspect-ratio / avoid inserting banners above content).`,
    )
  }

  const jsCat = input.resources.categories.find((c) => c.category === 'js')
  const JS_1MB = 1024 * 1024
  if (jsCat && jsCat.bytes > JS_1MB) {
    const topJs = jsCat.top
      .slice(0, 2)
      .map((f) => `${f.name} ${formatBytes(f.bytes)}`)
      .join(', ')
    const ltText =
      input.longTasks.count > 0
        ? ` & reduce ${input.longTasks.count} long tasks (~${formatMs(input.longTasks.blockingMs)} blocked)`
        : ''
    push(
      'js-bundle-large',
      'medium',
      `Code-split JS bundle ${formatBytes(jsCat.bytes)}${topJs ? ` (${topJs})` : ''}: lazy-load non-critical components${ltText}.`,
    )
  }

  if (input.navigation.ttfb != null && input.navigation.ttfb > 800) {
    push(
      'ttfb-slow',
      'medium',
      `TTFB ${formatMs(input.navigation.ttfb)} (>800 ms): check backend queries/SSR, cache pages/APIs at the CDN, and keep connections alive to origin.`,
    )
  }

  if (input.metrics.inp.value != null && input.metrics.inp.value > 200) {
    push(
      'inp-slow',
      'medium',
      `INP ${input.metrics.inp.displayValue} (>200 ms)${input.metrics.inp.value > 500 ? ' — clicks feel heavy' : ''}: break up long JS tasks, debounce click/input handlers, and defer non-essential work until after render.`,
    )
  }

  const clientErrors = input.apis.filter((a) => a.failed && a.status < 500)
  for (const api of clientErrors.slice(0, 2)) {
    const label = `${api.method ? api.method + ' ' : ''}${api.shortUrl}`
    const detail = api.message ? `: ${api.message}` : ''
    push(
      `api-fail-${api.startAt}-${api.status}`,
      'medium',
      `${label} ${api.statusText} (${formatMs(api.durationMs)})${detail} — check auth status/payload or network/CORS.`,
    )
  }

  const slowOk = input.apis
    .filter((a) => !a.failed && a.durationMs > threshold)
    .sort((a, b) => b.durationMs - a.durationMs)
  for (const api of slowOk.slice(0, 2)) {
    const label = `${api.method ? api.method + ' ' : ''}${api.shortUrl}`
    push(
      `api-slow-${api.startAt}`,
      'medium',
      `${label} is slow at ${formatMs(api.durationMs)} (status ${api.status}): add index/query optimization, cache responses, or parallelize independent requests.`,
    )
  }

  if (jsCat == null || jsCat.bytes <= JS_1MB) {
    if (input.longTasks.blockingMs > 500) {
      push(
        'main-thread-blocking',
        'medium',
        `Main thread blocked for ~${formatMs(input.longTasks.blockingMs)} across ${input.longTasks.count} long tasks: profile heavy JS functions and avoid layout thrashing & synchronous load work.`,
      )
    }
  }

  wins.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'high' ? -1 : 1))
  return wins.slice(0, 8)
}

function lcpOrClsSource(cls: MetricEvaluation): string {
  // sublabel is replaced with the dominant source selector by evaluateMetrics when available.
  if (cls.sublabel && cls.sublabel !== 'Cumulative Layout Shift') return cls.sublabel
  return ''
}

// Genuine measured zero comes from collector's raw.cls === 0 (layout-shift supported, no
// non-input shifts). An explicit null with no shifts is unmeasured, never a fabricated 0.
export function resolveClsValue(
  raw: Pick<RawPerfSnapshot, 'cls' | 'shifts' | 'supportedEntryTypes'>,
): number | null {
  if (typeof raw.cls === 'number' && Number.isFinite(raw.cls) && raw.cls >= 0) return raw.cls
  if (Array.isArray(raw.supportedEntryTypes) && !raw.supportedEntryTypes.includes('layout-shift')) {
    return null
  }
  if (Array.isArray(raw.shifts) && raw.shifts.length > 0) {
    return computeClsSessionWindow(raw.shifts).value
  }
  return null
}

export function summarizeMetricBadges(
  metrics: Record<PerfMetricKey, MetricEvaluation>,
): { text: string; tone: 'red' | 'amber' | 'green' | 'neutral' }[] {
  const keys: PerfMetricKey[] = ['lcp', 'cls', 'inp', 'fcp']
  const poorCount = keys.filter((k) => metrics[k].status === 'poor').length
  const niCount = keys.filter((k) => metrics[k].status === 'ni').length
  const goodCount = keys.filter((k) => metrics[k].status === 'good' && metrics[k].value != null).length
  const out: { text: string; tone: 'red' | 'amber' | 'green' | 'neutral' }[] = []
  if (poorCount) out.push({ text: `${poorCount} Poor metric${poorCount === 1 ? '' : 's'}`, tone: 'red' })
  if (niCount) out.push({ text: `${niCount} Needs Improvement`, tone: 'amber' })
  if (!poorCount && !niCount) {
    if (goodCount > 0) out.push({ text: 'Measured metrics Good', tone: 'green' })
    else out.push({ text: 'No measured metrics', tone: 'neutral' })
  }
  return out
}

export function evaluateMetrics(
  raw: RawPerfSnapshot,
  extras?: { lcpBytes?: number | null; lcpUrl?: string; clsSource?: string | null },
): Record<PerfMetricKey, MetricEvaluation> {
  const lcp = rateMetric('lcp', raw.lcp?.value ?? null)
  if (raw.lcp) {
    const parts: string[] = []
    if (raw.lcp.selector) parts.push(raw.lcp.selector)
    else if (raw.lcp.url) parts.push(shortUrlOf(raw.lcp.url))
    if (extras?.lcpBytes != null) parts.push(formatBytes(extras.lcpBytes))
    if (parts.length) lcp.sublabel = parts.join(' · ')
  }

  const cls = rateMetric('cls', resolveClsValue(raw))
  const clsSource = extras?.clsSource !== undefined ? extras.clsSource : raw.clsSource
  if (clsSource) cls.sublabel = clsSource

  const inpSource = raw.inp ?? (raw.events ? computeInp(raw.events) : null)
  const inp = rateMetric('inp', inpSource?.value ?? null)
  if (inpSource) {
    inp.sublabel = `${inpSource.interactionCount} measured interaction${inpSource.interactionCount === 1 ? '' : 's'}`
  }

  const fcp = rateMetric('fcp', raw.fcp ?? null)
  return { lcp, cls, inp, fcp }
}

function findLcpBytes(raw: RawPerfSnapshot): number | null {
  const url = raw.lcp?.url
  if (raw.lcpImageBytes !== undefined && raw.lcpImageBytes !== null) return raw.lcpImageBytes
  if (!url) return raw.lcpImageBytes ?? null
  const match = raw.resources.find((r) => r.name === url) || raw.resources.find((r) => sameResourceUrl(r.name, url))
  if (match) return resourceSize(match)
  const top = raw.resourceSummary?.topFiles.find(
    (f) => f.url === url || sameResourceUrl(f.url, url),
  )
  return top?.bytes ?? null
}

function shortBrowserLabel(raw: RawPerfSnapshot, page?: PageInfo | null): string {
  if (raw.browser) return raw.browser
  const ua = page?.browserVersion || raw.userAgent || page?.userAgent || ''
  const brands = ua.match(/(Edg|OPR|Chrome|Firefox)\/([\d.]+)/i)
  if (brands) return `${brands[1] === 'OPR' ? 'Opera' : brands[1]} ${brands[2]}`
  return ua ? cleanText(ua, 80) : '—'
}

function stripHash(url: string): string {
  const idx = url.indexOf('#')
  return idx >= 0 ? url.slice(0, idx) : url
}

export function buildPerformanceReport(input: BuildPerfReportInput): PerfReport {
  const { raw } = input
  const mode = input.mode ?? 'snapshot'
  const page = input.page ?? null
  const steps = input.steps ?? []
  const networkLog = input.networkLog ?? []
  const tabUrlRaw = input.tabUrl || raw.url || ''
  const pageUrlRaw = raw.url || tabUrlRaw
  const loadUrlRaw = raw.loadUrl || raw.url || ''

  const lcpBytes = findLcpBytes(raw)
  const clsValue = resolveClsValue(raw)
  const clsComputed =
    clsValue != null && raw.shifts?.length ? computeClsSessionWindow(raw.shifts) : null
  const clsSource = raw.clsSource || clsComputed?.source || null
  const metrics = evaluateMetrics(raw, { lcpBytes, clsSource })
  if (clsValue != null && clsSource) metrics.cls.sublabel = clsSource

  const navigation: RawNavigation = raw.navigation ?? {
    ttfb: null,
    responseEnd: null,
    domContentLoaded: null,
    load: null,
  }
  const longTasks = summarizeLongTasks(raw.longTasks || [])

  const networkLogLoaded = input.networkLogLoaded ?? networkLog.length > 0
  const apis = correlateApis(raw.resources || [], networkLog, steps, {
    timeOrigin: raw.timeOrigin,
    consoleErrors: input.console || [],
  })
  const matchedCount = apis.filter((a) => a.source === 'log+timing').length
  const resources = raw.resourceSummary
    ? sanitizeResourceSummary(raw.resourceSummary)
    : summarizeResources(raw.resources || [], pageUrlRaw)

  const routeAfterLoad = steps.some((s) => s.kind === 'route' && s.at > raw.timeOrigin)
  const urlChanged = Boolean(tabUrlRaw && loadUrlRaw && stripHash(tabUrlRaw) !== stripHash(loadUrlRaw))
  const spaWarning =
    urlChanged || routeAfterLoad
      ? 'Web Vitals and Navigation Timing come from the initial document load, not the SPA route change (URL changed or route step recorded after load). Use Reload & Measure to measure the current page.'
      : null

  const notes: string[] = []
  notes.push('Measured in a real QA browser session without CPU/network throttling — not a Lighthouse lab score (0–100).')
  notes.push('INP is an approximation (worst duration per interactionId); main thread blocking is estimated from Long Task API Σ(duration−50 ms), not Lighthouse TBT.')
  if (mode === 'snapshot') {
    notes.push('Snapshot Now mode reads the buffer since initial document load; user scrolling/clicks can stop LCP candidates early.')
  } else {
    notes.push('Reload & Measure mode: tab was reloaded, waited for complete + ~3 s settle without user clicks before measuring.')
  }
  if (raw.visibilityState === 'hidden') {
    notes.push('Tab was hidden when measured — browser timers and rendering may be throttled.')
  }
  if (!metrics.inp || metrics.inp.value == null) {
    notes.push('No INP sample yet (no measured interactions). Click a button on the page, then press Snapshot Now — "—" does not mean 0 ms.')
  }
  if (metrics.cls.value == null) {
    notes.push('CLS unavailable: layout-shift observer is not supported or not measured in this session — shown as — (not 0.00).')
  }
  if (raw.resourceBufferFull || raw.resourceCount >= 250) {
    notes.push(`Resource timing buffer full (${raw.resourceCount} entries ≥250); some early resources may be missing. Buffer size increased to 2000 for subsequent measurements.`)
  }
  if (resources.unknownSizeCount > 0) {
    notes.push(`${resources.unknownSizeCount} resources do not expose byte sizes (cross-origin without CORS/Timing-Allow-Origin) — marked n/a and not counted as 0 KB in totals.`)
  }
  if (networkLogLoaded) {
    notes.push(`API correlation uses Resource Timing as browser timing reference plus IndexedDB network log (${matchedCount}/${apis.length} APIs matched within ±3 s tolerance).`)
  } else {
    notes.push('API source: Timing only (IndexedDB network log is off or not recorded). POST methods and backend error bodies are not visible without logs — turn on Start in Console and reproduce again.')
  }
  if (apis.some((a) => a.status === 0)) {
    notes.push('Status ERR (0) means network error / CORS blocked or HTTP status not exposed by the browser — check the error message when available.')
  }

  const env: Environment = page?.env ?? envOf(pageUrlRaw || tabUrlRaw)
  const hostName = parseUrlSafe(pageUrlRaw)?.hostname.toLowerCase() ?? ''
  const displayEnvLabel =
    env === 'unknown'
      ? hostName === 'localhost' || hostName === '127.0.0.1'
        ? 'Local'
        : hostName === 'jarvis.smarketing.id'
          ? 'Jarvis'
          : 'Web'
      : envLabel(env)
  const viewport = page?.viewport ?? raw.viewport ?? null
  const device: 'Desktop' | 'Mobile' = viewport && viewport.width > 0 && viewport.width <= 768 ? 'Mobile' : 'Desktop'

  const quickWins = buildQuickWins({
    metrics,
    navigation,
    longTasks,
    apis,
    resources,
    lcpUrl: raw.lcp?.url,
    lcpSelector: raw.lcp?.selector,
    lcpBytes,
    apiThresholdMs: DEFAULT_API_THRESHOLD_MS,
  })

  return {
    pageUrl: cleanText(redactSecrets(pageUrlRaw), 2000),
    tabUrl: cleanText(redactSecrets(tabUrlRaw), 2000),
    loadUrl: cleanText(redactSecrets(loadUrlRaw), 2000),
    env,
    envLabel: displayEnvLabel,
    device,
    viewport,
    browser: cleanText(shortBrowserLabel(raw, page), 120),
    userId: page?.user?.id ? cleanText(redactSecrets(page.user.id), 60) : null,
    mode,
    collectedAt: raw.collectedAt || Date.now(),
    timeOrigin: raw.timeOrigin,
    metrics,
    navigation,
    longTasks,
    apis: apis.map((a) => ({ ...a })),
    apiSource: {
      loggingEnabled: networkLogLoaded,
      matchedCount,
      label: networkLogLoaded ? 'Log + Timing' : 'Timing only',
    },
    resources,
    lcpImageBytes: lcpBytes,
    quickWins,
    spaWarning: spaWarning ? redactSecrets(spaWarning) : null,
    notes: notes.map((n) => redactSecrets(n)),
    visibilityState: raw.visibilityState || 'visible',
    resourceBufferFull: Boolean(raw.resourceBufferFull || raw.resourceCount >= 250),
  }
}

const STATUS_ICON: Record<PerfMetricStatus, string> = {
  good: '🟢',
  ni: '🟡',
  poor: '🔴',
  na: '⚪',
}

function metricLine(m: MetricEvaluation, extra = ''): string {
  const value = m.value == null ? '—' : m.displayValue
  const label =
    m.value == null
      ? m.key === 'inp'
        ? 'No data — no interactions measured yet, not 0 ms'
        : m.statusLabel
      : m.statusLabel
  return `- ${m.label}: ${STATUS_ICON[m.status]} ${value} (${label})${extra}`
}

export function buildPerformanceMarkdown(report: PerfReport, filter?: Partial<ApiViewFilter>): string {
  const thresholdMs = filter?.thresholdMs ?? DEFAULT_API_THRESHOLD_MS
  const failedOnly = filter?.failedOnly ?? false
  const shownApis = filterApisByThreshold(report.apis, thresholdMs, failedOnly)
  const lines: string[] = []

  const u = parseUrlSafe(report.pageUrl)
  const titleHost = u ? `${u.hostname}${u.pathname !== '/' ? u.pathname : ''}` : report.pageUrl || 'Page'
  lines.push(`**Performance Audit — ${cleanText(titleHost, 140)}**`)
  lines.push('')

  lines.push('**Page & Environment**')
  lines.push(`- URL: ${report.pageUrl || '-'}`)
  if (report.tabUrl && report.tabUrl !== report.pageUrl) lines.push(`- Current Tab URL: ${report.tabUrl}`)
  const vp = report.viewport ? `${report.viewport.width} × ${report.viewport.height}` : '-'
  lines.push(
    `- Environment: ${report.envLabel} · Device: ${report.device} · Viewport: ${vp} · Browser: ${report.browser || '-'}`,
  )
  if (report.userId) lines.push(`- User ID: ${report.userId}`)
  lines.push(
    `- Mode: ${report.mode === 'reload' ? 'Reload & Measure (fresh reload + 3 s settle)' : 'Snapshot Now (buffer since load)'} · ${formatDateTimeWib(report.collectedAt)} · no CPU/network throttling`,
  )
  lines.push('')

  lines.push('**Core Web Vitals & Timing (field, this session)**')
  const lcpExtra = report.metrics.lcp.sublabel && report.metrics.lcp.value != null
    ? ` — ${report.metrics.lcp.sublabel}${report.lcpImageBytes != null && !report.metrics.lcp.sublabel.includes(formatBytes(report.lcpImageBytes)) ? ` (${formatBytes(report.lcpImageBytes)})` : ''}`
    : ''
  lines.push(metricLine(report.metrics.lcp, lcpExtra))
  const clsExtra = report.metrics.cls.value != null && report.metrics.cls.sublabel !== 'Cumulative Layout Shift'
    ? ` — main source ${report.metrics.cls.sublabel}`
    : ''
  lines.push(metricLine(report.metrics.cls, clsExtra))
  const inpExtra =
    report.metrics.inp.value != null ? ` — worst of ${report.metrics.inp.sublabel} this session` : ''
  lines.push(metricLine(report.metrics.inp, inpExtra))
  lines.push(metricLine(report.metrics.fcp))
  lines.push(
    `- TTFB: ${formatMs(report.navigation.ttfb)} · DOMContentLoaded: ${formatMs(report.navigation.domContentLoaded)} · Load: ${formatMs(report.navigation.load)}`,
  )
  lines.push(
    `- Main thread blocking: ~${formatMs(report.longTasks.blockingMs)} across ${report.longTasks.count} long tasks >50 ms (Long Task API estimate, not Lighthouse TBT)`,
  )
  lines.push('')

  const apiTitle = failedOnly
    ? `Failed APIs & Trigger Steps (${shownApis.length})`
    : thresholdMs > 0
      ? `Slow (>${formatDecimal(thresholdMs / 1000, thresholdMs % 1000 === 0 ? 0 : 1)} s) & Failed APIs (${shownApis.length})`
      : `All Recorded APIs & Trigger Steps (${shownApis.length})`
  lines.push(`**${apiTitle}**`)
  if (!shownApis.length) {
    lines.push('- No APIs match this filter in Resource Timing.')
  } else {
    shownApis.forEach((api, index) => {
      const method = api.method ? `${api.method} ` : ''
      const statusText = api.status > 0 ? String(api.status) : 'network error (0)'
      const sizePart = api.responseBytes != null ? `, resp ${formatBytes(api.responseBytes)}` : ''
      lines.push(`${index + 1}. ${method}${api.url} -> ${statusText} (${formatMs(api.durationMs)}${sizePart})`)
      if (api.trigger) {
        lines.push(`   - Triggered after: ${api.trigger.label} (${formatTimeWib(api.trigger.at)})`)
      } else {
        lines.push('   - Triggered after: - (no valid step in this document before request)')
      }
      if (api.message) lines.push(`   - Message: ${api.message}`)
      if (api.consoleMessage) lines.push(`   - Console: ${api.consoleMessage}`)
      lines.push(`   - Source: ${api.source === 'log+timing' ? 'Log + Timing' : 'Timing only'}`)
    })
  }
  lines.push(
    `- Correlation source: ${report.apiSource.loggingEnabled ? `IndexedDB log active · ${report.apiSource.matchedCount} requests matched network log` : 'Timing only (network log is off or unavailable for this page)'}`,
  )
  lines.push('')

  const r = report.resources
  lines.push('**Resources**')
  lines.push(
    `- Total measured: ${r.knownCount ? formatBytes(r.totalBytes) : 'n/a'} from ${r.knownCount} measured resources (${r.totalCount} seen${r.unknownSizeCount ? `, ${r.unknownSizeCount} cross-origin resources have n/a size (not exposed by CORS/TAO)` : ''})`,
  )
  const nonEmptyCats = r.categories.filter((c) => c.count > 0)
  if (nonEmptyCats.length) {
    for (const cat of nonEmptyCats) {
      const top = cat.top.map((f) => `${f.name} ${formatBytes(f.bytes)}`).join(', ')
      const catSize = cat.knownCount > 0 ? formatBytes(cat.bytes) : 'n/a'
      lines.push(`- ${cat.label}: ${catSize} measured (${cat.knownCount}/${cat.count} ${cat.count === 1 ? 'file' : 'files'})${top ? ` — largest: ${top}` : ''}`)
    }
  } else {
    lines.push('- No resource timing recorded.')
  }
  lines.push('')

  lines.push(`**Quick Wins (${report.quickWins.length})**`)
  if (!report.quickWins.length) {
    lines.push('- No heuristic findings for this snapshot.')
  } else {
    report.quickWins.forEach((win, index) => {
      lines.push(`${index + 1}. [${win.severityLabel}] ${win.text}`)
    })
  }
  lines.push('')

  lines.push('**Notes & Limitations**')
  if (report.spaWarning) lines.push(`- ${report.spaWarning}`)
  for (const note of report.notes) lines.push(`- ${note}`)
  lines.push('- Sensitive values (query tokens, Bearer/Cookie, secrets in error messages) are redacted with redactSecrets; auth headers and raw request bodies are never included.')

  return redactSecrets(lines.join('\n'))
}
