import { browser } from 'wxt/browser'
import {
  DIFF_BOX,
  DIFF_HANDOFF_KEY,
  DIFF_THRESHOLD_DEFAULT,
  DIFF_THRESHOLD_MAX,
  DIFF_THRESHOLD_MIN,
  buildDiffMarkdown,
  diffScale,
  diffSummary,
  formatCountId,
  formatDateTimeId,
  formatPercentId,
  verdictLabel,
  type DiffHandoff,
  type DiffHandoffSide,
  type DiffRegion,
  type DiffSummary,
} from '../../utils/visual-diff'
import {
  imageDimensionError,
  imageFileError,
  imageTypeLabel,
  pngFilename,
  shotLayout,
} from '../../utils/shot-edit'
import { clampZoom, fitZoom, nextZoom } from '../../utils/editor-tools'
import { wireGlassMotion, type GlassMotionController } from './motion'

type SlotKey = 'a' | 'b'
type ViewMode = 'side' | 'slider' | 'onion' | 'diff'
type Side = {
  dataUrl: string
  filename: string
  width: number
  height: number
  at: number
  image: HTMLImageElement
  source: 'upload' | 'paste' | 'handoff'
}
type PixelCache = {
  a: Side
  b: Side
  width: number
  height: number
  scale: number
  scalePercent: number
  pixelsA: Uint8ClampedArray
  pixelsB: Uint8ClampedArray
}
type Analysis = {
  summary: DiffSummary
  diffWidth: number
  diffHeight: number
  scalePercent: number
  highlight: HTMLCanvasElement
}
type StageEls = {
  sizer: HTMLDivElement
  inner: HTMLDivElement
  base: { width: number; height: number }
  sliderTop?: HTMLImageElement
  sliderDivider?: HTMLDivElement
  onionTop?: HTMLImageElement
}

const SIDE_GAP = 16
const PLACEHOLDER_SVG =
  '<svg class="ph-art" viewBox="0 0 72 48" aria-hidden="true" focusable="false">' +
  '<rect class="ph-bg" width="72" height="48" />' +
  '<rect class="ph-frame" x="8" y="7" width="56" height="36" rx="7" />' +
  '<path class="ph-bar" d="M8 15a8 8 0 0 1 8-8h40a8 8 0 0 1 8 8v4H8z" />' +
  '<circle class="ph-dot ph-dot-1" cx="15" cy="13.5" r="1.6" />' +
  '<circle class="ph-dot ph-dot-2" cx="20.5" cy="13.5" r="1.6" />' +
  '<circle class="ph-dot ph-dot-3" cx="26" cy="13.5" r="1.6" />' +
  '<rect class="ph-screen" x="11.5" y="19" width="49" height="21" rx="4" />' +
  '<circle class="ph-sun" cx="20" cy="25.5" r="3" />' +
  '<path class="ph-hill-1" d="M12 40l11-11 8 6.5 8-8 13 12.5z" />' +
  '<path class="ph-hill-2" d="M43 40l8-7 9 7z" />' +
  '<path class="ph-shine" d="M11.5 19h49v7c-16 5-33 5-49 0z" />' +
  '<path class="ph-rim" d="M9 15.2h54" />' +
  '</svg>'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element #${id}`)
  return node as T
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

const ui = {
  subtitle: el<HTMLParagraphElement>('subtitle'),
  copyReport: el<HTMLButtonElement>('copy-report'),
  download: el<HTMLButtonElement>('download'),
  modeButtons: Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn')),
  ctxControl: el<HTMLLabelElement>('ctx-control'),
  ctxLabel: el<HTMLSpanElement>('ctx-label'),
  ctxRange: el<HTMLInputElement>('ctx-range'),
  ctxValue: el<HTMLOutputElement>('ctx-value'),
  threshold: el<HTMLInputElement>('threshold'),
  thresholdValue: el<HTMLOutputElement>('threshold-value'),
  zoomOut: el<HTMLButtonElement>('zoom-out'),
  zoomIn: el<HTMLButtonElement>('zoom-in'),
  zoomFit: el<HTMLButtonElement>('zoom-fit'),
  zoom100: el<HTMLButtonElement>('zoom-100'),
  zoomValue: el<HTMLOutputElement>('zoom-value'),
  slotA: el<HTMLDivElement>('slot-a'),
  slotB: el<HTMLDivElement>('slot-b'),
  thumbA: el<HTMLDivElement>('thumb-a'),
  thumbB: el<HTMLDivElement>('thumb-b'),
  fileA: el<HTMLSpanElement>('file-a'),
  fileB: el<HTMLSpanElement>('file-b'),
  infoA: el<HTMLSpanElement>('info-a'),
  infoB: el<HTMLSpanElement>('info-b'),
  pickA: el<HTMLButtonElement>('pick-a'),
  pickB: el<HTMLButtonElement>('pick-b'),
  clearA: el<HTMLButtonElement>('clear-a'),
  clearB: el<HTMLButtonElement>('clear-b'),
  swap: el<HTMLButtonElement>('swap'),
  stageWrap: el<HTMLDivElement>('stage-wrap'),
  stageChips: el<HTMLDivElement>('stage-chips'),
  chipA: el<HTMLSpanElement>('chip-a'),
  chipB: el<HTMLSpanElement>('chip-b'),
  chipMode: el<HTMLSpanElement>('chip-mode'),
  chipScale: el<HTMLSpanElement>('chip-scale'),
  stageScroll: el<HTMLDivElement>('stage-scroll'),
  stageLegend: el<HTMLDivElement>('stage-legend'),
  legendChanged: el<HTMLSpanElement>('legend-changed'),
  legendSame: el<HTMLSpanElement>('legend-same'),
  stageEmpty: el<HTMLDivElement>('stage-empty'),
  emptyPickA: el<HTMLButtonElement>('empty-pick-a'),
  emptyPickB: el<HTMLButtonElement>('empty-pick-b'),
  notes: el<HTMLTextAreaElement>('qa-notes'),
  verdictPill: el<HTMLSpanElement>('verdict-pill'),
  matchValue: el<HTMLSpanElement>('match-value'),
  matchUnit: el<HTMLElement>('match-unit'),
  barFill: el<HTMLElement>('result-bar-fill'),
  statChanged: el<HTMLSpanElement>('stat-changed'),
  statPixels: el<HTMLSpanElement>('stat-pixels'),
  statThreshold: el<HTMLSpanElement>('stat-threshold'),
  resultNote: el<HTMLParagraphElement>('result-note'),
  regionTitle: el<HTMLSpanElement>('region-title'),
  regionList: el<HTMLDivElement>('region-list'),
  regionEmpty: el<HTMLParagraphElement>('region-empty'),
  regionFoot: el<HTMLParagraphElement>('region-foot'),
  infoDims: el<HTMLSpanElement>('info-dims'),
  infoSource: el<HTMLSpanElement>('info-source'),
  infoPageRow: el<HTMLDivElement>('info-page-row'),
  infoPage: el<HTMLSpanElement>('info-page'),
  file: el<HTMLInputElement>('file'),
  status: el<HTMLParagraphElement>('status'),
}

