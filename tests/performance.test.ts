import assert from 'node:assert/strict'
import {
  DEFAULT_API_THRESHOLD_MS,
  MAX_TRIGGER_AGE_MS,
  buildPerformanceMarkdown,
  buildPerformanceReport,
  buildQuickWins,
  categorizeResource,
  computeClsSessionWindow,
  computeInp,
  correlateApis,
  evaluateMetrics,
  filterApisByThreshold,
  formatBytes,
  formatDateTimeWib,
  formatDecimal,
  formatMs,
  formatTimeWib,
  rateMetric,
  resolveClsValue,
  summarizeLongTasks,
  summarizeMetricBadges,
  summarizeResources,
} from '../utils/performance.ts'
import type {
  MetricEvaluation,
  PerfMetricKey,
  RawPerfSnapshot,
  RawResourceEntry,
  RawShift,
  SlowApiItem,
} from '../utils/performance.ts'
import { collectPagePerf } from '../entrypoints/sidepanel/performance-collector.ts'
import type { ConsoleEntry, NetworkEntry, StepEvent } from '../utils/types.ts'

const T0 = Date.UTC(2026, 11, 23, 7, 2, 0)
function res(partial: Partial<RawResourceEntry> & { name: string }): RawResourceEntry {
  return {
    initiatorType: 'other',
    startTime: 100,
    duration: 200,
    transferSize: 0,
    encodedBodySize: 0,
    decodedBodySize: 0,
    responseStatus: 200,
    sizeKnown: false,
    ...partial,
  }
}

// Slice a markdown section between two bold headings so API-list assertions never match Quick Wins text.
function mdSection(md: string, startPrefix: string, endPrefix: string): string {
  const start = md.indexOf(startPrefix)
  assert.ok(start >= 0, `Section ${startPrefix} not found`)
  const end = md.indexOf(endPrefix, start + startPrefix.length)
  assert.ok(end > start, `End heading ${endPrefix} after ${startPrefix} not found`)
  return md.slice(start, end)
}

// ---------- Threshold boundaries (web.dev) + English labels ----------
assert.equal(rateMetric('lcp', 2500).status, 'good')
assert.equal(rateMetric('lcp', 2501).status, 'ni')
assert.equal(rateMetric('lcp', 4000).status, 'ni')
assert.equal(rateMetric('lcp', 4001).status, 'poor')
assert.equal(rateMetric('lcp', null).status, 'na')
assert.equal(rateMetric('lcp', null).displayValue, '—')
assert.equal(rateMetric('lcp', 2500).statusLabel, 'Good')
assert.equal(rateMetric('lcp', 2500).shortStatusLabel, 'GOOD')
assert.equal(rateMetric('lcp', 3000).statusLabel, 'Needs Improvement')
assert.equal(rateMetric('lcp', 3000).shortStatusLabel, 'NEEDS IMP.')
assert.equal(rateMetric('lcp', 5000).statusLabel, 'Poor')
assert.equal(rateMetric('lcp', null).statusLabel, 'No data')
assert.equal(rateMetric('lcp', null).shortStatusLabel, 'NO DATA')

assert.equal(rateMetric('cls', 0.1).status, 'good')
assert.equal(rateMetric('cls', 0.11).status, 'ni')
assert.equal(rateMetric('cls', 0.25).status, 'ni')
assert.equal(rateMetric('cls', 0.26).status, 'poor')
assert.equal(rateMetric('cls', 0).status, 'good')

assert.equal(rateMetric('inp', 200).status, 'good')
assert.equal(rateMetric('inp', 201).status, 'ni')
assert.equal(rateMetric('inp', 500).status, 'ni')
assert.equal(rateMetric('inp', 501).status, 'poor')
const inpNa = rateMetric('inp', null)
assert.equal(inpNa.status, 'na')
assert.notEqual(inpNa.statusLabel, 'Good')
assert.match(inpNa.sublabel, /Click the page/)

assert.equal(rateMetric('fcp', 1800).status, 'good')
assert.equal(rateMetric('fcp', 1801).status, 'ni')
assert.equal(rateMetric('fcp', 3000).status, 'ni')
assert.equal(rateMetric('fcp', 3001).status, 'poor')

// ---------- Formatting (English decimal point, ms/s, B/KB/MB) + rollover boundaries (Finding 6) ----------
assert.equal(formatMs(620), '620 ms')
assert.equal(formatMs(340), '340 ms')
assert.equal(formatMs(4800), '4.80 s')
assert.equal(formatMs(2410), '2.41 s')
assert.equal(formatMs(2900, { trim: true }), '2.9 s')
assert.equal(formatMs(null), '—')
assert.equal(formatDecimal(0.14, 2), '0.14')
assert.equal(formatMs(999.4), '999 ms')
assert.equal(formatMs(999.5), '1.00 s')
assert.equal(formatMs(999.6), '1.00 s')
assert.equal(formatMs(1000), '1.00 s')
assert.equal(formatMs(999.6, { trim: true }), '1 s')

assert.equal(formatBytes(1257600), '1.20 MB')
assert.equal(formatBytes(842 * 1024), '842 KB')
assert.equal(formatBytes(38800), '38 KB')
assert.equal(formatBytes(1126), '1.1 KB')
assert.equal(formatBytes(210 * 1024), '210 KB')
assert.equal(formatBytes(0), '0 B')
assert.equal(formatBytes(null), 'n/a')
assert.equal(formatBytes(9.96 * 1024), '10 KB')
assert.equal(formatBytes(10.4 * 1024), '10 KB')
assert.equal(formatBytes(1024 * 1024 - 1), '1.00 MB')
assert.equal(formatBytes(1023.6), '1.0 KB')
assert.equal(formatBytes(1023), '1023 B')
assert.equal(formatBytes(1024 * 1024), '1.00 MB')
// No decimal comma or md/dtk anywhere in formatted outputs
for (const v of [formatMs(4800), formatMs(999.6), formatBytes(1257600), formatBytes(1126)]) {
  assert.ok(!v.includes(',') && !/\b(dtk|md)\b/.test(v), `Non-English format: ${v}`)
}

// 2026-12-23 14:02:19 WIB (UTC+7) = 07:02:19 UTC
const wibSample = Date.UTC(2026, 11, 23, 7, 2, 19)
assert.equal(formatTimeWib(wibSample), '14:02:19')
assert.equal(formatDateTimeWib(Date.UTC(2026, 11, 23, 7, 3, 0)), '23 Dec 2026 14:03 WIB')
assert.equal(formatDateTimeWib(Date.UTC(2026, 11, 23, 7, 3, 0)).includes('Des'), false)

// ---------- CLS session-window algorithm ----------
const separateGap: RawShift[] = [
  { startTime: 0, value: 0.05, hadRecentInput: false },
  { startTime: 500, value: 0.04, hadRecentInput: false },
  { startTime: 1500, value: 0.12, hadRecentInput: false, source: 'div.promo' },
]
const sepResult = computeClsSessionWindow(separateGap)
assert.ok(Math.abs(sepResult.value - 0.12) < 1e-9)
assert.equal(sepResult.source, 'div.promo')

