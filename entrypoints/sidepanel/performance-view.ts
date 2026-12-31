import { browser } from 'wxt/browser'
import { redactSecrets } from '../../utils/bug-context'
import {
  buildPerformanceMarkdown,
  buildPerformanceReport,
  filterApisByThreshold,
  formatBytes,
  formatDateTimeWib,
  formatMs,
  formatTimeWib,
  summarizeMetricBadges,
} from '../../utils/performance'
import type {
  MetricEvaluation,
  PerfMetricKey,
  PerfMode,
  PerfReport,
  RawPerfSnapshot,
  ResourceCategory,
} from '../../utils/performance'
import type { CaptureData, CaptureResponse, NetworkEntry, NetworkListResponse } from '../../utils/types'
import { collectPagePerf } from './performance-collector'
import { wireGlassMotion } from './glass-motion'

export type PerformanceViewDeps = {
  page: HTMLElement
  copyRichText: (text: string) => Promise<boolean>
  onOpenConsole: (tabId: number | null) => void
  getFallbackTabId?: () => number | null
}

export type PerformanceViewController = {
  onOpen: () => void
  onClose: () => void
}

type FilterKey = 'slow1' | 'slow2' | 'failed' | 'all'

type TargetTab = {
  tabId: number
  tabUrl: string
  fallbackNote: string | null
}

const CATEGORY_COLORS: Record<ResourceCategory, string> = {
  js: '#60a5fa',
  image: '#a78bfa',
  css: '#fbbf24',
  font: '#4ade80',
  api: '#f472b6',
  other: '#94a3b8',
}

const FILTER_MARKDOWN_OPTS: Record<FilterKey, { thresholdMs: number; failedOnly: boolean }> = {
  slow1: { thresholdMs: 1000, failedOnly: false },
  slow2: { thresholdMs: 2000, failedOnly: false },
  failed: { thresholdMs: 0, failedOnly: true },
  all: { thresholdMs: 0, failedOnly: false },
}