const sides: { a: Side | null; b: Side | null } = { a: null, b: null }
const loadSeq: Record<SlotKey, number> = { a: 0, b: 0 }
let pageUrl = ''
let sourceKind: 'handoff' | 'manual' = 'manual'
let mode: ViewMode = 'side'
let threshold = DIFF_THRESHOLD_DEFAULT
let splitPct = 50
let onionPct = 50
let zoomFit = true
let zoomUser = 1
let activeRegion = -1
let pixelCache: PixelCache | null = null
let analysis: Analysis | null = null
let stageEls: StageEls | null = null
let noticeEl: HTMLDivElement | null = null
let focusedSlot: SlotKey | null = null
let pendingSlot: SlotKey = 'a'
let thresholdTimer: number | null = null
let statusTimer: number | null = null
let motion: GlassMotionController | null = null

function showStatus(message: string, kind: 'ok' | 'error' = 'ok'): void {
  if (statusTimer !== null) window.clearTimeout(statusTimer)
  ui.status.textContent = message
  ui.status.className = `status ${kind}`
  ui.status.hidden = false
  statusTimer = window.setTimeout(() => {
    statusTimer = null
    ui.status.hidden = true
  }, 3500)
}

function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const loaded = new Image()
    loaded.onload = () => resolve(loaded)
    loaded.onerror = () => reject(new Error('The image could not be loaded.'))
    loaded.src = dataUrl
  })
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('The image could not be read.'))
    }
    reader.onerror = () => reject(reader.error ?? new Error('The image could not be read.'))
    reader.readAsDataURL(file)
  })
}

function pasteFilename(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `pasted-image-${stamp}.png`
}

function clipboardImages(event: ClipboardEvent): File[] {
  const files: File[] = []
  for (const item of Array.from(event.clipboardData?.items ?? [])) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) files.push(file)
  }
  if (files.length > 0) return files
  return Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'))
}

function readPixels(image: HTMLImageElement, width: number, height: number): Uint8ClampedArray | null {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, width, height)
  try {
    return ctx.getImageData(0, 0, width, height).data
  } catch {
    return null
  }
}