const sameGap: RawShift[] = [
  { startTime: 0, value: 0.05, hadRecentInput: false },
  { startTime: 999, value: 0.06, hadRecentInput: false, source: 'div.hero' },
  { startTime: 1990, value: 0.03, hadRecentInput: false },
]
assert.ok(Math.abs(computeClsSessionWindow(sameGap).value - 0.14) < 1e-9)
assert.equal(computeClsSessionWindow(sameGap).source, 'div.hero')

const spanChain = [0, 900, 1800, 2700, 3600, 4500].map((startTime) => ({
  startTime,
  value: 0.05,
  hadRecentInput: false,
}))
const spanExact = [...spanChain, { startTime: 5000, value: 0.05, hadRecentInput: false }, { startTime: 5900, value: 0.1, hadRecentInput: false }]
assert.ok(Math.abs(computeClsSessionWindow(spanExact).value - 0.35) < 1e-9)
const spanOver = [...spanChain, { startTime: 5001, value: 0.05, hadRecentInput: false }]
assert.ok(Math.abs(computeClsSessionWindow(spanOver).value - 0.3) < 1e-9)
const gapOnly = [
  { startTime: 0, value: 0.05, hadRecentInput: false },
  { startTime: 5000, value: 0.08, hadRecentInput: false },
]
assert.ok(Math.abs(computeClsSessionWindow(gapOnly).value - 0.08) < 1e-9)

const inputShifts: RawShift[] = [
  { startTime: 0, value: 0.05, hadRecentInput: false },
  { startTime: 300, value: 0.5, hadRecentInput: true },
  { startTime: 600, value: 0.06, hadRecentInput: false },
]
assert.ok(Math.abs(computeClsSessionWindow(inputShifts).value - 0.11) < 1e-9)
assert.equal(computeClsSessionWindow([]).value, 0)
assert.equal(computeClsSessionWindow([{ startTime: 1, value: 0.4, hadRecentInput: true }]).value, 0)

// ---------- INP worst per interactionId ----------
assert.deepEqual(
  computeInp([
    { interactionId: 1, duration: 80 },
    { interactionId: 1, duration: 120 },
    { interactionId: 2, duration: 340 },
    { interactionId: 2, duration: 310 },
    { interactionId: 0, duration: 900 },
    { interactionId: -1, duration: 800 },
  ]),
  { value: 340, interactionCount: 2 },
)
assert.equal(computeInp([{ interactionId: 0, duration: 500 }]), null)
assert.equal(computeInp([]), null)

// ---------- Long task blocking estimate ----------
const lt = summarizeLongTasks([180, 240, 310, 150, 190, 310].map((duration) => ({ duration })))
assert.equal(lt.count, 6)
assert.equal(lt.blockingMs, 1080)
assert.equal(lt.totalDurationMs, 1380)
assert.deepEqual(summarizeLongTasks([{ duration: 50 }, { duration: 51 }]), {
  count: 1,
  totalDurationMs: 51,
  blockingMs: 1,
})

// ---------- Resource summary: cross-origin 0 size -> n/a, not counted ----------
const resources: RawResourceEntry[] = [
  res({ name: 'https://staging.linkreator.id/assets/main-8f3c21.js', initiatorType: 'script', transferSize: 0, encodedBodySize: 842 * 1024, sizeKnown: true }),
  res({ name: 'https://staging.linkreator.id/assets/vendor.js', initiatorType: 'script', transferSize: 610 * 1024, encodedBodySize: 610 * 1024, sizeKnown: true }),
  res({ name: 'https://staging.linkreator.id/assets/hero-checkout.png?access_token=res-secret', initiatorType: 'img', transferSize: 1200 * 1024, encodedBodySize: 1200 * 1024, sizeKnown: true }),
  res({ name: 'https://staging.linkreator.id/assets/style.css', initiatorType: 'link', transferSize: 184 * 1024, sizeKnown: true }),
  res({ name: 'https://fonts.test/inter.woff2', initiatorType: 'font', transferSize: 210 * 1024, sizeKnown: true }),
  res({ name: 'https://api-sebari.staging.linkreator.id/v1/products?category=digital', initiatorType: 'fetch', encodedBodySize: 38 * 1024, sizeKnown: true }),
  res({ name: 'https://cdn.other.test/a.png', initiatorType: 'img', sizeKnown: false }),
  res({ name: 'https://cdn.other.test/b.woff2', initiatorType: 'font', sizeKnown: false }),
  res({ name: 'https://cdn.other.test/c.js', initiatorType: 'script', sizeKnown: false }),
  res({ name: 'https://staging.linkreator.id/icon.svg#hash', initiatorType: 'other', sizeKnown: true, transferSize: 100 }),
]
const summary = summarizeResources(resources, 'https://staging.linkreator.id/')
assert.equal(summary.totalCount, 10)
assert.equal(summary.knownCount, 7)
assert.equal(summary.unknownSizeCount, 3)
const expectedBytes = 842 * 1024 + 610 * 1024 + 1200 * 1024 + 184 * 1024 + 210 * 1024 + 38 * 1024 + 100
assert.equal(summary.totalBytes, expectedBytes)
const byCat = Object.fromEntries(summary.categories.map((c) => [c.category, c]))
assert.equal(byCat.js!.label, 'JS')
assert.equal(byCat.image!.label, 'Image')
assert.equal(byCat.other!.label, 'Other')
assert.equal(byCat.js!.knownCount, 2)
assert.equal(byCat.js!.count, 3)
assert.equal(byCat.image!.bytes, 1200 * 1024 + 100)
assert.equal(byCat.api!.bytes, 38 * 1024)
assert.equal(byCat.font!.count, 2)
assert.equal(byCat.font!.knownCount, 1)
assert.ok(!summary.topFiles.some((f) => f.url.includes('res-secret')))
assert.ok(summary.topFiles.some((f) => f.url.includes('[REDACTED]')))
assert.equal(summary.topFiles[0]!.name, 'hero-checkout.png')

assert.equal(categorizeResource(res({ name: 'https://x.test/api/cart', initiatorType: 'other' })), 'api')
assert.equal(categorizeResource(res({ name: 'https://api-sebari.staging.linkreator.id/v1/cart', initiatorType: 'other' })), 'api')
assert.equal(categorizeResource(res({ name: 'https://x.test/img.png', initiatorType: 'fetch' })), 'api')

