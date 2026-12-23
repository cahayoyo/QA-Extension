import type { RawPerfSnapshot } from '../../utils/performance'

// Self-contained MAIN-world collector. Passed to browser.scripting.executeScript({ func }),
// which serializes Function.prototype.toString(): do not reference imports or outer variables.
export async function collectPagePerf(): Promise<RawPerfSnapshot> {
  const timeOrigin = performance.timeOrigin || 0
  const collectedAt = Date.now()

  try {
    performance.setResourceTimingBufferSize(2000)
  } catch {
    // ignore when buffer resize is unsupported
  }

  const supported: string[] =
    typeof PerformanceObserver !== 'undefined' && Array.isArray(PerformanceObserver.supportedEntryTypes)
      ? PerformanceObserver.supportedEntryTypes.slice()
      : []
  const hasType = (type: string): boolean => supported.indexOf(type) !== -1

  const selectorOf = (node: unknown): string => {
    try {
      const el = node as {
        nodeType?: number
        tagName?: string
        id?: string
        classList?: { length: number; item: (i: number) => string | null }
      } | null
      if (!el || el.nodeType !== 1 || !el.tagName) return ''
      const tag = String(el.tagName).toLowerCase()
      if (el.id) return `${tag}#${String(el.id).replace(/\s+/g, '')}`.slice(0, 60)
      const classes: string[] = []
      if (el.classList) {
        for (let i = 0; i < el.classList.length && classes.length < 2; i++) {
          const cls = el.classList.item(i)
          if (cls && !/^\d/.test(cls)) classes.push(cls.replace(/[^a-zA-Z0-9_-]/g, ''))
        }
      }
      return `${tag}${classes.length ? '.' + classes.join('.') : ''}`.slice(0, 60)
    } catch {
      return ''
    }
  }

  type Cat = 'js' | 'image' | 'css' | 'font' | 'api' | 'other'

  // Collect every category summary over the whole buffer inside the page so the message
  // payload stays small without undercounting bytes or file counts.
  const categorize = (name: string, initiatorType: string, contentType: string): Cat => {
    const init = (initiatorType || '').toLowerCase()
    const ct = (contentType || '').toLowerCase()
    let pathname = name
    let host = ''
    try {
      const u = new URL(name, location.href)
      pathname = u.pathname.toLowerCase()
      host = u.hostname.toLowerCase()
    } catch {
      pathname = name.toLowerCase()
    }
    if (init === 'fetch' || init === 'xmlhttprequest') return 'api'
    if (init === 'script' || /\.m?js$/.test(pathname) || ct.indexOf('javascript') !== -1) return 'js'
    if (/\.css$/.test(pathname) || ct.indexOf('text/css') !== -1) return 'css'
    if (
      init === 'img' ||
      init === 'image' ||
      /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp)$/.test(pathname) ||
      ct.indexOf('image/') === 0
    ) {
      return 'image'
    }
    if (init === 'font' || /\.(woff2?|ttf|otf|eot)$/.test(pathname) || ct.indexOf('font') !== -1) return 'font'
    if (host.indexOf('api-sebari.') === 0 || host.indexOf('api.') === 0 || pathname.indexOf('/api/') !== -1) {
      return 'api'
    }
    return 'other'
  }

  const isApiLike = (name: string, initiatorType: string): boolean =>
    categorize(name, initiatorType, '') === 'api'

  type LocalRes = {
    name: string
    initiatorType: string
    startTime: number
    duration: number
    responseEnd: number
    transferSize: number
    encodedBodySize: number
    decodedBodySize: number
    responseStatus: number
    contentType: string
    sizeKnown: boolean
    at: number
  }

  const rawResources: LocalRes[] = []
  try {
    const list = performance.getEntriesByType('resource') || []
    for (let i = 0; i < list.length; i++) {
      const e = list[i] as PerformanceResourceTiming & { responseStatus?: number; contentType?: string }
      const transferSize = Number(e.transferSize || 0)
      const encodedBodySize = Number(e.encodedBodySize || 0)
      rawResources.push({
        name: String(e.name || ''),
        initiatorType: String(e.initiatorType || ''),
        startTime: Number(e.startTime || 0),
        duration: Number(e.duration || 0),
        responseEnd: Number(e.responseEnd || 0),
        transferSize,
        encodedBodySize,
        decodedBodySize: Number(e.decodedBodySize || 0),
        responseStatus: Number(e.responseStatus || 0),
        contentType: typeof e.contentType === 'string' ? e.contentType : '',
        sizeKnown: transferSize > 0 || encodedBodySize > 0,
        at: Math.round(timeOrigin + Number(e.startTime || 0)),
      })
    }
  } catch {
    // ignore resource read failures
  }

  const resourceCount = rawResources.length
  const resourceBufferFull = resourceCount >= 250

  const catMeta: { category: Cat; label: string }[] = [
    { category: 'js', label: 'JS' },
    { category: 'image', label: 'Image' },
    { category: 'css', label: 'CSS' },
    { category: 'font', label: 'Font' },
    { category: 'api', label: 'API' },
    { category: 'other', label: 'Other' },
  ]
  type LocalItem = { url: string; name: string; bytes: number; category: Cat }
  const bucketMap: Record<Cat, { category: Cat; label: string; bytes: number; count: number; knownCount: number; known: LocalItem[] }> = {
    js: { category: 'js', label: 'JS', bytes: 0, count: 0, knownCount: 0, known: [] },
    image: { category: 'image', label: 'Image', bytes: 0, count: 0, knownCount: 0, known: [] },
    css: { category: 'css', label: 'CSS', bytes: 0, count: 0, knownCount: 0, known: [] },
    font: { category: 'font', label: 'Font', bytes: 0, count: 0, knownCount: 0, known: [] },
    api: { category: 'api', label: 'API', bytes: 0, count: 0, knownCount: 0, known: [] },
    other: { category: 'other', label: 'Other', bytes: 0, count: 0, knownCount: 0, known: [] },
  }
  const allKnown: LocalItem[] = []
  let totalBytes = 0
  let knownCount = 0
  for (const r of rawResources) {
    const cat = categorize(r.name, r.initiatorType, r.contentType)
    const bucket = bucketMap[cat]
    bucket.count += 1
    if (r.sizeKnown) {
      const size = r.transferSize > 0 ? r.transferSize : r.encodedBodySize
      if (size > 0) {
        bucket.bytes += size
        bucket.knownCount += 1
        totalBytes += size
        knownCount += 1
        let fileName = r.name
        try {
          const u = new URL(r.name, location.href)
          const parts = u.pathname.split('/').filter(Boolean)
          fileName = parts[parts.length - 1] || u.hostname
        } catch {
          // keep raw name
        }
        const item = { url: r.name, name: fileName, bytes: size, category: cat }
        bucket.known.push(item)
        allKnown.push(item)
      }
    }
  }
  const categories = catMeta.map((meta) => {
    const b = bucketMap[meta.category]
    b.known.sort((a, b2) => b2.bytes - a.bytes)
    const { known, ...rest } = b
    return { ...rest, top: known.slice(0, 3) }
  })
  allKnown.sort((a, b) => b.bytes - a.bytes)
  const resourceSummary = {
    totalCount: resourceCount,
    knownCount,
    unknownSizeCount: resourceCount - knownCount,
    totalBytes,
    categories,
    topFiles: allKnown.slice(0, 8),
  }

  // Observers are registered in parallel and flushed via a short macrotask because
  // buffered PerformanceObserver records are delivered asynchronously.
  const lcpEntries: Record<string, unknown>[] = []
  const shiftEntries: Record<string, unknown>[] = []
  const paintEntries: PerformanceEntry[] = []
  const eventEntries: Record<string, unknown>[] = []
  const longTaskEntries: { startTime: number; duration: number }[] = []

  const observers: PerformanceObserver[] = []
  const observeBuffered = (type: string, extra: Record<string, unknown> | null, cb: (entries: unknown[]) => void) => {
    if (!hasType(type) || typeof PerformanceObserver === 'undefined') return
    try {
      const obs = new PerformanceObserver((list) => {
        try {
          cb(list.getEntries() as unknown[])
        } catch {
          // ignore entry mapping errors
        }
      })
      const init: Record<string, unknown> = { type, buffered: true }
      if (extra) {
        for (const k of Object.keys(extra)) init[k] = extra[k]
      }
      obs.observe(init as PerformanceObserverInit)
      observers.push(obs)
    } catch {
      // entry type unsupported or invalid options
    }
  }

  observeBuffered('largest-contentful-paint', null, (entries) => {
    for (const e of entries as Record<string, unknown>[]) lcpEntries.push(e)
  })
  observeBuffered('layout-shift', null, (entries) => {
    for (const e of entries as Record<string, unknown>[]) shiftEntries.push(e)
  })
  observeBuffered('paint', null, (entries) => {
    for (const e of entries as PerformanceEntry[]) paintEntries.push(e)
  })
  observeBuffered('event', { durationThreshold: 16 }, (entries) => {
    for (const e of entries as Record<string, unknown>[]) eventEntries.push(e)
  })
  observeBuffered('longtask', null, (entries) => {
    for (const e of entries as { startTime: number; duration: number }[]) {
      longTaskEntries.push({ startTime: Number(e.startTime || 0), duration: Number(e.duration || 0) })
    }
  })

  try {
    await new Promise<void>((resolve) => setTimeout(resolve, 60))
  } catch {
    // ignore timer errors
  } finally {
    for (const obs of observers) {
      try {
        obs.disconnect()
      } catch {
        // ignore disconnect failures
      }
    }
  }

  // Fallbacks from the synchronous timeline when present.
  try {
    for (const p of performance.getEntriesByType('paint') || []) paintEntries.push(p)
  } catch {
    // ignore
  }
  try {
    for (const ev of performance.getEntriesByType('event') || []) {
      eventEntries.push(ev as unknown as Record<string, unknown>)
    }
  } catch {
    // ignore
  }

  let navigation: RawPerfSnapshot['navigation'] = null
  let loadUrl = ''
  try {
    const navList = performance.getEntriesByType('navigation') || []
    const nav = navList[0] as PerformanceNavigationTiming | undefined
    if (nav) {
      loadUrl = String(nav.name || '')
      navigation = {
        ttfb: Number.isFinite(nav.responseStart) ? nav.responseStart : null,
        responseEnd: Number.isFinite(nav.responseEnd) && nav.responseEnd > 0 ? nav.responseEnd : null,
        domContentLoaded:
          Number.isFinite(nav.domContentLoadedEventEnd) && nav.domContentLoadedEventEnd > 0
            ? nav.domContentLoadedEventEnd
            : null,
        load: Number.isFinite(nav.loadEventEnd) && nav.loadEventEnd > 0 ? nav.loadEventEnd : null,
      }
    }
  } catch {
    navigation = null
  }

  let fcp: number | null = null
  for (const p of paintEntries) {
    if (p && p.name === 'first-contentful-paint' && Number.isFinite(p.startTime)) {
      if (fcp == null || p.startTime < fcp) fcp = p.startTime
    }
  }

  let lcp: RawPerfSnapshot['lcp'] = null
  if (lcpEntries.length) {
    const last = lcpEntries[lcpEntries.length - 1]!
    const renderTime = Number(last.renderTime || 0)
    const loadTime = Number(last.loadTime || 0)
    const startTime = Number(last.startTime || 0)
    lcp = {
      value: renderTime || loadTime || startTime,
      startTime,
      url: typeof last.url === 'string' ? last.url : '',
      selector: selectorOf(last.element),
      size: Number(last.size || 0),
    }
  }

  // Bounded entry list for correlation & detail: top slowest API candidates + biggest files,
  // plus the LCP resource itself so its byte size always resolves from the payload.
  const lcpUrl = lcp?.url || ''
  const sameUrl = (a: string, b: string): boolean => {
    if (a === b) return true
    try {
      return new URL(a, location.href).href.split('#')[0] === new URL(b, location.href).href.split('#')[0]
    } catch {
      return false
    }
  }
  const lcpResources = lcpUrl ? rawResources.filter((r) => sameUrl(r.name, lcpUrl)) : []
  const apisSorted = rawResources
    .filter((r) => isApiLike(r.name, r.initiatorType))
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 60)
  const bigSorted = rawResources
    .slice()
    .sort((a, b) => (b.transferSize || b.encodedBodySize) - (a.transferSize || a.encodedBodySize))
    .slice(0, 20)
  const seenRes = new Set<string>()
  const pickedResources: LocalRes[] = []
  for (const r of lcpResources.concat(apisSorted, bigSorted)) {
    const key = `${r.name}|${r.startTime}|${r.duration}`
    if (seenRes.has(key)) continue
    seenRes.add(key)
    pickedResources.push(r)
  }
  const lcpMatch = lcpResources[0]
  const lcpImageBytes =
    lcpMatch && lcpMatch.sizeKnown
      ? lcpMatch.transferSize > 0
        ? lcpMatch.transferSize
        : lcpMatch.encodedBodySize > 0
          ? lcpMatch.encodedBodySize
          : null
      : null

  const shifts: RawPerfSnapshot['shifts'] = []
  for (const s of shiftEntries) {
    let source = ''
    try {
      const sources = (s.sources as { node?: unknown }[] | undefined) || []
      for (const item of sources) {
        const sel = selectorOf(item && item.node)
        if (sel) {
          source = sel
          break
        }
      }
    } catch {
      // ignore sources
    }
    shifts.push({
      startTime: Number(s.startTime || 0),
      value: Number(s.value || 0),
      hadRecentInput: Boolean(s.hadRecentInput),
      source,
    })
  }

  // Session-window CLS: ignore hadRecentInput, gap <1000ms, window span <=5000ms.
  let cls: number | null = hasType('layout-shift') ? 0 : null
  let clsSource: string | null = null
  if (hasType('layout-shift')) {
    const valid = shifts
      .filter((s) => !s.hadRecentInput && s.value > 0)
      .sort((a, b) => a.startTime - b.startTime)
    let curVal = 0
    let cur: { startTime: number; value: number; source?: string }[] = []
    let bestVal = 0
    let bestLargest = -1
    let bestSrc: string | null = null
    const closeWindow = () => {
      if (!cur.length) return
      let largest = 0
      let top: { value: number; source?: string } = cur[0]!
      for (const s of cur) {
        if (s.value > largest) largest = s.value
        if (s.value > top.value) top = s
      }
      if (curVal > bestVal + 1e-9 || (Math.abs(curVal - bestVal) <= 1e-9 && largest > bestLargest)) {
        bestVal = curVal
        bestLargest = largest
        bestSrc = top.source || null
      }
    }
    for (const s of valid) {
      const first = cur[0]
      const prev = cur[cur.length - 1]
      if (first && prev && (s.startTime - prev.startTime >= 1000 || s.startTime - first.startTime > 5000)) {
        closeWindow()
        cur = []
        curVal = 0
      }
      cur.push(s)
      curVal += s.value
    }
    closeWindow()
    cls = bestVal
    clsSource = bestSrc
  }

  let inp: RawPerfSnapshot['inp'] = null
  {
    const byId = new Map<number, { duration: number; target: string }>()
    for (const e of eventEntries) {
      const id = Number(e.interactionId || 0)
      const duration = Number(e.duration || 0)
      if (!(id > 0) || !Number.isFinite(duration)) continue
      const target = selectorOf(e.target)
      const prev = byId.get(id)
      if (!prev || duration > prev.duration) byId.set(id, { duration, target })
    }
    if (byId.size) {
      let worst = 0
      let worstTarget = ''
      byId.forEach((v) => {
        if (v.duration > worst) {
          worst = v.duration
          worstTarget = v.target
        }
      })
      inp = {
        value: worst,
        interactionCount: byId.size,
        ...(worstTarget ? { target: worstTarget } : {}),
      }
    }
  }

  const longTasks = longTaskEntries
    .filter((t) => t.duration > 50)
    .slice(0, 200)
    .map((t) => ({ startTime: t.startTime, duration: t.duration }))

  let browserLabel = ''
  try {
    const uaData = (navigator as Navigator & { userAgentData?: { brands?: { brand: string; version: string }[] } })
      .userAgentData
    if (uaData && Array.isArray(uaData.brands)) {
      const brand = uaData.brands.find(
        (b) => b.brand && b.brand.indexOf('Not') === -1 && !/Chromium/i.test(b.brand),
      ) || uaData.brands.find((b) => b.brand && b.brand.indexOf('Not') === -1)
      if (brand) browserLabel = `${brand.brand} ${brand.version}`
    }
  } catch {
    // userAgentData optional
  }

  return {
    url: location.href,
    loadUrl,
    title: document.title || '',
    userAgent: navigator.userAgent || '',
    browser: browserLabel,
    timeOrigin,
    collectedAt,
    visibilityState: document.visibilityState || 'visible',
    viewport: typeof window !== 'undefined' ? { width: window.innerWidth || 0, height: window.innerHeight || 0 } : null,
    navigation,
    fcp,
    lcp,
    lcpImageBytes,
    cls,
    clsSource,
    shifts: shifts.slice(0, 500),
    inp,
    longTasks,
    resources: pickedResources,
    resourceSummary,
    resourceCount,
    resourceBufferFull,
    supportedEntryTypes: supported,
  }
}