function buildHighlight(mask: Uint8Array, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const image = ctx.createImageData(width, height)
  const data = image.data
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    if (!mask[i]) continue
    data[p] = 255
    data[p + 1] = 46
    data[p + 2] = 99
    data[p + 3] = 235
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

function recompute(): void {
  const a = sides.a
  const b = sides.b
  activeRegion = -1
  if (!a || !b || a.width !== b.width || a.height !== b.height) {
    analysis = null
    return
  }
  if (!pixelCache || pixelCache.a !== a || pixelCache.b !== b) {
    const scaled = diffScale(a.width, a.height)
    const pixelsA = readPixels(a.image, scaled.width, scaled.height)
    const pixelsB = readPixels(b.image, scaled.width, scaled.height)
    if (!pixelsA || !pixelsB) {
      pixelCache = null
      analysis = null
      showStatus('Image pixels could not be read.', 'error')
      return
    }
    pixelCache = {
      a,
      b,
      width: scaled.width,
      height: scaled.height,
      scale: scaled.scale,
      scalePercent: scaled.percent,
      pixelsA,
      pixelsB,
    }
  }
  const cache = pixelCache
  const raw = diffSummary({
    a: cache.pixelsA,
    b: cache.pixelsB,
    width: cache.width,
    height: cache.height,
    threshold,
  })
  // Regions are reported in original image coordinates even when the diff ran scaled.
  const scaleX = a.width / cache.width
  const scaleY = a.height / cache.height
  const regions = raw.regions.map((region) => ({
    x: region.x * scaleX,
    y: region.y * scaleY,
    width: region.width * scaleX,
    height: region.height * scaleY,
    changedPixels: region.changedPixels,
  }))
  analysis = {
    summary: { ...raw, regions },
    diffWidth: cache.width,
    diffHeight: cache.height,
    scalePercent: cache.scalePercent,
    highlight: buildHighlight(raw.mask ?? new Uint8Array(0), cache.width, cache.height),
  }
}

function setSide(slot: SlotKey, side: Side): void {
  sides[slot] = side
  sourceKind = 'manual'
  pixelCache = null
  zoomFit = true
  recompute()
  renderAll()
}

function clearSide(slot: SlotKey): void {
  loadSeq[slot]++
  sides[slot] = null
  pixelCache = null
  analysis = null
  activeRegion = -1
  zoomFit = true
  if (!sides.a && !sides.b) {
    pageUrl = ''
    sourceKind = 'manual'
  }
  renderAll()
}

function swapSides(): void {
  const a = sides.a
  const b = sides.b
  if (!a || !b) return
  sides.a = b
  sides.b = a
  pixelCache = null
  zoomFit = true
  recompute()
  renderAll()
  showStatus('A and B swapped.', 'ok')
}

async function loadFile(slot: SlotKey, file: File, source: 'upload' | 'paste'): Promise<void> {
  const invalid = imageFileError(file.type, file.size)
  if (invalid) {
    showStatus(invalid, 'error')
    return
  }
  const seq = ++loadSeq[slot]
  try {
    const dataUrl = await readFile(file)
    const image = await decodeImage(dataUrl)
    const dimensionError = imageDimensionError(image.naturalWidth, image.naturalHeight)
    if (dimensionError) throw new Error(dimensionError)
    if (seq !== loadSeq[slot]) return
    const filename = source === 'paste' ? pasteFilename() : file.name || 'image.png'
    setSide(slot, {
      dataUrl,
      filename,
      width: image.naturalWidth,
      height: image.naturalHeight,
      at: Date.now(),
      image,
      source,
    })
    showStatus(`Image ${slot.toUpperCase()} loaded.`, 'ok')
  } catch (error) {
    if (seq !== loadSeq[slot]) return
    showStatus(error instanceof Error ? error.message : String(error), 'error')
  }
}

function openPicker(slot: SlotKey): void {
  pendingSlot = slot
  ui.file.value = ''
  ui.file.click()
}

function setFocusedSlot(slot: SlotKey | null): void {
  focusedSlot = slot
  ui.slotA.classList.toggle('is-focused', slot === 'a')
  ui.slotB.classList.toggle('is-focused', slot === 'b')
}

function renderHeader(): void {
  const a = sides.a
  const b = sides.b
  const dimsDiffer = Boolean(a && b && (a.width !== b.width || a.height !== b.height))
  ui.copyReport.disabled = !(a && b && (analysis || dimsDiffer))
  ui.download.disabled = !(a || b)
  ui.swap.disabled = !(a && b)
  const subtitle =
    a && b
      ? `${a.filename} vs ${b.filename}`
      : a
        ? a.filename
        : b
          ? b.filename
          : 'Figma design / before vs staging / after'
  ui.subtitle.textContent = subtitle
  ui.subtitle.title = subtitle
  document.title = a && b ? `Visual Compare - ${a.filename} vs ${b.filename}` : 'Visual Compare - MEA Toolkit'
}

function renderSlots(): void {
  const entries: Array<[SlotKey, Side | null]> = [
    ['a', sides.a],
    ['b', sides.b],
  ]
  for (const [key, side] of entries) {
    const slot = key === 'a' ? ui.slotA : ui.slotB
    const thumb = key === 'a' ? ui.thumbA : ui.thumbB
    const file = key === 'a' ? ui.fileA : ui.fileB
    const info = key === 'a' ? ui.infoA : ui.infoB
    const pick = key === 'a' ? ui.pickA : ui.pickB
    const clear = key === 'a' ? ui.clearA : ui.clearB
    slot.classList.toggle('has-image', Boolean(side))
    if (side) {
      let img = thumb.querySelector('img')
      if (!img) {
        thumb.replaceChildren()
        img = document.createElement('img')
        img.alt = `Preview of image ${key.toUpperCase()}`
        thumb.append(img)
      }
      if (img.getAttribute('src') !== side.dataUrl) img.src = side.dataUrl
      file.textContent = side.filename
      file.title = side.filename
      info.textContent = `${side.width}×${side.height} · ${imageTypeLabel(side.dataUrl)} · ${formatDateTimeId(side.at)}`
      pick.textContent = 'Replace'
      clear.hidden = false
    } else {
      thumb.innerHTML = PLACEHOLDER_SVG
      file.textContent = 'No image yet'
      file.removeAttribute('title')
      info.textContent = 'Click or press Ctrl+V to paste'
      pick.textContent = 'Choose'
      clear.hidden = true
    }
  }
}

function renderToolbar(): void {
  for (const button of ui.modeButtons) {
    const active = button.dataset.mode === mode
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  const hasImages = Boolean(sides.a || sides.b)
  ui.zoomOut.disabled = !hasImages
  ui.zoomIn.disabled = !hasImages
  ui.zoomFit.disabled = !hasImages
  ui.zoom100.disabled = !hasImages
  ui.threshold.value = String(threshold)
  ui.thresholdValue.textContent = `${threshold}/255`
  if (mode === 'slider') {
    ui.ctxControl.hidden = false
    ui.ctxLabel.textContent = 'Position A'
    ui.ctxRange.value = String(splitPct)
    ui.ctxValue.textContent = `${splitPct}%`
  } else if (mode === 'onion') {
    ui.ctxControl.hidden = false
    ui.ctxLabel.textContent = 'Opacity B'
    ui.ctxRange.value = String(onionPct)
    ui.ctxValue.textContent = `${onionPct}%`
  } else {
    ui.ctxControl.hidden = true
  }
}

function baseSize(): { width: number; height: number } {
  const a = sides.a
  const b = sides.b
  if (mode === 'side' && a && b) {
    return { width: a.width + SIDE_GAP + b.width, height: Math.max(a.height, b.height) }
  }
  if (a && b) return { width: Math.max(a.width, b.width), height: Math.max(a.height, b.height) }
  const only = a ?? b
  return { width: only?.width ?? 0, height: only?.height ?? 0 }
}

function currentZoom(): number {
  if (!stageEls) return 1
  if (!zoomFit) return clampZoom(zoomUser)
  const { base } = stageEls
  // offsetWidth/Height ignore scrollbars, so Fit stays stable while zooming out of a scrolled view.
  const width = ui.stageScroll.offsetWidth
  const height = ui.stageScroll.offsetHeight
  if (width <= 0 || height <= 0) return 1
  return fitZoom({ width: base.width, height: base.height }, width, height, 28)
}

function applyZoom(): void {
  if (!stageEls) return
  const { sizer, inner, base } = stageEls
  const zoom = currentZoom()
  sizer.style.width = `${base.width * zoom}px`
  sizer.style.height = `${base.height * zoom}px`
  inner.style.transform = `scale(${zoom})`
  inner.style.setProperty('--inv-zoom', String(1 / zoom))
  ui.zoomValue.textContent = `${Math.round(zoom * 100)}%`
  ui.zoomFit.setAttribute('aria-pressed', String(zoomFit))
  ui.zoom100.setAttribute('aria-pressed', String(!zoomFit && Math.abs(zoom - 1) < 0.001))
}

function layerImg(side: Side, className: string): HTMLImageElement {
  const img = document.createElement('img')
  img.className = className
  img.src = side.dataUrl
  img.alt = side.filename
  img.draggable = false
  img.style.width = `${side.width}px`
  img.style.height = `${side.height}px`
  return img
}

function regionBoxes(regions: DiffRegion[], fullWidth: number, fullHeight: number): HTMLElement[] {
  return regions.map((region, index) => {
    const box = h('div', `region-box${index === activeRegion ? ' active' : ''}`)
    box.style.left = `${(region.x / fullWidth) * 100}%`
    box.style.top = `${(region.y / fullHeight) * 100}%`
    box.style.width = `${(region.width / fullWidth) * 100}%`
    box.style.height = `${(region.height / fullHeight) * 100}%`
    box.append(h('span', 'region-badge', String(index + 1)))
    return box
  })
}

function applySplit(): void {
  if (stageEls?.sliderTop) stageEls.sliderTop.style.clipPath = `inset(0 ${100 - splitPct}% 0 0)`
  if (stageEls?.sliderDivider) stageEls.sliderDivider.style.left = `${splitPct}%`
  if (mode === 'slider') {
    ui.chipMode.textContent = `Slider ${splitPct}%`
    ui.ctxRange.value = String(splitPct)
    ui.ctxValue.textContent = `${splitPct}%`
  }
}

function applyOnion(): void {
  if (stageEls?.onionTop && sides.a) stageEls.onionTop.style.opacity = String(onionPct / 100)
  if (mode === 'onion') {
    ui.chipMode.textContent = `Opacity B ${onionPct}%`
    ui.ctxRange.value = String(onionPct)
    ui.ctxValue.textContent = `${onionPct}%`
  }
}

function bindSlider(frame: HTMLElement): void {
  let dragging = false
  const update = (clientX: number): void => {
    const rect = frame.getBoundingClientRect()
    if (rect.width <= 0) return
    const pct = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100))
    splitPct = Math.round(pct)
    applySplit()
  }
  frame.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    dragging = true
    try {
      frame.setPointerCapture(event.pointerId)
    } catch {
      // pointer capture is best-effort
    }
    update(event.clientX)
    event.preventDefault()
  })
  frame.addEventListener('pointermove', (event) => {
    if (dragging) update(event.clientX)
  })
  const end = (event: PointerEvent): void => {
    dragging = false
    try {
      frame.releasePointerCapture(event.pointerId)
    } catch {
      // already released
    }
  }
  frame.addEventListener('pointerup', end)
  frame.addEventListener('pointercancel', end)
}