// ---------- Correlate APIs: trigger step, log tolerance, redaction, filters ----------
const apiResources: RawResourceEntry[] = [
  res({
    name: 'https://api-sebari.staging.linkreator.id/v1/products?category=digital',
    initiatorType: 'fetch',
    startTime: 11000,
    duration: 2410,
    responseStatus: 200,
    encodedBodySize: 38 * 1024,
    sizeKnown: true,
    at: T0 + 11000,
  }),
  res({
    name: 'https://api-sebari.staging.linkreator.id/v1/cart',
    initiatorType: 'fetch',
    startTime: 19000,
    duration: 1820,
    responseStatus: 500,
    encodedBodySize: 1100,
    sizeKnown: true,
    at: T0 + 19000,
  }),
  res({
    name: 'https://api-sebari.staging.linkreator.id/v1/payment/channels?access_token=jwt-super-secret&ref=dashboard',
    initiatorType: 'fetch',
    startTime: 26000,
    duration: 1640,
    responseStatus: 200,
    encodedBodySize: 6500,
    sizeKnown: true,
    at: T0 + 26000,
  }),
  res({
    name: 'https://api-sebari.staging.linkreator.id/v1/exact-1000',
    initiatorType: 'xmlhttprequest',
    startTime: 30000,
    duration: 1000,
    responseStatus: 200,
    sizeKnown: false,
    at: T0 + 30000,
  }),
  res({
    name: 'https://api-sebari.staging.linkreator.id/v1/1001',
    initiatorType: 'fetch',
    startTime: 32000,
    duration: 1001,
    responseStatus: 200,
    sizeKnown: false,
    at: T0 + 32000,
  }),
  res({
    name: 'https://api-sebari.staging.linkreator.id/v1/no-cors-check',
    initiatorType: 'fetch',
    startTime: 50000,
    duration: 1200,
    responseStatus: 0,
    sizeKnown: false,
    at: T0 + 50000,
  }),
  res({
    name: 'https://api-sebari.staging.linkreator.id/v1/unmatched',
    initiatorType: 'fetch',
    startTime: 60000,
    duration: 1500,
    responseStatus: 200,
    sizeKnown: false,
    at: T0 + 60000,
  }),
  res({
    name: 'https://staging.linkreator.id/hero.png',
    initiatorType: 'img',
    startTime: 1000,
    duration: 5000,
    sizeKnown: true,
    transferSize: 99999,
    at: T0 + 1000,
  }),
]

const networkLog: NetworkEntry[] = [
  {
    at: T0 + 11000,
    method: 'GET',
    url: 'https://api-sebari.staging.linkreator.id/v1/products?category=digital',
    status: 201,
    durationMs: 2400,
    responseBody: '{"ok":true}',
  },
  {
    at: T0 + 20800,
    method: 'POST',
    url: 'https://api-sebari.staging.linkreator.id/v1/cart',
    status: 500,
    durationMs: 1800,
    responseBody: '{"message":"Cart item variant is no longer available","password":"body-pass-secret"}',
  },
  {
    at: T0 + 26000,
    method: 'GET',
    url: 'https://api-sebari.staging.linkreator.id/v1/payment/channels?access_token=other',
    status: 200,
    durationMs: 1600,
  },
  {
    at: T0 + 90000,
    method: 'GET',
    url: 'https://api-sebari.staging.linkreator.id/v1/unmatched',
    status: 503,
    durationMs: 100,
  },
]

const steps: StepEvent[] = [
  { at: T0 + 9000, kind: 'click', label: 'Click <button> "Produk Digital"' },
  { at: T0 + 17000, kind: 'click', label: 'Click <button> "Pesan Sekarang" /pay?access_token=step-secret' },
  { at: T0 + 22000, kind: 'click', label: 'Click "Lanjut ke Pembayaran"' },
]

const correlated = correlateApis(apiResources, networkLog, steps, { timeOrigin: T0 })
assert.equal(correlated.length, 7)
const byPath = (list: SlowApiItem[], pathPart: string): SlowApiItem => {
  const found = list.find((a) => a.url.includes(pathPart))
  assert.ok(found, `API ${pathPart} not found`)
  return found
}

const prod = byPath(correlated, '/v1/products')
assert.equal(prod.status, 200)
assert.equal(prod.method, 'GET')
assert.equal(prod.durationMs, 2410)
assert.equal(prod.responseBytes, 38 * 1024)
assert.equal(prod.source, 'log+timing')
assert.equal(prod.trigger?.label, 'Click <button> "Produk Digital"')
assert.equal(formatTimeWib(prod.trigger!.at), '14:02:09')

const cart = byPath(correlated, '/v1/cart')
assert.equal(cart.status, 500)
assert.equal(cart.method, 'POST')
assert.equal(cart.failed, true)
assert.equal(cart.message, 'Cart item variant is no longer available')
assert.ok(!JSON.stringify(cart).includes('body-pass-secret'))
assert.equal(cart.trigger?.label, 'Click <button> "Pesan Sekarang" /pay?access_token=[REDACTED]')

const channels = byPath(correlated, '/v1/payment/channels')
assert.ok(!channels.url.includes('jwt-super-secret'))
assert.ok(channels.url.includes('access_token=[REDACTED]'))
assert.ok(channels.url.includes('ref=dashboard'))
assert.ok(channels.shortUrl.includes('access_token=[REDACTED]'))
assert.equal(channels.trigger?.label, 'Click "Lanjut ke Pembayaran"')
assert.equal(formatTimeWib(channels.trigger!.at), '14:02:22')

const slowOnly = correlateApis(apiResources, networkLog, steps, { timeOrigin: T0, thresholdMs: 1000 })
assert.ok(slowOnly.some((a) => a.url.endsWith('/v1/1001')))
assert.ok(!slowOnly.some((a) => a.url.endsWith('/v1/exact-1000')))
const failedOnly = correlateApis(apiResources, networkLog, steps, { timeOrigin: T0, failedOnly: true })
assert.ok(failedOnly.length >= 2)
assert.ok(failedOnly.every((a) => a.failed))
assert.equal(filterApisByThreshold(correlated, 0, false).length, correlated.length)

const noLogApis = correlateApis(apiResources, [], steps, { timeOrigin: T0 })
const noLogChannels = noLogApis.find((a) => a.url.includes('/v1/payment/channels'))!
assert.equal(noLogChannels.method, null)
assert.equal(noLogChannels.source, 'timing')

const customRedacted = correlateApis(apiResources, [], steps, {
  timeOrigin: T0,
  redactor: (s) => s.replace(/digital/g, 'CUSTOM'),
})
assert.ok(customRedacted.some((a) => a.url.includes('CUSTOM')))

const consoleErr: ConsoleEntry[] = [
  { at: T0 + 19800, level: 'error', message: 'Failed to load resource: 500 Authorization: Bearer err-tok' },
]
const withConsole = correlateApis(apiResources, networkLog, steps, {
  timeOrigin: T0,
  consoleErrors: consoleErr,
})
const cartWithConsole = withConsole.find((a) => a.url.endsWith('/v1/cart'))!
assert.ok(cartWithConsole.consoleMessage.includes('Failed to load resource: 500'))
assert.ok(!cartWithConsole.consoleMessage.includes('err-tok'))