function isHttpUrl(url: string | undefined): boolean {
  return Boolean(url && /^https?:\/\//i.test(url))
}

function isRestrictedBrowserUrl(url: string | undefined): boolean {
  if (!url) return true
  return /^(chrome|brave|edge|about|view-source|devtools|chrome-extension|moz-extension):/i.test(url) ||
    /^https?:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i.test(url)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function createPerformanceView(deps: PerformanceViewDeps): PerformanceViewController {
  const root = deps.page

  function q<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector)
    if (!found) throw new Error(`Performance UI element missing: ${selector}`)
    return found
  }

  const envPill = q('#perf-env-pill')
  const pageUrlEl = q('#perf-page-url')
  const metaEl = q('#perf-meta')
  const snapshotBtn = q<HTMLButtonElement>('#perf-snapshot-btn')
  const reloadBtn = q<HTMLButtonElement>('#perf-reload-btn')
  const cancelBtn = q<HTMLButtonElement>('#perf-cancel-btn')
  const statusEl = q('#perf-status')
  const errorEl = q('#perf-error')
  const spaEl = q('#perf-spa-banner')
  const resultsEl = q('#perf-results')
  const summaryBadges = q('#perf-summary-badges')
  const navStrip = q('#perf-nav-strip')
  const longTaskEl = q('#perf-longtask')
  const apiTitle = q('#perf-api-title')
  const apiList = q('#perf-api-list')
  const apiSourceEl = q('#perf-api-source')
  const resTitle = q('#perf-res-title')
  const resBar = q('#perf-res-bar')
  const resLegend = q('#perf-res-legend')
  const resTop = q('#perf-res-top')
  const resTopWrap = q('#perf-res-top-wrap')
  const resUnknown = q('#perf-res-unknown')
  const qwTitle = q('#perf-qw-title')
  const qwList = q('#perf-qw-list')
  const notesList = q('#perf-notes-list')
  const copyBtn = q<HTMLButtonElement>('#perf-copy-btn')
  const copyLabel = q('#perf-copy-label')
  const consoleBtn = q<HTMLButtonElement>('#perf-console-btn')
  const scrollBox = q('.perf-scroll')
  const chips = [...root.querySelectorAll<HTMLButtonElement>('.perf-chip[data-api-filter]')]
  const metricCards: Record<PerfMetricKey, HTMLElement> = {
    lcp: q('.perf-mc[data-metric="lcp"]'),
    cls: q('.perf-mc[data-metric="cls"]'),
    inp: q('.perf-mc[data-metric="inp"]'),
    fcp: q('.perf-mc[data-metric="fcp"]'),
  }

  const motion = wireGlassMotion({
    root,
    cardSelector: '.perf-card, .perf-mc',
    tiltSelector: '.perf-card, .perf-mc',
    pulseSelector: 'button',
    dealMs: 1500,
  })

  let lastReport: PerfReport | null = null
  let lastTabId: number | null = null
  let lastFallbackNote: string | null = null
  let activeFilter: FilterKey = 'slow1'
  let runSeq = 0
  let running = false
  let openedOnce = false
  let copyTimer: number | null = null
  let resultsDealTimer = 0

  function setStatus(text: string): void {
    statusEl.textContent = text
  }

  function setError(text: string | null): void {
    errorEl.hidden = !text
    errorEl.textContent = text ?? ''
  }

  function setRunning(next: boolean, source: 'snapshot' | 'reload' = 'snapshot'): void {
    running = next
    snapshotBtn.disabled = next
    reloadBtn.disabled = next
    cancelBtn.hidden = !next

    const snapLabel = snapshotBtn.querySelector<HTMLElement>('.perf-btn-label')
    const reloadLabel = reloadBtn.querySelector<HTMLElement>('.perf-btn-label')
    snapshotBtn.classList.toggle('loading', next && source === 'snapshot')
    reloadBtn.classList.toggle('loading', next && source === 'reload')
    if (snapLabel) snapLabel.textContent = next && source === 'snapshot' ? 'Measuring…' : 'Snapshot Now'
    if (reloadLabel) reloadLabel.textContent = next && source === 'reload' ? 'Reloading…' : 'Reload & Measure'
  }

  async function resolveTargetTab(): Promise<TargetTab> {
    const extPrefix = browser.runtime.getURL('/')
    const [active] = await browser.tabs.query({ active: true, currentWindow: true })

    if (active?.id != null && isHttpUrl(active.url) && !active.url?.startsWith(extPrefix)) {
      return { tabId: active.id, tabUrl: active.url ?? '', fallbackNote: null }
    }

    // Explicitly refuse browser-internal pages rather than silently measuring another tab.
    if (active && !active.url?.startsWith(extPrefix) && isRestrictedBrowserUrl(active.url)) {
      const shown = active.url
        ? active.url.split('/').slice(0, 2).join('/') || active.url
        : active.title || 'URL not exposed to extension'
      throw new Error(
        `Active tab (${redactSecrets(shown)}) is not an http(s) page that allows script injection (chrome:// or browser-internal page). Open an http(s) web tab — such as Linkreator staging/prod or Jarvis — then try again.`,
      )
    }

    // Active tab is this extension's own page opened in a tab (e.g. sidepanel.html preview):
    // fall back to a web tab, and always announce that clearly.
    const fallbackId = deps.getFallbackTabId?.() ?? null
    const candidates: { id: number; url: string; lastAccessed: number }[] = []
    if (fallbackId != null) {
      try {
        const tab = await browser.tabs.get(fallbackId)
        if (tab.id != null && isHttpUrl(tab.url) && !tab.url?.startsWith(extPrefix)) {
          candidates.push({ id: tab.id, url: tab.url ?? '', lastAccessed: Number.MAX_SAFE_INTEGER })
        }
      } catch {
        // tab already closed
      }
    }
    const allTabs = await browser.tabs.query({ currentWindow: true })
    for (const tab of allTabs) {
      if (tab.id != null && isHttpUrl(tab.url) && !tab.url?.startsWith(extPrefix) && !candidates.some((c) => c.id === tab.id)) {
        candidates.push({
          id: tab.id,
          url: tab.url ?? '',
          lastAccessed: (tab as { lastAccessed?: number }).lastAccessed ?? 0,
        })
      }
    }
    candidates.sort((a, b) => b.lastAccessed - a.lastAccessed)
    const chosen = candidates[0]
    if (!chosen) {
      throw new Error(
        'No measurable http(s) web page tab found. Open the target page in a browser tab (not chrome://), then click Snapshot Now.',
      )
    }
    return {
      tabId: chosen.id,
      tabUrl: chosen.url,
      fallbackNote: `Measuring an open web tab because the active tab is not an http(s) page: ${redactSecrets(chosen.url)}`,
    }
  }

  async function runReload(tabId: number, seq: number): Promise<void> {
    setStatus('Reloading tab…')
    try {
      await browser.tabs.reload(tabId)
    } catch (error) {
      throw new Error(`Failed to reload tab: ${redactSecrets(error instanceof Error ? error.message : String(error))}`)
    }
    if (seq !== runSeq) return

    const started = Date.now()
    let complete = false
    while (Date.now() - started < 30000) {
      if (seq !== runSeq) return
      let tab: { status?: string }
      try {
        tab = await browser.tabs.get(tabId)
      } catch {
        throw new Error('Target tab was closed during Reload & Measure.')
      }
      if (tab.status === 'complete') {
        complete = true
        break
      }
      setStatus('Waiting for page load to complete (status complete)…')
      await sleep(250)
    }
    if (seq !== runSeq) return
    if (!complete) {
      throw new Error('Reload did not reach complete status after 30 s. Check page network, then try Snapshot Now.')
    }

    // Settle ~3s without user clicks, abortable via Cancel.
    const settleMs = 3000
    const settleStart = Date.now()
    while (Date.now() - settleStart < settleMs) {
      if (seq !== runSeq) return
      const left = Math.max(1, Math.ceil((settleMs - (Date.now() - settleStart)) / 1000))
      setStatus(`Waiting for page to settle (${left} s left)…`)
      await sleep(Math.min(200, settleMs - (Date.now() - settleStart)))
    }
  }

  async function collectFromTab(tabId: number): Promise<RawPerfSnapshot> {
    try {
      const results = await browser.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: collectPagePerf,
      })
      const raw = results?.[0]?.result as RawPerfSnapshot | undefined
      if (!raw || typeof raw !== 'object' || typeof raw.timeOrigin !== 'number' || !Array.isArray(raw.resources)) {
        throw new Error('Page collector did not return valid performance data.')
      }
      return raw
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      if (/Cannot access|chrome:\/\/|cannot be scripted|extensions gallery|Web Store|Permission/i.test(msg)) {
        throw new Error(
          'This page blocks script injection (chrome://, Web Store, internal PDF viewer, or host permissions). Open Linkreator staging/prod, Jarvis, or a regular http(s) site then try again.',
        )
      }
      if (/No tab with id|tab.*closed/i.test(msg)) {
        throw new Error('The measured tab was closed. Pick another web tab then try again.')
      }
      throw new Error(`Failed to read page performance: ${redactSecrets(msg).slice(0, 200)}`)
    }
  }

  async function fetchSessionContext(tabId: number): Promise<{
    capture: CaptureData | null
    network: NetworkEntry[]
  }> {
    let capture: CaptureData | null = null
    let network: NetworkEntry[] = []
    try {
      const res = (await browser.runtime.sendMessage({
        type: 'qa:capture',
        payload: { tabId },
      })) as CaptureResponse
      if (res?.ok) capture = res.data
    } catch {
      // capture state optional
    }
    try {
      const res = (await browser.runtime.sendMessage({
        type: 'qa:network-list',
        payload: { tabId },
      })) as NetworkListResponse
      if (res?.ok && Array.isArray(res.data)) network = res.data
    } catch {
      // network log optional (e.g. Jarvis / logs off)
    }
    return { capture, network }
  }

  async function runMeasurement(mode: PerfMode): Promise<void> {
    if (running) return
    const seq = ++runSeq
    setError(null)
    setRunning(true, mode)
    setStatus(mode === 'reload' ? 'Preparing reload…' : 'Collecting page metrics…')

    try {
      const target = await resolveTargetTab()
      if (seq !== runSeq) return
      lastTabId = target.tabId
      lastFallbackNote = target.fallbackNote

      if (target.tabUrl) {
        pageUrlEl.textContent = redactSecrets(target.tabUrl)
        pageUrlEl.title = redactSecrets(target.tabUrl)
      }

      if (mode === 'reload') {
        await runReload(target.tabId, seq)
        if (seq !== runSeq) return
      }

      setStatus('Reading Web Vitals, resource timing & long tasks…')
      const raw = await collectFromTab(target.tabId)
      if (seq !== runSeq) return

      setStatus('Correlating APIs with click steps & network log…')
      const [session, tabAfter] = await Promise.all([
        fetchSessionContext(target.tabId),
        browser.tabs.get(target.tabId).catch(() => null),
      ])
      if (seq !== runSeq) return

      const networkLogLoaded = session.capture ? session.capture.logs === true : session.network.length > 0
      const tabUrl = tabAfter?.url || target.tabUrl
      const report = buildPerformanceReport({
        raw,
        tabUrl,
        page: session.capture?.page ?? null,
        steps: session.capture?.steps ?? [],
        console: session.capture?.console ?? [],
        networkLog: networkLogLoaded ? session.network : [],
        networkLogLoaded,
        mode,
      })
      lastReport = report
      renderReport(report)
      setStatus(mode === 'reload' ? 'Done: fresh reload measured.' : 'Done: session snapshot updated.')
    } catch (error) {
      if (seq !== runSeq) return
      const message = error instanceof Error ? error.message : String(error)
      setError(redactSecrets(message))
      setStatus('Measurement failed — see the message above.')
      if (!lastReport) {
        resultsEl.hidden = true
        copyBtn.disabled = true
      } else {
        metaEl.textContent = `Showing last result (${formatTimeWib(lastReport.collectedAt)}) — latest measurement failed.`
      }
    } finally {
      if (seq === runSeq) setRunning(false)
    }
  }

  function renderMetricCard(m: MetricEvaluation): void {
    const card = metricCards[m.key]
    card.classList.remove('good', 'ni', 'poor', 'na')
    card.classList.add(m.status)
    const tag = card.querySelector<HTMLElement>('.perf-mc-tag')
    const val = card.querySelector<HTMLElement>('.perf-mc-v')
    const sub = card.querySelector<HTMLElement>('.perf-mc-d')
    if (tag) tag.textContent = m.shortStatusLabel
    if (val) val.textContent = m.displayValue
    if (sub) {
      sub.textContent = m.sublabel
      sub.title = m.sublabel
    }
  }

  function appendKeyValue(parent: HTMLElement, label: string, value: string, separator = false): void {
    const wrap = document.createElement('span')
    const b = document.createElement('b')
    b.textContent = value
    wrap.append(`${label} `, b)
    parent.append(wrap, separator ? ' · ' : '')
  }

  function currentFilteredApis(report: PerfReport): PerfReport['apis'] {
    const opts = FILTER_MARKDOWN_OPTS[activeFilter]
    return filterApisByThreshold(report.apis, opts.thresholdMs, opts.failedOnly)
  }

  function renderApis(report: PerfReport): void {
    const shown = currentFilteredApis(report)
    const heading =
      activeFilter === 'failed'
        ? 'Failed APIs & Triggers'
        : activeFilter === 'all'
          ? 'All APIs & Triggers'
          : 'Slow & Failed APIs'
    apiTitle.textContent = `${heading} (${shown.length})`

    apiList.replaceChildren()
    if (!shown.length) {
      const empty = document.createElement('div')
      empty.className = 'perf-empty'
      empty.textContent =
        report.apis.length === 0
          ? "No fetch, XHR, or /api requests found in the page's Resource Timing buffer."
          : 'No APIs match this filter. Try another filter chip.'
      apiList.append(empty)
    } else {
      for (const api of shown) {
        const row = document.createElement('div')
        row.className = 'perf-api'

        const r1 = document.createElement('div')
        r1.className = 'perf-api-r1'
        const dur = document.createElement('span')
        dur.className = `perf-api-dur${api.failed || api.durationMs > 2000 ? ' err' : api.durationMs > 1000 ? ' warn' : ''}`
        dur.textContent = formatMs(api.durationMs)
        const path = document.createElement('span')
        path.className = 'perf-api-path'
        path.textContent = `${api.method ? api.method + ' ' : ''}${api.shortUrl}`
        path.title = `${api.method ? api.method + ' ' : '(method unavailable without network log) '}${api.url}`
        const st = document.createElement('span')
        st.className = `perf-st ${api.failed || api.status >= 400 || api.status === 0 ? 'err' : 'ok'}`
        st.textContent = api.statusText
        st.title = api.status === 0 ? 'Status 0 — network error / CORS blocked or status not exposed' : `HTTP ${api.status}`
        r1.append(dur, path, st)

        const r2 = document.createElement('div')
        r2.className = 'perf-api-r2'
        const trig = document.createElement('span')
        trig.className = 'perf-api-trigger'
        trig.textContent = api.trigger
          ? `↳ ${api.trigger.label} · ${formatTimeWib(api.trigger.at)}`
          : '↳ No valid step before request'
        trig.title = api.trigger ? api.trigger.label : 'No valid step from this document before request'
        const src = document.createElement('span')
        src.className = `perf-api-src${api.source === 'timing' ? ' timing-only' : ''}`
        src.textContent = api.source === 'log+timing' ? 'Log + Timing' : 'Timing only'
        r2.append(trig, src)

        row.append(r1, r2)

        if (api.message) {
          const r3 = document.createElement('div')
          r3.className = 'perf-api-r3'
          r3.textContent = api.message
          r3.title = api.message
          row.append(r3)
        }
        if (api.consoleMessage) {
          const rc = document.createElement('div')
          rc.className = 'perf-api-console'
          rc.textContent = `Console: ${api.consoleMessage}`
          rc.title = api.consoleMessage
          row.append(rc)
        }
        apiList.append(row)
      }
    }

    if (report.apiSource.loggingEnabled) {
      apiSourceEl.textContent = `ⓘ IndexedDB log active · ${report.apiSource.matchedCount} requests matched network log`
    } else {
      apiSourceEl.textContent =
        'ⓘ Source: Timing only · Turn on Start in Console to see method, backend error messages & non-fetch requests.'
    }
  }

  function renderResources(report: PerfReport): void {
    const r = report.resources
    resTitle.textContent = `Resources — ${r.knownCount ? formatBytes(r.totalBytes) : 'n/a'} measured (${r.knownCount}/${r.totalCount} files)`

    resBar.replaceChildren()
    if (r.totalBytes > 0) {
      for (const cat of r.categories) {
        if (cat.bytes <= 0) continue
        const seg = document.createElement('i')
        seg.style.width = `${(cat.bytes / r.totalBytes) * 100}%`
        seg.style.background = CATEGORY_COLORS[cat.category]
        seg.title = `${cat.label}: ${formatBytes(cat.bytes)}`
        resBar.append(seg)
      }
    }

    resLegend.replaceChildren()
    for (const cat of r.categories) {
      if (cat.count === 0) continue
      const item = document.createElement('span')
      const dot = document.createElement('i')
      dot.className = 'perf-res-dot'
      dot.style.background = CATEGORY_COLORS[cat.category]
      const b = document.createElement('b')
      b.textContent = cat.knownCount > 0 ? formatBytes(cat.bytes) : 'n/a'
      item.append(dot, `${cat.label} `, b)
      resLegend.append(item)
    }

    resTop.replaceChildren()
    resTopWrap.hidden = r.topFiles.length === 0
    for (const file of r.topFiles.slice(0, 5)) {
      const row = document.createElement('div')
      row.className = 'perf-top-row'
      const name = document.createElement('span')
      name.className = 'perf-top-name'
      name.textContent = file.name
      name.title = file.url
      const size = document.createElement('span')
      size.className = 'perf-top-size'
      size.textContent = formatBytes(file.bytes)
      row.append(name, size)
      resTop.append(row)
    }

    resUnknown.hidden = r.unknownSizeCount === 0
    resUnknown.textContent =
      r.unknownSizeCount > 0
        ? `${r.unknownSizeCount} cross-origin resources: size not exposed by CORS/TAO (n/a, not counted as 0 KB)`
        : ''
  }

  function renderReport(report: PerfReport): void {
    const firstReveal = resultsEl.hidden
    resultsEl.hidden = false
    copyBtn.disabled = false

    pageUrlEl.textContent = report.pageUrl || '(URL unavailable)'
    pageUrlEl.title = report.pageUrl || ''
    envPill.textContent = report.envLabel
    envPill.className = `perf-pill ${report.env === 'unknown' ? 'accent' : report.env}`

    const modeText = report.mode === 'reload' ? 'Fresh reload' : 'Session snapshot'
    metaEl.textContent = `${modeText} · ${formatDateTimeWib(report.collectedAt)} · no throttling`
    if (lastFallbackNote) metaEl.textContent += ` · ${lastFallbackNote}`

    summaryBadges.replaceChildren()
    const toneClass: Record<'red' | 'amber' | 'green' | 'neutral', string> = {
      red: 'red',
      amber: 'amber',
      green: 'green',
      neutral: '',
    }
    for (const badge of summarizeMetricBadges(report.metrics)) {
      const s = document.createElement('span')
      s.className = `perf-pill${toneClass[badge.tone] ? ' ' + toneClass[badge.tone] : ''}`
      s.textContent = badge.text
      summaryBadges.append(s)
    }

    renderMetricCard(report.metrics.lcp)
    renderMetricCard(report.metrics.cls)
    renderMetricCard(report.metrics.inp)
    renderMetricCard(report.metrics.fcp)

    navStrip.replaceChildren()
    appendKeyValue(navStrip, 'TTFB', formatMs(report.navigation.ttfb), true)
    appendKeyValue(navStrip, 'DCL', formatMs(report.navigation.domContentLoaded, { trim: true }), true)
    appendKeyValue(navStrip, 'Load', formatMs(report.navigation.load, { trim: true }))

    longTaskEl.textContent = ''
    if (report.longTasks.count > 0) {
      const b = document.createElement('b')
      b.textContent = `~${formatMs(report.longTasks.blockingMs)}`
      longTaskEl.append(
        '⏱ Main thread blocked: ',
        b,
        ` (${report.longTasks.count} long task${report.longTasks.count === 1 ? '' : 's'} >50 ms — estimate)`,
      )
    } else {
      longTaskEl.textContent = '⏱ Main thread: no long tasks >50 ms recorded (~0 ms blocked)'
    }

    spaEl.hidden = !report.spaWarning
    spaEl.textContent = report.spaWarning ?? ''

    renderApis(report)
    renderResources(report)

    qwTitle.textContent = `Quick Wins (${report.quickWins.length})`
    qwList.replaceChildren()
    if (!report.quickWins.length) {
      const empty = document.createElement('div')
      empty.className = 'perf-empty'
      empty.textContent = 'No heuristic findings for this snapshot.'
      qwList.append(empty)
    }
    for (const win of report.quickWins) {
      const row = document.createElement('div')
      row.className = 'perf-qwin'
      const sev = document.createElement('span')
      sev.className = `perf-sev ${win.severity}`
      sev.textContent = win.severityLabel
      const text = document.createElement('div')
      text.className = 'perf-qwin-text'
      text.textContent = win.text
      row.append(sev, text)
      qwList.append(row)
    }

    notesList.replaceChildren()
    for (const note of report.notes) {
      const li = document.createElement('li')
      li.textContent = note
      notesList.append(li)
    }

    if (firstReveal) {
      if (resultsDealTimer) window.clearTimeout(resultsDealTimer)
      resultsEl.classList.remove('is-dealing')
      void resultsEl.offsetWidth
      resultsEl.classList.add('is-dealing')
      resultsDealTimer = window.setTimeout(() => {
        resultsEl.classList.remove('is-dealing')
        resultsDealTimer = 0
      }, 1400)
    }
  }

  async function copyReport(): Promise<void> {
    if (!lastReport) return
    const filter = FILTER_MARKDOWN_OPTS[activeFilter]
    const markdown = redactSecrets(buildPerformanceMarkdown(lastReport, filter))
    const ok = await deps.copyRichText(markdown)
    if (copyTimer != null) window.clearTimeout(copyTimer)
    copyLabel.textContent = ok ? 'Copied ✓' : 'Copy failed'
    copyBtn.classList.toggle('copied', ok)
    copyTimer = window.setTimeout(() => {
      copyLabel.textContent = 'Copy Report'
      copyBtn.classList.remove('copied')
      copyTimer = null
    }, 1800)
  }

  snapshotBtn.addEventListener('click', () => void runMeasurement('snapshot'))
  reloadBtn.addEventListener('click', () => void runMeasurement('reload'))
  cancelBtn.addEventListener('click', () => {
    if (!running) return
    runSeq += 1
    setRunning(false)
    setStatus('Measurement cancelled.')
  })
  copyBtn.addEventListener('click', () => void copyReport())
  consoleBtn.addEventListener('click', () => {
    deps.onOpenConsole(lastTabId)
  })

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      const key = chip.dataset.apiFilter as FilterKey | undefined
      if (!key || !(key in FILTER_MARKDOWN_OPTS)) return
      activeFilter = key
      for (const other of chips) {
        const active = other === chip
        other.classList.toggle('active', active)
        other.setAttribute('aria-pressed', String(active))
      }
      if (lastReport) renderApis(lastReport)
    })
  }

  return {
    onOpen() {
      scrollBox.scrollTop = 0
      motion.playDealIn()
      if (!openedOnce) {
        openedOnce = true
        void runMeasurement('snapshot')
      } else if (!running) {
        // Refresh target URL hint without discarding the previous result while user reads it.
        void resolveTargetTab()
          .then((target) => {
            if (!running && lastTabId !== target.tabId) {
              metaEl.textContent = `Active tab differs from the last result (${redactSecrets(target.tabUrl)}) — press Snapshot Now or Reload & Measure to measure it.`
            }
          })
          .catch(() => undefined)
      }
    },
    onClose() {
      // Cancel in-flight polling/settle so hidden runs never touch state later.
      runSeq += 1
      if (running) setRunning(false)
      setStatus('')
      motion.cancel()
      if (resultsDealTimer) {
        window.clearTimeout(resultsDealTimer)
        resultsDealTimer = 0
      }
      resultsEl.classList.remove('is-dealing')
    },
  }
}