function renderStage(): void {
  const a = sides.a
  const b = sides.b
  const hasAny = Boolean(a || b)
  const prevScroll = { left: ui.stageScroll.scrollLeft, top: ui.stageScroll.scrollTop }
  ui.stageEmpty.hidden = hasAny
  ui.stageChips.hidden = !hasAny
  ui.stageScroll.hidden = !hasAny
  ui.stageLegend.hidden = true
  noticeEl?.remove()
  noticeEl = null
  ui.stageScroll.replaceChildren()
  stageEls = null
  if (!hasAny) {
    ui.zoomValue.textContent = '100%'
    return
  }
  ui.chipA.hidden = !a
  ui.chipB.hidden = !b
  ui.chipMode.hidden = mode === 'side'
  ui.chipMode.textContent =
    mode === 'slider'
      ? `Slider ${splitPct}%`
      : mode === 'onion'
        ? `Opacity B ${onionPct}%`
        : `Diff · threshold ${threshold}/255`
  const scaled = Boolean(analysis && analysis.scalePercent < 100)
  ui.chipScale.hidden = !(mode === 'diff' && scaled)
  if (analysis && mode === 'diff') ui.chipScale.textContent = `Diff scale ${analysis.scalePercent}%`

  const diffAvailable = Boolean(analysis && a && b)
  if (mode === 'diff' && diffAvailable && analysis) {
    ui.stageLegend.hidden = false
    ui.legendChanged.textContent = `Changed pixels (${formatCountId(analysis.summary.changedPixels)})`
    ui.legendSame.textContent = `Same (${formatCountId(analysis.summary.totalPixels - analysis.summary.changedPixels)})`
  }

  const base = baseSize()
  const sizer = h('div', 'stage-sizer')
  const inner = h('div', `stage-inner mode-${mode}`)
  inner.style.width = `${base.width}px`
  inner.style.height = `${base.height}px`
  const els: StageEls = { sizer, inner, base }
  const equalDims = Boolean(a && b && a.width === b.width && a.height === b.height)
  const regions = analysis && equalDims ? analysis.summary.regions : []

  if (mode === 'side') {
    const wrap = h('div', 'view-side')
    for (const [key, side] of [
      ['a', a],
      ['b', b],
    ] as const) {
      if (!side) continue
      const pane = h('div', `side-pane pane-${key}`)
      pane.style.width = `${side.width}px`
      pane.style.height = `${side.height}px`
      const img = document.createElement('img')
      img.src = side.dataUrl
      img.alt = `${key.toUpperCase()} — ${side.filename}`
      img.draggable = false
      pane.append(img)
      if (regions.length) pane.append(...regionBoxes(regions, a!.width, a!.height))
      wrap.append(pane)
    }
    inner.append(wrap)
  } else if (mode === 'slider') {
    const frame = h('div', 'view-single view-slider')
    frame.style.width = `${base.width}px`
    frame.style.height = `${base.height}px`
    const baseSide = b ?? a
    if (baseSide) frame.append(layerImg(baseSide, 'layer'))
    if (a && b) {
      const top = layerImg(a, 'layer layer-a')
      top.style.clipPath = `inset(0 ${100 - splitPct}% 0 0)`
      frame.append(top)
      els.sliderTop = top
      if (regions.length) frame.append(...regionBoxes(regions, base.width, base.height))
      const divider = h('div', 'slider-divider')
      divider.style.left = `${splitPct}%`
      divider.append(h('span', 'slider-handle', '⇄'))
      frame.append(divider)
      els.sliderDivider = divider
      bindSlider(frame)
    }
    inner.append(frame)
  } else if (mode === 'onion') {
    const frame = h('div', 'view-single view-onion')
    frame.style.width = `${base.width}px`
    frame.style.height = `${base.height}px`
    if (a) frame.append(layerImg(a, 'layer'))
    if (b) {
      const top = layerImg(b, 'layer layer-b')
      if (a) top.style.opacity = String(onionPct / 100)
      frame.append(top)
      els.onionTop = top
    }
    if (regions.length) frame.append(...regionBoxes(regions, base.width, base.height))
    inner.append(frame)
  } else {
    const frame = h('div', 'view-single view-diff')
    frame.style.width = `${base.width}px`
    frame.style.height = `${base.height}px`
    if (diffAvailable && analysis && b) {
      frame.append(layerImg(b, 'layer layer-dim'))
      const highlight = analysis.highlight
      highlight.className = 'layer layer-highlight'
      highlight.style.width = `${base.width}px`
      highlight.style.height = `${base.height}px`
      frame.append(highlight)
      if (regions.length) frame.append(...regionBoxes(regions, base.width, base.height))
    } else {
      const fallback = b ?? a
      if (fallback) frame.append(layerImg(fallback, 'layer'))
      const notice = h('div', 'stage-notice')
      notice.textContent =
        !a || !b
          ? `Both images A and B are required for pixel diff. Add image ${!a ? 'A' : 'B'}.`
          : `Pixel diff disabled: image sizes differ (A ${a.width}×${a.height}, B ${b.width}×${b.height}). Side-by-Side, Slider, and Onion modes still work.`
      noticeEl = notice
      ui.stageWrap.append(notice)
    }
    inner.append(frame)
  }

  sizer.append(inner)
  ui.stageScroll.append(sizer)
  stageEls = els
  applyZoom()
  ui.stageScroll.scrollLeft = prevScroll.left
  ui.stageScroll.scrollTop = prevScroll.top
}