// ---------- Finding 1: stale / pre-timeOrigin trigger step never attached ----------
const bootResource = res({
  name: 'https://api-sebari.staging.linkreator.id/api/reload-boot?gen=2',
  initiatorType: 'fetch',
  startTime: 300,
  duration: 1300,
  responseStatus: 200,
  at: T0 + 300,
})
// Pre-reload click (before new document timeOrigin) must not be attached.
const preReloadStep: StepEvent = { at: T0 - 2000, kind: 'click', label: 'Click <button> "Aksi Lama"' }
assert.equal(correlateApis([bootResource], [], [preReloadStep], { timeOrigin: T0 })[0]!.trigger, null)
// Step 60s before load / request (tester unit repro) -> trigger null.
const step60sOld: StepEvent = { at: T0 - 60000, kind: 'click', label: 'Click <button> "Old click 60s before page load"' }
assert.equal(correlateApis([bootResource], [], [step60sOld], { timeOrigin: T0 })[0]!.trigger, null)
// Boundary: step exactly at timeOrigin is part of the new document -> attached.
const atOriginStep: StepEvent = { at: T0, kind: 'click', label: 'Click at timeOrigin' }
assert.equal(correlateApis([bootResource], [], [atOriginStep], { timeOrigin: T0 })[0]!.trigger?.label, 'Click at timeOrigin')
const beforeOriginStep: StepEvent = { at: T0 - 1, kind: 'click', label: 'Click 1ms before timeOrigin' }
assert.equal(correlateApis([bootResource], [], [beforeOriginStep], { timeOrigin: T0 })[0]!.trigger, null)
// Recency bound: step after timeOrigin but > MAX_TRIGGER_AGE_MS before a later request is stale.
const lateRequest = res({
  name: 'https://x.test/api/late',
  initiatorType: 'fetch',
  startTime: 120000,
  duration: 1200,
  at: T0 + 120000,
})
const tooOldStep: StepEvent = { at: T0 + 120000 - (MAX_TRIGGER_AGE_MS + 1), kind: 'click', label: 'Old in-document click' }
const freshEnoughStep: StepEvent = { at: T0 + 120000 - MAX_TRIGGER_AGE_MS, kind: 'click', label: 'Boundary recency click' }
assert.equal(correlateApis([lateRequest], [], [tooOldStep], { timeOrigin: T0 })[0]!.trigger, null)
assert.equal(correlateApis([lateRequest], [], [freshEnoughStep], { timeOrigin: T0 })[0]!.trigger?.label, 'Boundary recency click')
// Custom triggerWindowMs option works.
assert.equal(
  correlateApis([lateRequest], [], [freshEnoughStep], { timeOrigin: T0, triggerWindowMs: 1000 })[0]!.trigger,
  null,
)
// Steps after request start are never picked.
const afterStep: StepEvent = { at: T0 + 500, kind: 'click', label: 'After request' }
assert.equal(correlateApis([bootResource], [], [afterStep], { timeOrigin: T0 })[0]!.trigger, null)

// ---------- Finding 5: fast failed API (<1s 500) consistency across filters & quick wins ----------
const fast500Api: RawResourceEntry = res({
  name: 'https://api-sebari.staging.linkreator.id/v1/catalog',
  initiatorType: 'fetch',
  startTime: 1000,
  duration: 400,
  responseStatus: 500,
  sizeKnown: true,
  encodedBodySize: 300,
  at: T0 + 1000,
})
const fast200Api: RawResourceEntry = res({
  name: 'https://api-sebari.staging.linkreator.id/v1/fast-ok',
  initiatorType: 'fetch',
  startTime: 2000,
  duration: 120,
  responseStatus: 200,
  at: T0 + 2000,
})
const slow200Api: RawResourceEntry = res({
  name: 'https://api-sebari.staging.linkreator.id/v1/slow-ok',
  initiatorType: 'fetch',
  startTime: 3000,
  duration: 1800,
  responseStatus: 200,
  at: T0 + 3000,
})
const fast500Report = buildPerformanceReport({
  raw: baseRaw({ resources: [fast500Api, fast200Api, slow200Api], lcp: null, cls: 0.02, inp: null, fcp: 400 }),
  tabUrl: baseRaw().url,
  networkLogLoaded: false,
})
const defaultMd = buildPerformanceMarkdown(fast500Report)
const defaultApiSection = mdSection(defaultMd, '**Slow (', '**Resources**')
assert.ok(defaultApiSection.includes('**Slow (>1 s) & Failed APIs (2)**'), defaultApiSection)
assert.ok(defaultApiSection.includes('/v1/catalog')) // fast 500 surfaces in default view!
assert.ok(defaultApiSection.includes('/v1/slow-ok'))
assert.ok(!defaultApiSection.includes('/v1/fast-ok')) // fast 200 excluded by >1s
assert.ok(fast500Report.quickWins.some((w) => w.text.includes('/v1/catalog') && w.severity === 'high'))
// Every API referenced by API quick wins appears in the default API section (consistency).
assert.ok(fast500Report.quickWins.some((w) => w.id.startsWith('api-slow-') && w.text.includes('/v1/slow-ok')))
assert.ok(fast500Report.quickWins.some((w) => w.id.startsWith('api-5xx-') && w.text.includes('/v1/catalog')))
// Failed only -> ONLY failures (fast 500 included, slow 200 excluded).
const failedOnlySection = mdSection(
  buildPerformanceMarkdown(fast500Report, { failedOnly: true }),
  '**Failed APIs',
  '**Resources**',
)
assert.ok(failedOnlySection.includes('/v1/catalog'))
assert.ok(!failedOnlySection.includes('/v1/slow-ok'))
assert.ok(!failedOnlySection.includes('/v1/fast-ok'))
// All -> everything.
const allSection = mdSection(
  buildPerformanceMarkdown(fast500Report, { thresholdMs: 0 }),
  '**All Recorded APIs',
  '**Resources**',
)
assert.ok(allSection.includes('/v1/catalog') && allSection.includes('/v1/fast-ok') && allSection.includes('/v1/slow-ok'))
// >2 s -> excludes slow 1.8s 200, but still includes failed 500 (consistent with failed view inclusion).
const gt2Section = mdSection(
  buildPerformanceMarkdown(fast500Report, { thresholdMs: 2000 }),
  '**Slow (>2 s)',
  '**Resources**',
)
assert.ok(gt2Section.includes('/v1/catalog'))
assert.ok(!gt2Section.includes('/v1/slow-ok'))

// ---------- Finding 2: CLS unsupported/null vs genuine measured 0, and Finding 4 badges ----------
assert.equal(resolveClsValue({ cls: null, shifts: [], supportedEntryTypes: ['navigation', 'resource'] }), null)
assert.equal(resolveClsValue({ cls: null, shifts: [], supportedEntryTypes: ['layout-shift'] }), null)
assert.equal(resolveClsValue({ cls: 0, shifts: [], supportedEntryTypes: ['layout-shift'] }), 0)

const clsNaEval = evaluateMetrics(baseRaw({ cls: null, shifts: [], supportedEntryTypes: ['navigation', 'paint', 'event', 'longtask'] }))
assert.equal(clsNaEval.cls.status, 'na')
assert.equal(clsNaEval.cls.value, null)
assert.equal(clsNaEval.cls.displayValue, '—')
assert.equal(clsNaEval.cls.statusLabel, 'No data')

const directClsNa = evaluateMetrics(baseRaw({ cls: null, shifts: [] }))
assert.equal(directClsNa.cls.status, 'na')
assert.equal(directClsNa.cls.value, null)

const genuineZeroCls = evaluateMetrics(baseRaw({ cls: 0, shifts: [] }))
assert.equal(genuineZeroCls.cls.status, 'good')
assert.equal(genuineZeroCls.cls.value, 0)
assert.equal(genuineZeroCls.cls.displayValue, '0.00')

// Pure shifts-only fallback (non-empty shifts, cls null, supported) still computes session window.
const evCls = evaluateMetrics(
  baseRaw({ cls: null, shifts: inputShifts, supportedEntryTypes: ['layout-shift'] }),
)
assert.ok(evCls.cls.value != null && Math.abs(evCls.cls.value - 0.11) < 1e-9)
assert.equal(evCls.cls.status, 'ni')

const allNaReport = buildPerformanceReport({
  raw: baseRaw({
    cls: null,
    shifts: [],
    fcp: null,
    lcp: null,
    inp: null,
    navigation: { ttfb: null, responseEnd: null, domContentLoaded: null, load: null },
    resources: [],
    resourceCount: 0,
    supportedEntryTypes: ['navigation', 'resource'],
  }),
})
assert.ok(Object.values(allNaReport.metrics).every((m) => m.status === 'na'))
const allNaMd = buildPerformanceMarkdown(allNaReport)
assert.ok(allNaMd.includes('- CLS: ⚪ — (No data)'))
assert.ok(!allNaMd.includes('0.00 (Good)'))
assert.ok(allNaReport.notes.some((n) => n.includes('CLS unavailable')))
const allNaBadges = summarizeMetricBadges(allNaReport.metrics)
assert.deepEqual(allNaBadges, [{ text: 'No measured metrics', tone: 'neutral' }])

// summarizeMetricBadges pure rules
const mkMetric = (status: MetricEvaluation['status'], value: number | null = 1): MetricEvaluation => ({
  key: 'lcp', label: 'LCP', status, statusLabel: status, shortStatusLabel: status,
  value: status === 'na' ? null : value, displayValue: 'x', sublabel: '',
})
const metricsWith = (lcp: MetricEvaluation, cls: MetricEvaluation, inp: MetricEvaluation, fcp: MetricEvaluation): Record<PerfMetricKey, MetricEvaluation> => ({ lcp, cls, inp, fcp })
assert.deepEqual(
  summarizeMetricBadges(metricsWith(mkMetric('good'), mkMetric('good'), mkMetric('good'), mkMetric('na'))),
  [{ text: 'Measured metrics Good', tone: 'green' }],
)
assert.deepEqual(
  summarizeMetricBadges(metricsWith(mkMetric('poor'), mkMetric('ni'), mkMetric('good'), mkMetric('good'))),
  [{ text: '1 Poor metric', tone: 'red' }, { text: '1 Needs Improvement', tone: 'amber' }],
)
assert.deepEqual(
  summarizeMetricBadges(metricsWith(mkMetric('na'), mkMetric('na'), mkMetric('na'), mkMetric('na'))).map((b) => b.tone),
  ['neutral'],
)

// ---------- Finding 3: unknown-size-only category -> n/a (never 0 B) ----------
const unknownOnlySummary = summarizeResources([
  res({ name: 'https://cdn.other.test/inter.woff2', initiatorType: 'font', sizeKnown: false }),
])
const unknownOnlyReport = buildPerformanceReport({
  raw: baseRaw({ resources: [], resourceSummary: unknownOnlySummary, resourceCount: 1, cls: 0.02 }),
})
const unknownOnlyMd = buildPerformanceMarkdown(unknownOnlyReport)
const fontLine = unknownOnlyMd.split('\n').find((l) => l.startsWith('- Font:')) || ''
assert.equal(fontLine, '- Font: n/a measured (0/1 file)')
assert.ok(!fontLine.includes('0 B'))
assert.ok(unknownOnlyMd.includes('- Total measured: n/a from 0 measured resources (1 seen'))
// Mixed known + unknown within a category still shows measured bytes and known/total count.
const mixedFontReport = buildPerformanceReport({
  raw: baseRaw({
    resources: [],
    resourceSummary: summarizeResources([
      res({ name: 'https://x.test/a.woff2', initiatorType: 'font', transferSize: 210 * 1024, sizeKnown: true }),
      res({ name: 'https://cdn.other.test/b.woff2', initiatorType: 'font', sizeKnown: false }),
    ]),
  }),
})
assert.ok(buildPerformanceMarkdown(mixedFontReport).includes('- Font: 210 KB measured (1/2 files)'))

// ---------- Finding 6 (LCP bytes): bounded payload LCP lookup + pure fallbacks ----------
const boundedLcpRaw = baseRaw({
  lcp: { value: 4800, startTime: 4800, url: 'https://staging.linkreator.id/assets/small-lcp.png', selector: 'img.small-lcp', size: 50000 },
  lcpImageBytes: 51200,
  resources: Array.from({ length: 20 }, (_, i) =>
    res({ name: `https://staging.linkreator.id/assets/huge-${i}.js`, initiatorType: 'script', transferSize: 400 * 1024, sizeKnown: true }),
  ),
})
assert.equal(buildPerformanceReport({ raw: boundedLcpRaw }).lcpImageBytes, 51200)
assert.ok(buildPerformanceReport({ raw: boundedLcpRaw }).metrics.lcp.sublabel.includes('50 KB'))
// Without explicit lcpImageBytes, falls back to resourceSummary.topFiles URL match.
const topFallbackRaw = { ...boundedLcpRaw }
delete topFallbackRaw.lcpImageBytes
topFallbackRaw.resourceSummary = {
  ...summarizeResources([]),
  topFiles: [{ url: 'https://staging.linkreator.id/assets/small-lcp.png', name: 'small-lcp.png', bytes: 51200, category: 'image' }],
}
assert.equal(buildPerformanceReport({ raw: topFallbackRaw }).lcpImageBytes, 51200)
// And LCP resource present in raw.resources still resolves.
assert.equal(buildPerformanceReport({ raw: baseRaw() }).lcpImageBytes, 1257600)

// ---------- Full report + Markdown + leak tests + honesty notes (English) ----------
function baseRaw(overrides: Partial<RawPerfSnapshot> = {}): RawPerfSnapshot {
  return {
    url: 'https://staging.linkreator.id/checkout/lnk-produk-ai?access_token=page-secret&ref=dashboard',
    loadUrl: 'https://staging.linkreator.id/checkout/lnk-produk-ai?access_token=page-secret&ref=dashboard',
    timeOrigin: T0,
    collectedAt: Date.UTC(2026, 11, 23, 7, 3, 0),
    visibilityState: 'visible',
    navigation: { ttfb: 620, responseEnd: 900, domContentLoaded: 2900, load: 6400 },
    fcp: 2100,
    lcp: {
      value: 4800,
      startTime: 4800,
      url: 'https://staging.linkreator.id/assets/hero-checkout.png',
      selector: 'img.hero-banner',
      size: 200000,
    },
    cls: 0.14,
    clsSource: 'div.promo-banner',
    inp: { value: 340, interactionCount: 3 },
    longTasks: [180, 240, 310, 150, 190, 310].map((duration, i) => ({ startTime: i * 600, duration })),
    resources: [
      res({
        name: 'https://staging.linkreator.id/assets/hero-checkout.png',
        initiatorType: 'img',
        transferSize: 1257600,
        encodedBodySize: 1257600,
        sizeKnown: true,
        at: T0 + 500,
      }),
      res({
        name: 'https://cdn.other.test/cross-origin-promo.png',
        initiatorType: 'img',
        transferSize: 0,
        encodedBodySize: 0,
        sizeKnown: false,
        at: T0 + 700,
      }),
      ...apiResources,
    ],
    resourceCount: 64,
    resourceBufferFull: false,
    supportedEntryTypes: ['paint', 'largest-contentful-paint', 'layout-shift', 'event', 'longtask'],
    ...overrides,
  }
}