function focusRegion(index: number): void {
  const region = analysis?.summary.regions[index]
  if (!region || !stageEls) return
  activeRegion = index
  const availW = Math.max(1, ui.stageScroll.clientWidth)
  const availH = Math.max(1, ui.stageScroll.clientHeight)
  const rw = Math.max(1, region.width)
  const rh = Math.max(1, region.height)
  const zoom = clampZoom(Math.min((availW * 0.65) / rw, (availH * 0.65) / rh))
  zoomFit = false
  zoomUser = zoom
  renderStage()
  renderResult()
  requestAnimationFrame(() => {
    const box = ui.stageScroll.querySelector('.region-box.active')
    if (!box) return
    const view = ui.stageScroll.getBoundingClientRect()
    const rect = box.getBoundingClientRect()
    // Center by rendered delta so container padding, auto margins, and scrollbars are included.
    ui.stageScroll.scrollLeft += rect.left + rect.width / 2 - (view.left + view.width / 2)
    ui.stageScroll.scrollTop += rect.top + rect.height / 2 - (view.top + view.height / 2)
  })
}

function renderResult(): void {
  const a = sides.a
  const b = sides.b
  const summary = analysis?.summary ?? null
  const setPill = (text: string, verdict: string): void => {
    ui.verdictPill.textContent = text
    ui.verdictPill.dataset.verdict = verdict
  }
  ui.regionList.replaceChildren()
  ui.regionFoot.hidden = true
  ui.regionFoot.textContent = ''
  ui.resultNote.hidden = true
  ui.resultNote.textContent = ''
  ui.infoDims.textContent = `A ${a ? `${a.width}×${a.height}` : '—'} · B ${b ? `${b.width}×${b.height}` : '—'}`
  ui.infoSource.textContent = sourceKind === 'handoff' ? 'Evidence tray (last 2 shots)' : 'Upload / paste'
  ui.infoPageRow.hidden = !pageUrl
  ui.infoPage.textContent = pageUrl
  ui.infoPage.title = pageUrl
  ui.statThreshold.textContent = `threshold ${threshold}/255`

  if (!a || !b) {
    setPill(a || b ? 'Waiting' : 'No images', 'empty')
    ui.matchValue.textContent = '—'
    ui.matchUnit.hidden = false
    ui.barFill.style.width = '0%'
    ui.statChanged.textContent = 'Changed —'
    ui.statPixels.textContent = '— px'
    ui.resultNote.hidden = false
    ui.resultNote.textContent =
      a || b
        ? `Add image ${a ? 'B (Staging / After)' : 'A (Figma Design / Before)'} to compare.`
        : 'Choose images A and B to start comparing.'
    ui.regionTitle.textContent = 'Changed Regions'
    ui.regionEmpty.hidden = false
    ui.regionEmpty.textContent = a || b ? 'Waiting for both images.' : 'No results yet.'
    return
  }

  if (!summary) {
    const dimsDiffer = a.width !== b.width || a.height !== b.height
    setPill(dimsDiffer ? `● ${verdictLabel('UKURAN_BERBEDA')}` : '● FAILED', 'mismatch')
    ui.matchValue.textContent = '—'
    ui.matchUnit.hidden = true
    ui.barFill.style.width = '0%'
    ui.statChanged.textContent = dimsDiffer ? 'Pixel diff disabled' : 'Diff unavailable'
    ui.statPixels.textContent = '— px'
    ui.resultNote.hidden = false
    ui.resultNote.textContent = dimsDiffer
      ? `Image sizes differ (A ${a.width}×${a.height}, B ${b.width}×${b.height}). Pixel diff was not computed; Side-by-Side, Slider, and Onion modes are still available.`
      : 'Image pixels could not be read for diff.'
    ui.regionTitle.textContent = 'Changed Regions'
    ui.regionEmpty.hidden = false
    ui.regionEmpty.textContent = dimsDiffer ? 'Not available for different image sizes.' : 'Diff unavailable.'
    return
  }

  const verdict = summary.verdict
  setPill(
    `● ${verdictLabel(verdict)}`,
    verdict === 'IDENTIK' ? 'identik' : verdict === 'MIRIP' ? 'mirip' : 'berbeda',
  )
  ui.matchValue.textContent = formatPercentId(summary.matchRatio)
  ui.matchUnit.hidden = false
  ui.barFill.style.width = `${(summary.changedRatio ?? 0) * 100}%`
  ui.statChanged.textContent = `Changed ${formatPercentId(summary.changedRatio)}`
  ui.statPixels.textContent = `${formatCountId(summary.changedPixels)} px`
  if (analysis && analysis.scalePercent < 100) {
    ui.resultNote.hidden = false
    ui.resultNote.textContent = `Diff computed at ${analysis.scalePercent}% scale (${formatCountId(analysis.diffWidth)}×${formatCountId(analysis.diffHeight)} px).`
  }
  const regions = summary.regions
  ui.regionTitle.textContent = `Changed Regions (${regions.length})`
  if (regions.length === 0) {
    ui.regionEmpty.hidden = false
    ui.regionEmpty.textContent =
      summary.changedPixels === 0
        ? 'No changed regions.'
        : 'No significant regions (all changed pixels are scattered in regions <0.02%).'
    return
  }
  ui.regionEmpty.hidden = true
  regions.forEach((region, index) => {
    const item = h('button', `region-item${index === activeRegion ? ' active' : ''}`)
    item.type = 'button'
    item.title = `Focus on region ${index + 1}`
    const num = h('span', 'region-num', String(index + 1))
    const body = h('span', 'region-body')
    body.append(
      h(
        'span',
        'region-coord',
        `(${Math.round(region.x)}, ${Math.round(region.y)}) · ${Math.round(region.width)}×${Math.round(region.height)} px`,
      ),
      h(
        'span',
        'region-sub',
        `${formatCountId(region.changedPixels)} px changed · ${formatPercentId(region.changedPixels / Math.max(1, summary.changedPixels), 1)}`,
      ),
    )
    item.append(num, body, h('span', 'region-action', 'View'))
    item.addEventListener('click', () => focusRegion(index))
    ui.regionList.append(item)
  })
  const listed = regions.reduce((sum, region) => sum + region.changedPixels, 0)
  const rest = summary.changedPixels - listed
  if (rest > 0) {
    ui.regionFoot.hidden = false
    ui.regionFoot.textContent = `${formatCountId(rest)} changed px scattered outside the list (regions <0.02% or beyond the top 5).`
  }
}