const rawFull = baseRaw()
const fullReport = buildPerformanceReport({
  raw: rawFull,
  tabUrl: rawFull.url,
  steps,
  networkLog,
  networkLogLoaded: true,
  mode: 'snapshot',
})
assert.equal(fullReport.metrics.lcp.status, 'poor')
assert.equal(fullReport.metrics.lcp.displayValue, '4.80 s')
assert.equal(fullReport.lcpImageBytes, 1257600)
assert.ok(fullReport.metrics.lcp.sublabel.includes('1.20 MB'))
assert.equal(fullReport.metrics.cls.status, 'ni')
assert.equal(fullReport.metrics.inp.status, 'ni')
assert.equal(fullReport.metrics.fcp.status, 'ni')
assert.equal(fullReport.longTasks.blockingMs, 1080)
assert.equal(fullReport.apiSource.label, 'Log + Timing')
assert.equal(fullReport.spaWarning, null)
assert.ok(fullReport.quickWins.some((w) => w.id === 'lcp-hero-image' && w.severity === 'high' && w.severityLabel === 'HIGH'))
assert.ok(fullReport.quickWins.some((w) => w.id.startsWith('api-5xx-') && w.severityLabel === 'HIGH'))
assert.ok(fullReport.quickWins.some((w) => w.id === 'cls-placeholder' && w.severityLabel === 'MEDIUM'))

const md = buildPerformanceMarkdown(fullReport)
assert.ok(md.startsWith('**Performance Audit — '))
for (const heading of [
  '**Page & Environment**',
  '**Core Web Vitals & Timing (field, this session)**',
  '**Slow (>1 s) & Failed APIs (',
  '**Resources**',
  '**Quick Wins (',
  '**Notes & Limitations**',
]) {
  assert.ok(md.includes(heading), `Missing heading ${heading}`)
}
assert.ok(md.includes('- Environment: Staging · Device: Desktop'))
assert.ok(md.includes('- LCP: 🔴 4.80 s (Poor)'))
assert.ok(md.includes('- INP: 🟡 340 ms (Needs Improvement) — worst of 3 measured interactions this session'))
assert.ok(md.includes('Triggered after: Click <button> "Pesan Sekarang" /pay?access_token=[REDACTED] (14:02:17)'))
assert.ok(md.includes('- Message: Cart item variant is no longer available'))
assert.ok(md.includes('access_token=[REDACTED]'))
assert.ok(md.includes('IndexedDB log active'))
assert.ok(md.includes('not a Lighthouse lab score'))
assert.ok(md.includes('n/a'))
assert.ok(md.includes('23 Dec 2026 14:03 WIB'))
assert.ok(!md.includes('page-secret'))
assert.ok(!md.includes('jwt-super-secret'))
assert.ok(!md.includes('body-pass-secret'))
assert.ok(!md.includes('step-secret'))
assert.ok(!md.includes('err-tok'))
assert.ok(!md.includes('res-secret'))

// English-only audit on full markdown: no leftover Indonesian words, units, or labels.
const forbiddenIdPattern = /\b(dtk|md|Baik|Perlu Perbaikan|Belum ada|TINGGI|SEDANG|Ukur|Pemicu|Langkah|Beban|Terbesar|Catatan|Gagal saja|Timing saja|terukur|Diukur|bukan|tidak|untuk|dari|sesi ini)\b/i
assert.equal(forbiddenIdPattern.test(md), false, 'Found Indonesian leftover in markdown: ' + md.match(forbiddenIdPattern)?.[0])
assert.ok(!md.includes('Dipicu setelah') && !md.includes('- Pesan:') && !md.includes('Snapshot Sekarang') && !md.includes('Reload & Ukur'))
for (const w of fullReport.quickWins) {
  assert.ok(!/\b(dtk|md|TINGGI|SEDANG|Optimasi|Perbaiki|Tahan|lambat)\b/i.test(w.text), 'Indonesian leftover in quick win: ' + w.text)
}

// Filter respected by markdown (default >1s + failed, failedOnly, custom threshold).
const mdFailed = buildPerformanceMarkdown(fullReport, { failedOnly: true })
const failedSec = mdSection(mdFailed, '**Failed APIs', '**Resources**')
assert.ok(mdFailed.includes('**Failed APIs & Trigger Steps ('))
assert.ok(failedSec.includes('/v1/cart'))
assert.ok(!failedSec.includes('/v1/products'))
const md2s = buildPerformanceMarkdown(fullReport, { thresholdMs: 2000 })
const sec2s = mdSection(md2s, '**Slow (>2 s)', '**Resources**')
assert.ok(md2s.includes('(>2 s)'))
assert.ok(sec2s.includes('/v1/products'))
assert.ok(sec2s.includes('/v1/cart')) // 500 failed still included
assert.ok(!sec2s.includes('/v1/1001')) // slow non-failed <= 2s excluded

// Precomputed resourceSummary from collector must be trusted over truncated raw.resources.
const precomputedSummary = summarizeResources(
  Array.from({ length: 300 }, (_, i) =>
    res({
      name: `https://staging.linkreator.id/assets/file-${i}.js`,
      initiatorType: 'script',
      transferSize: 1024 * 1024,
      sizeKnown: true,
    }),
  ),
  'https://staging.linkreator.id/',
)
const bigBufRaw = baseRaw({
  resources: apiResources.slice(0, 2),
  resourceSummary: precomputedSummary,
  resourceCount: 260,
  resourceBufferFull: true,
  shifts: [
    { startTime: 0, value: 0.05, hadRecentInput: false },
    { startTime: 1500, value: 0.1, hadRecentInput: false },
  ],
  cls: 0.1,
  inp: null,
})
const bigReport = buildPerformanceReport({
  raw: bigBufRaw,
  tabUrl: 'https://staging.linkreator.id/checkout/step-2',
  steps: [...steps, { at: T0 + 20000, kind: 'route', label: 'Route /checkout/step-2' }],
  networkLog: [],
  networkLogLoaded: false,
  mode: 'snapshot',
})
assert.equal(bigReport.resources.totalCount, 300)
assert.equal(bigReport.resources.totalBytes, 300 * 1024 * 1024)
assert.ok(bigReport.spaWarning != null && bigReport.spaWarning.includes('SPA'))
assert.ok(bigReport.notes.some((n) => n.includes('Resource timing buffer full')))
assert.ok(bigReport.notes.some((n) => n.includes('No INP sample yet')))
assert.equal(bigReport.apiSource.label, 'Timing only')
assert.equal(bigReport.metrics.inp.displayValue, '—')
assert.equal(bigReport.metrics.inp.status, 'na')
const bigMd = buildPerformanceMarkdown(bigReport)
assert.ok(bigMd.includes('INP: ⚪ —'))
assert.ok(bigMd.includes('Timing only'))
assert.ok(bigMd.includes('Web Vitals and Navigation Timing come from the initial document load'))

const mobileReport = buildPerformanceReport({
  raw: baseRaw(),
  page: {
    url: rawFull.url,
    env: 'staging',
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 Chrome/157',
    browserVersion: 'Google Chrome 157',
    user: null,
    stats: null,
  },
  mode: 'reload',
})
assert.equal(mobileReport.device, 'Mobile')
assert.equal(mobileReport.browser, 'Google Chrome 157')
assert.ok(mobileReport.notes.some((n) => n.includes('Reload & Measure mode')))

const localViewportReport = buildPerformanceReport({
  raw: baseRaw({ viewport: { width: 412, height: 915 } }),
  mode: 'snapshot',
})
assert.equal(localViewportReport.device, 'Mobile')
assert.deepEqual(localViewportReport.viewport, { width: 412, height: 915 })
assert.ok(buildPerformanceMarkdown(localViewportReport).includes('Viewport: 412 × 915'))
assert.equal(localViewportReport.userId, null)

// ---------- Quick Wins deterministic rules ----------
const qwBase = buildQuickWins({
  metrics: evaluateMetrics(baseRaw({ cls: 0.14, clsSource: 'div.promo-banner', navigation: { ttfb: 801, responseEnd: 900, domContentLoaded: 2900, load: 6400 } })),
  navigation: { ttfb: 801, responseEnd: 900, domContentLoaded: 2900, load: 6400 },
  longTasks: lt,
  apis: [
    {
      url: 'https://api.test/v1/cart',
      shortUrl: '/v1/cart',
      method: 'POST',
      status: 500,
      statusText: '500',
      durationMs: 1820,
      responseBytes: 1100,
      startAt: T0,
      failed: true,
      message: 'Cart item variant is no longer available',
      consoleMessage: '',
      trigger: null,
      source: 'log+timing',
    },
  ],
  resources: summarizeResources([
    res({ name: 'https://x.test/big.js', initiatorType: 'script', transferSize: 1900 * 1024, sizeKnown: true }),
  ]),
  lcpUrl: 'https://x.test/hero.png',
  lcpSelector: 'img.hero',
  lcpBytes: 1257600,
})
const qwIds = qwBase.map((w) => w.id)
assert.ok(qwIds.includes('lcp-hero-image'))
assert.ok(qwIds.includes('api-5xx-' + T0 + '-500'))
assert.ok(qwIds.includes('cls-placeholder'))
assert.ok(qwIds.includes('js-bundle-large'))
assert.ok(qwIds.includes('ttfb-slow'))
assert.ok(qwIds.includes('inp-slow'))
assert.equal(qwBase[0]!.severity, 'high')
assert.ok(qwBase.every((w, i) => i === 0 || qwBase[i - 1]!.severity === 'high' || w.severity === 'medium'))
const clsWin = qwBase.find((w) => w.id === 'cls-placeholder')!
assert.equal(clsWin.severityLabel, 'MEDIUM')
assert.ok(clsWin.text.includes('div.promo-banner'))
assert.ok(qwBase.find((w) => w.id === 'lcp-hero-image')!.text.includes('PNG → WebP/AVIF'))
assert.ok(qwBase.find((w) => w.id === 'ttfb-slow')!.text.includes('800 ms'))
assert.ok(qwBase.find((w) => w.id === 'js-bundle-large')!.text.includes('1.86 MB'))

const clsLow = buildQuickWins({
  metrics: evaluateMetrics(baseRaw({ cls: 0.25 })),
  navigation: baseRaw().navigation!,
  longTasks: summarizeLongTasks([]),
  apis: [],
  resources: summarizeResources([]),
})
assert.equal(clsLow.find((w) => w.id === 'cls-placeholder')?.severity, 'medium')
const clsHigh = buildQuickWins({
  metrics: evaluateMetrics(baseRaw({ cls: 0.26 })),
  navigation: baseRaw().navigation!,
  longTasks: summarizeLongTasks([]),
  apis: [],
  resources: summarizeResources([]),
})
assert.equal(clsHigh.find((w) => w.id === 'cls-placeholder')?.severity, 'high')
const ttfbOk = buildQuickWins({
  metrics: evaluateMetrics(baseRaw({ cls: 0.05 })),
  navigation: { ttfb: 800, responseEnd: 900, domContentLoaded: 1000, load: 1500 },
  longTasks: summarizeLongTasks([]),
  apis: [],
  resources: summarizeResources([]),
})
assert.ok(!ttfbOk.some((w) => w.id === 'ttfb-slow'))