function renderAll(): void {
  renderHeader()
  renderSlots()
  renderToolbar()
  renderStage()
  renderResult()
  motion?.playDealIn()
}

function exportBase(name: string | undefined, fallback: string): string {
  const base = (name ?? fallback).replace(/\.[^.]*$/, '')
  return base.length <= 40 ? base : `${base.slice(0, 20)}-${base.slice(-19)}`
}

function exportFilename(): string {
  const baseA = exportBase(sides.a?.filename, 'a')
  const baseB = exportBase(sides.b?.filename, 'b')
  return pngFilename(`visual-diff-${baseA}-vs-${baseB}`, 'visual-diff')
}

function buildReportMarkdown(): string {
  const a = sides.a
  const b = sides.b
  if (!a || !b) return ''
  const dimsDiffer = a.width !== b.width || a.height !== b.height
  if (!analysis && !dimsDiffer) return ''
  const summary: DiffSummary = analysis?.summary ?? {
    verdict: 'UKURAN_BERBEDA',
    matchRatio: null,
    changedRatio: null,
    changedPixels: 0,
    totalPixels: 0,
    threshold,
    regions: [],
  }
  return buildDiffMarkdown({
    pageUrl,
    a: { filename: a.filename, width: a.width, height: a.height, at: a.at },
    b: { filename: b.filename, width: b.width, height: b.height, at: b.at },
    threshold,
    summary,
    comparedPixels: analysis ? analysis.diffWidth * analysis.diffHeight : undefined,
    scalePercent: analysis?.scalePercent,
    notes: ui.notes.value,
    attachment: exportFilename(),
  })
}