// ---------- Collector self-containment + mock MAIN world smoke test (incl. LCP bytes & unsupported CLS) ----------
const testCollectorStandalone = async () => {
  const standalone = new Function(`return (${collectPagePerf.toString()})`)() as () => Promise<RawPerfSnapshot>
  const observed: { init: Record<string, unknown>; disconnected: boolean }[] = []
  const lcpBytes = 50 * 1024
  const observerEntries: Record<string, unknown[]> = {
    paint: [{ name: 'first-contentful-paint', startTime: 1800 }],
    'largest-contentful-paint': [
      { startTime: 1200, renderTime: 1200, size: 1000, url: 'https://x.test/a.png', element: { nodeType: 1, tagName: 'IMG', classList: { length: 1, item: () => 'small' } } },
      { startTime: 4800, renderTime: 4800, loadTime: 4600, size: 50000, url: 'https://x.test/hero.png', element: { nodeType: 1, tagName: 'IMG', id: 'hero-img', classList: { length: 0, item: () => null } } },
    ],
    'layout-shift': [
      { startTime: 100, value: 0.05, hadRecentInput: false, sources: [{ node: { nodeType: 1, tagName: 'DIV', classList: { length: 1, item: () => 'promo' } } }] },
      { startTime: 300, value: 0.4, hadRecentInput: true, sources: [] },
      { startTime: 500, value: 0.06, hadRecentInput: false, sources: [] },
      { startTime: 2000, value: 0.08, hadRecentInput: false, sources: [] },
    ],
    event: [
      { interactionId: 11, duration: 120, target: { nodeType: 1, tagName: 'BUTTON', id: 'a', classList: { length: 0, item: () => null } } },
      { interactionId: 12, duration: 340, target: { nodeType: 1, tagName: 'BUTTON', id: 'pay', classList: { length: 0, item: () => null } } },
      { interactionId: 12, duration: 200 },
      { interactionId: 0, duration: 999 },
    ],
    longtask: [
      { startTime: 10, duration: 120 },
      { startTime: 200, duration: 40 },
    ],
  }
  class MockPO {
    static supportedEntryTypes = ['paint', 'largest-contentful-paint', 'layout-shift', 'event', 'longtask']
    cb: (list: { getEntries: () => unknown[] }) => void
    rec: { init: Record<string, unknown>; disconnected: boolean }
    constructor(cb: (list: { getEntries: () => unknown[] }) => void) {
      this.cb = cb
      this.rec = { init: {}, disconnected: false }
      observed.push(this.rec)
    }
    observe(init: Record<string, unknown>) {
      this.rec.init = init
    }
    disconnect() {
      this.rec.disconnected = true
    }
    takeRecords() {
      return []
    }
  }

  const fakeResources = Array.from({ length: 260 }, (_, i) => ({
    name: `https://x.test/assets/bundle-${i}.js`,
    entryType: 'resource',
    initiatorType: 'script',
    startTime: i * 10,
    duration: 50,
    transferSize: 1024,
    encodedBodySize: 2048,
    decodedBodySize: 4096,
    responseStatus: 200,
  }))
  // 25 larger images push LCP hero out of the top-20 biggest list — LCP must still be included.
  const biggerImages = Array.from({ length: 25 }, (_, i) => ({
    name: `https://x.test/assets/big-other-${i}.png`,
    entryType: 'resource',
    initiatorType: 'img',
    startTime: 3000 + i,
    duration: 60,
    transferSize: 500 * 1024,
    encodedBodySize: 500 * 1024,
    decodedBodySize: 500 * 1024,
    responseStatus: 200,
  }))
  const lcpResource = {
    name: 'https://x.test/hero.png',
    entryType: 'resource',
    initiatorType: 'img',
    startTime: 2000,
    duration: 1800,
    transferSize: lcpBytes,
    encodedBodySize: 60 * 1024,
    decodedBodySize: 80 * 1024,
    responseStatus: 200,
  }
  let restrictToNavResource = false
  let resizedTo = 0
  const mockPerformance = {
    timeOrigin: 1700000000000,
    setResourceTimingBufferSize(n: number) {
      resizedTo = n
    },
    getEntriesByType(type: string) {
      if (type === 'navigation') {
        return [{ name: 'https://x.test/page', responseStart: 620, responseEnd: 900, domContentLoadedEventEnd: 2900, loadEventEnd: 6400 }]
      }
      if (type === 'resource') return [...fakeResources, ...biggerImages, lcpResource]
      if (type === 'paint') return restrictToNavResource ? [] : [{ name: 'first-contentful-paint', startTime: 1800 }]
      return []
    },
  }

  const g = globalThis as Record<string, unknown>
  const saved = {
    performance: g.performance,
    PerformanceObserver: g.PerformanceObserver,
    location: g.location,
    document: g.document,
    navigator: g.navigator,
    window: g.window,
  }
  const origObserve = MockPO.prototype.observe
  MockPO.prototype.observe = function (this: InstanceType<typeof MockPO>, init: Record<string, unknown>) {
    origObserve.call(this, init)
    queueMicrotask(() => {
      if (!this.rec.disconnected) this.cb({ getEntries: () => observerEntries[String(init.type)] || [] })
    })
  }

  try {
    Object.defineProperty(globalThis, 'performance', { value: mockPerformance, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'PerformanceObserver', { value: MockPO, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'location', { value: { href: 'https://x.test/checkout' }, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'document', { value: { title: 'Checkout', visibilityState: 'visible' }, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 Chrome/159.0.0.0' }, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'window', { value: { innerWidth: 1280, innerHeight: 800 }, configurable: true, writable: true })

    const snap = await standalone()
    assert.equal(resizedTo, 2000)
    assert.ok(observed.length >= 5)
    assert.ok(observed.every((o) => o.disconnected && o.init.buffered === true))
    assert.equal(snap.navigation?.ttfb, 620)
    assert.equal(snap.navigation?.domContentLoaded, 2900)
    assert.equal(snap.fcp, 1800)
    assert.equal(snap.lcp?.value, 4800)
    assert.equal(snap.lcp?.selector, 'img#hero-img')
    // LCP bytes resolved even though hero is outside top-20 biggest files, and entry included in payload.
    assert.equal(snap.lcpImageBytes, lcpBytes)
    assert.ok(snap.resources.some((r) => r.name === 'https://x.test/hero.png'))
    assert.ok(snap.resources.length < 100)
    assert.equal(buildPerformanceReport({ raw: snap }).lcpImageBytes, lcpBytes)
    assert.ok(Math.abs(snap.cls! - 0.11) < 1e-9)
    assert.deepEqual(snap.inp, { value: 340, interactionCount: 2, target: 'button#pay' })
    assert.equal(snap.longTasks.length, 1)
    assert.equal(snap.resourceCount, 286)
    assert.equal(snap.resourceBufferFull, true)
    const expectedTotal = 260 * 1024 + 25 * 500 * 1024 + lcpBytes
    assert.equal(snap.resourceSummary?.totalBytes, expectedTotal)
    assert.equal(snap.resourceSummary?.unknownSizeCount, 0)
    assert.equal(snap.resourceSummary?.categories.find((c) => c.label === 'Image')?.label, 'Image')
    assert.deepEqual(snap.viewport, { width: 1280, height: 800 })
    assert.deepEqual(JSON.parse(JSON.stringify(snap)), JSON.parse(JSON.stringify(snap)))

    // Collector run with unsupported layout-shift -> cls stays null, evaluateMetrics -> na (never 0).
    MockPO.supportedEntryTypes = ['navigation', 'resource']
    restrictToNavResource = true
    const snapUnsupported = await standalone()
    assert.equal(snapUnsupported.cls, null)
    assert.deepEqual(snapUnsupported.shifts, [])
    const evalUnsupported = evaluateMetrics(snapUnsupported)
    assert.equal(evalUnsupported.cls.status, 'na')
    assert.equal(evalUnsupported.cls.displayValue, '—')
    assert.equal(evalUnsupported.lcp.status, 'na') // LCP observer also unsupported -> no candidate
    assert.equal(evalUnsupported.fcp.status, 'na')

    // Genuine measured zero: layout-shift supported, zero non-input shifts -> raw.cls = 0 -> Good 0.00.
    MockPO.supportedEntryTypes = ['paint', 'largest-contentful-paint', 'layout-shift', 'event', 'longtask']
    restrictToNavResource = false
    observerEntries['layout-shift'] = []
    const snapZero = await standalone()
    assert.equal(snapZero.cls, 0)
    const evalZero = evaluateMetrics(snapZero)
    assert.equal(evalZero.cls.status, 'good')
    assert.equal(evalZero.cls.value, 0)
    assert.equal(evalZero.cls.displayValue, '0.00')
  } finally {
    MockPO.prototype.observe = origObserve
    for (const [key, value] of Object.entries(saved)) {
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
    }
  }
}

await testCollectorStandalone()
assert.equal(DEFAULT_API_THRESHOLD_MS, 1000)
console.log('tests/performance.test.ts OK')