async function copyReport(): Promise<void> {
  const markdown = buildReportMarkdown()
  if (!markdown) return
  try {
    await navigator.clipboard.writeText(markdown)
    showStatus('Report Markdown copied to clipboard.', 'ok')
  } catch {
    showStatus('Failed to copy report.', 'error')
  }
}

function drawRegions(
  ctx: CanvasRenderingContext2D,
  regions: DiffRegion[],
  offsetX: number,
  offsetY: number,
  fullWidth: number,
): void {
  const scale = Math.max(1, fullWidth / 900)
  const lineWidth = Math.max(2, Math.round(2 * scale))
  const dash = Math.max(6, Math.round(8 * scale))
  const radius = Math.max(4, Math.round(6 * scale))
  const badgeRadius = Math.max(9, Math.round(11 * scale))
  ctx.save()
  for (let index = 0; index < regions.length; index++) {
    const region = regions[index]!
    const x = offsetX + region.x
    const y = offsetY + region.y
    ctx.lineWidth = lineWidth
    ctx.strokeStyle = DIFF_BOX
    ctx.setLineDash([dash, Math.round(dash * 0.75)])
    ctx.beginPath()
    ctx.roundRect(x, y, region.width, region.height, radius)
    ctx.stroke()
    ctx.setLineDash([])
    const bx = Math.max(offsetX + badgeRadius, x)
    const by = Math.max(offsetY + badgeRadius, y)
    ctx.beginPath()
    ctx.arc(bx, by, badgeRadius, 0, Math.PI * 2)
    ctx.fillStyle = DIFF_BOX
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, lineWidth * 0.75)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 ${Math.round(badgeRadius * 1.15)}px Inter, system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(index + 1), bx, by + 0.5)
  }
  ctx.restore()
}

function composeExportCanvas(): HTMLCanvasElement | null {
  const a = sides.a
  const b = sides.b
  if (!a && !b) return null
  if (mode === 'side' && a && b) {
    const layout = shotLayout([
      { width: a.width, height: a.height },
      { width: b.width, height: b.height },
    ])
    const canvas = document.createElement('canvas')
    canvas.width = layout.width
    canvas.height = layout.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    if (layout.background) {
      ctx.fillStyle = layout.background
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    const pa = layout.placements[0]!
    const pb = layout.placements[1]!
    ctx.drawImage(a.image, pa.x, pa.y, pa.width, pa.height)
    ctx.drawImage(b.image, pb.x, pb.y, pb.width, pb.height)
    if (analysis && a.width === b.width && a.height === b.height) {
      drawRegions(ctx, analysis.summary.regions, pa.x, pa.y, a.width)
      drawRegions(ctx, analysis.summary.regions, pb.x, pb.y, a.width)
    }
    return canvas
  }
  const width = Math.max(a?.width ?? 0, b?.width ?? 0)
  const height = Math.max(a?.height ?? 0, b?.height ?? 0)
  if (width <= 0 || height <= 0) return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  if (mode === 'diff' && analysis && a && b) {
    ctx.fillStyle = '#0b0f18'
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.filter = 'grayscale(1) brightness(0.42) contrast(1.05)'
    ctx.drawImage(b.image, 0, 0, b.width, b.height)
    ctx.restore()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(analysis.highlight, 0, 0, width, height)
    drawRegions(ctx, analysis.summary.regions, 0, 0, width)
    return canvas
  }
  if (mode === 'slider' && a && b) {
    ctx.drawImage(b.image, 0, 0, b.width, b.height)
    const splitX = (width * splitPct) / 100
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, splitX, height)
    ctx.clip()
    ctx.drawImage(a.image, 0, 0, a.width, a.height)
    ctx.restore()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(Math.round(splitX) - 1, 0, 2, height)
    if (analysis) drawRegions(ctx, analysis.summary.regions, 0, 0, width)
    return canvas
  }
  if (mode === 'onion' && a && b) {
    ctx.drawImage(a.image, 0, 0, a.width, a.height)
    ctx.globalAlpha = onionPct / 100
    ctx.drawImage(b.image, 0, 0, b.width, b.height)
    ctx.globalAlpha = 1
    if (analysis) drawRegions(ctx, analysis.summary.regions, 0, 0, width)
    return canvas
  }
  const only = b ?? a
  if (only) ctx.drawImage(only.image, 0, 0, only.width, only.height)
  return canvas
}

async function downloadPng(): Promise<void> {
  const canvas = composeExportCanvas()
  if (!canvas) {
    showStatus('No image to download.', 'error')
    return
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) {
    showStatus('Failed to create PNG.', 'error')
    return
  }
  const filename = exportFilename()
  const url = URL.createObjectURL(blob)
  try {
    await browser.downloads.download({ url, filename, saveAs: false })
    showStatus(`Downloading ${filename}.`, 'ok')
  } catch {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    showStatus(`Downloading ${filename}.`, 'ok')
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

function validHandoffSide(value: unknown): DiffHandoffSide | null {
  if (!value || typeof value !== 'object') return null
  const side = value as Partial<DiffHandoffSide>
  if (typeof side.dataUrl !== 'string' || !/^data:image\//i.test(side.dataUrl)) return null
  return {
    dataUrl: side.dataUrl,
    filename: typeof side.filename === 'string' && side.filename ? side.filename : 'screenshot.png',
    width: typeof side.width === 'number' ? side.width : 0,
    height: typeof side.height === 'number' ? side.height : 0,
    at: typeof side.at === 'number' ? side.at : Date.now(),
  }
}

async function decodeSide(stored: DiffHandoffSide, source: Side['source']): Promise<Side> {
  const image = await decodeImage(stored.dataUrl)
  const dimensionError = imageDimensionError(image.naturalWidth, image.naturalHeight)
  if (dimensionError) throw new Error(dimensionError)
  return {
    dataUrl: stored.dataUrl,
    filename: stored.filename,
    width: image.naturalWidth,
    height: image.naturalHeight,
    at: stored.at,
    image,
    source,
  }
}

async function loadHandoff(): Promise<void> {
  let stored: DiffHandoff | undefined
  let hadKey = false
  try {
    const bag = await browser.storage.local.get(DIFF_HANDOFF_KEY)
    hadKey = DIFF_HANDOFF_KEY in bag
    stored = bag[DIFF_HANDOFF_KEY] as DiffHandoff | undefined
  } catch {
    return
  }
  try {
    if (!stored || typeof stored !== 'object') return
    const aStored = validHandoffSide(stored.a)
    const bStored = validHandoffSide(stored.b)
    const results = await Promise.allSettled([
      aStored ? decodeSide(aStored, 'handoff') : Promise.reject(new Error('missing')),
      bStored ? decodeSide(bStored, 'handoff') : Promise.reject(new Error('missing')),
    ])
    const a = results[0].status === 'fulfilled' ? results[0].value : null
    const b = results[1].status === 'fulfilled' ? results[1].value : null
    if (a) sides.a = a
    if (b) sides.b = b
    if (a || b) {
      pageUrl = typeof stored.pageUrl === 'string' ? stored.pageUrl : ''
      sourceKind = 'handoff'
      zoomFit = true
      recompute()
      renderAll()
      if (!a || !b) showStatus('One of the handoff images failed to load.', 'error')
      else showStatus('Last 2 screenshots loaded from the side panel.', 'ok')
    } else {
      showStatus('Failed to load handoff images.', 'error')
    }
  } finally {
    if (hadKey) {
      try {
        await browser.storage.local.remove(DIFF_HANDOFF_KEY)
      } catch {
        // storage cleanup is best-effort
      }
    }
  }
}

// Wiring

for (const button of ui.modeButtons) {
  button.addEventListener('click', () => {
    const next = button.dataset.mode as ViewMode | undefined
    if (!next || next === mode) return
    mode = next
    activeRegion = -1
    zoomFit = true
    renderAll()
  })
}

ui.ctxRange.addEventListener('input', () => {
  const value = Math.min(100, Math.max(0, Number(ui.ctxRange.value) || 0))
  if (mode === 'slider') {
    splitPct = value
    applySplit()
  } else if (mode === 'onion') {
    onionPct = value
    applyOnion()
  }
})

ui.threshold.addEventListener('input', () => {
  threshold = Math.min(DIFF_THRESHOLD_MAX, Math.max(DIFF_THRESHOLD_MIN, Number(ui.threshold.value) || 0))
  ui.thresholdValue.textContent = `${threshold}/255`
  if (thresholdTimer !== null) window.clearTimeout(thresholdTimer)
  thresholdTimer = window.setTimeout(() => {
    thresholdTimer = null
    if (pixelCache) recompute()
    renderStage()
    renderResult()
  }, 80)
})

ui.zoomOut.addEventListener('click', () => {
  zoomFit = false
  zoomUser = nextZoom(currentZoom(), 'out', currentZoom())
  applyZoom()
})
ui.zoomIn.addEventListener('click', () => {
  zoomFit = false
  zoomUser = nextZoom(currentZoom(), 'in', currentZoom())
  applyZoom()
})
ui.zoomFit.addEventListener('click', () => {
  zoomFit = true
  applyZoom()
})
ui.zoom100.addEventListener('click', () => {
  zoomFit = false
  zoomUser = 1
  applyZoom()
})

ui.swap.addEventListener('click', swapSides)
ui.copyReport.addEventListener('click', () => void copyReport())
ui.download.addEventListener('click', () => void downloadPng())

const slotEntries: Array<[SlotKey, HTMLDivElement]> = [
  ['a', ui.slotA],
  ['b', ui.slotB],
]
for (const [key, slot] of slotEntries) {
  slot.addEventListener('focusin', () => setFocusedSlot(key))
  slot.addEventListener('focusout', (event) => {
    const next = event.relatedTarget as Node | null
    if (!next || !slot.contains(next)) {
      if (focusedSlot === key) setFocusedSlot(null)
    }
  })
  slot.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('button')) return
    slot.focus({ preventScroll: true })
  })
  slot.addEventListener('dblclick', (event) => {
    if ((event.target as HTMLElement).closest('button')) return
    openPicker(key)
  })
  slot.addEventListener('keydown', (event) => {
    if (event.target !== slot) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPicker(key)
    }
  })
}

ui.pickA.addEventListener('click', () => openPicker('a'))
ui.pickB.addEventListener('click', () => openPicker('b'))
ui.clearA.addEventListener('click', () => clearSide('a'))
ui.clearB.addEventListener('click', () => clearSide('b'))
ui.emptyPickA.addEventListener('click', () => openPicker('a'))
ui.emptyPickB.addEventListener('click', () => openPicker('b'))

ui.file.addEventListener('change', () => {
  const file = ui.file.files?.[0]
  ui.file.value = ''
  if (file) void loadFile(pendingSlot, file, 'upload')
})

window.addEventListener('paste', (event) => {
  const target = event.target as HTMLElement | null
  if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return
  const files = clipboardImages(event)
  if (files.length === 0) return
  event.preventDefault()
  const slot: SlotKey = focusedSlot ?? (!sides.a ? 'a' : 'b')
  void loadFile(slot, files[0]!, 'paste')
})

const resizeObserver = new ResizeObserver(() => {
  if (zoomFit && stageEls) applyZoom()
})
resizeObserver.observe(ui.stageScroll)

motion = wireGlassMotion({
  root: document.body,
  cardSelector: '.slot, .card',
  tiltSelector: '.slot, .card',
  pulseSelector: 'button',
})
renderAll()
void loadHandoff()
