import { browser } from 'wxt/browser'
import { wireGlassMotion } from '../sidepanel/glass-motion'
import {
  arrowHead,
  boxBetween,
  distanceToSegment,
  pointNearBoxEdge,
  translatePoints,
  type Box,
} from '../../utils/annotate'
import {
  SHOT_EDIT_KEY,
  carryShotLayout,
  clampPlacement,
  cornerPoint,
  imageDimensionError,
  imageFileError,
  imageTypeLabel,
  pngFilename,
  resizePlacement,
  shotLayout,
  type ShotCorner,
  type ShotEditPayload,
  type ShotLayout,
  type ShotPlacement,
} from '../../utils/shot-edit'
import {
  clampPointInBox,
  clampShift,
  contrastInk,
  fitZoom,
  intersectBox,
  nextZoom,
  scaleBoxFromCorner,
  stepNumber,
} from '../../utils/editor-tools'

type ShotDrawTool = 'arrow' | 'line' | 'box' | 'redact' | 'text' | 'blur' | 'step'
type ShotTool = 'select' | 'crop' | ShotDrawTool
type ShotSource = {
  image: HTMLImageElement
  dataUrl: string
  filename: string
}
type ShotDragMark = {
  tool: 'arrow' | 'line' | 'box' | 'redact'
  color: string
  level: number
  size: number
  x1: number
  y1: number
  x2: number
  y2: number
}
type ShotBlurMark = {
  tool: 'blur'
  level: number
  size: number
  points: { x: number; y: number }[]
}
type ShotTextMark = {
  tool: 'text'
  color: string
  level: number
  size: number
  x: number
  y: number
  text: string
}
type ShotStepMark = {
  tool: 'step'
  color: string
  level: number
  size: number
  x: number
  y: number
}
type ShotMark = ShotDragMark | ShotBlurMark | ShotTextMark | ShotStepMark
type MarkEditSnapshot = { level: number; size: number; color: string | null }
type MarkPosition =
  | { tool: 'arrow' | 'line' | 'box' | 'redact'; x1: number; y1: number; x2: number; y2: number }
  | { tool: 'text'; x: number; y: number }
  | { tool: 'blur'; points: { x: number; y: number }[] }
  | { tool: 'step'; x: number; y: number }
type EditHistoryAction = {
  type: 'edit'
  mark: ShotMark
  before: MarkEditSnapshot
  after: MarkEditSnapshot
}
type MarkScaleSnapshot = { position: MarkPosition; level: number; size: number }
type HistoryAction =
  | { type: 'add'; mark: ShotMark }
  | EditHistoryAction
  | { type: 'move'; mark: ShotMark; before: MarkPosition; after: MarkPosition }
  | { type: 'scale'; mark: ShotMark; before: MarkScaleSnapshot; after: MarkScaleSnapshot }
  | { type: 'text'; mark: ShotTextMark; before: string; after: string }
  | {
      type: 'photo'
      placement: ShotPlacement
      before: { x: number; y: number }
      after: { x: number; y: number }
    }
  | { type: 'resize'; placement: ShotPlacement; before: ShotPlacement; after: ShotPlacement }
  | { type: 'crop'; before: Box | null; after: Box | null }
  | { type: 'remove'; mark: ShotMark; index: number }
type KeptHistoryAction = Extract<
  HistoryAction,
  { type: 'add' | 'edit' | 'move' | 'scale' | 'text' | 'remove' }
>
type ActiveEdit = { mark: ShotMark; control: 'size' | 'color'; action: EditHistoryAction }
type TextEdit = {
  mode: 'new' | 'edit'
  mark: ShotTextMark | null
  x: number
  y: number
  color: string
  level: number
  size: number
  beforeText: string
}
type MoveDrag = {
  mark: ShotMark
  pointerId: number
  startX: number
  startY: number
  before: MarkPosition
  moved: boolean
}
type MarkResizeDrag = {
  mark: ShotMark
  pointerId: number
  corner: ShotCorner
  startX: number
  startY: number
  before: MarkScaleSnapshot
  beforeExtent: Box
  moved: boolean
}
type PhotoDrag = {
  placement: ShotPlacement
  pointerId: number
  startX: number
  startY: number
  beforeX: number
  beforeY: number
  moved: boolean
}
type PhotoResizeDrag = {
  placement: ShotPlacement
  pointerId: number
  corner: ShotCorner
  startX: number
  startY: number
  before: ShotPlacement
  moved: boolean
}
type CropDrag = {
  pointerId: number
  start: { x: number; y: number }
  end: { x: number; y: number }
}
type PanDrag = {
  pointerId: number
  startX: number
  startY: number
  scrollLeft: number
  scrollTop: number
}
const PHOTO_CORNERS: ShotCorner[] = ['nw', 'ne', 'sw', 'se']
const FIT_PADDING = 20
const TOOL_SHORTCUTS: Record<string, ShotTool> = {
  a: 'arrow',
  l: 'line',
  b: 'box',
  t: 'text',
  r: 'redact',
  p: 'blur',
  n: 'step',
  v: 'select',
  c: 'crop',
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element #${id}`)
  return node as T
}

const ui = {
  empty: el<HTMLElement>('empty'),
  workspace: el<HTMLElement>('workspace'),
  filename: el<HTMLSpanElement>('filename'),
  meta: el<HTMLSpanElement>('meta'),
  status: el<HTMLParagraphElement>('status'),
  canvas: el<HTMLCanvasElement>('canvas'),
  stage: el<HTMLElement>('stage'),
  tools: el<HTMLElement>('tools'),
  textEditor: el<HTMLInputElement>('text-editor'),
  color: el<HTMLInputElement>('color'),
  size: el<HTMLInputElement>('size'),
  sizeValue: el<HTMLOutputElement>('size-value'),
  undo: el<HTMLButtonElement>('undo'),
  redo: el<HTMLButtonElement>('redo'),
  reset: el<HTMLButtonElement>('reset'),
  removeSelected: el<HTMLButtonElement>('remove-selected'),
  zoomOut: el<HTMLButtonElement>('zoom-out'),
  zoomIn: el<HTMLButtonElement>('zoom-in'),
  zoomFit: el<HTMLButtonElement>('zoom-fit'),
  zoom100: el<HTMLButtonElement>('zoom-100'),
  zoomValue: el<HTMLOutputElement>('zoom-value'),
  copy: el<HTMLButtonElement>('copy'),
  download: el<HTMLButtonElement>('download'),
  remove: el<HTMLButtonElement>('remove'),
  upload: el<HTMLButtonElement>('upload'),
  file: el<HTMLInputElement>('file'),
  emptyTitle: el<HTMLHeadingElement>('empty-title'),
  emptyText: el<HTMLParagraphElement>('empty-text'),
  emptyActions: el<HTMLElement>('empty-actions'),
  pickImage: el<HTMLButtonElement>('pick-image'),
  pasteHint: el<HTMLParagraphElement>('paste-hint'),
  contextMenu: el<HTMLElement>('context-menu'),
  contextCopy: el<HTMLButtonElement>('context-copy'),
  contextPaste: el<HTMLButtonElement>('context-paste'),
}

const glassMotion = wireGlassMotion({
  root: document.body,
  cardSelector: '.g-tile',
  tiltSelector: '.g-tile',
  pulseSelector: 'button',
  dealMs: 1500,
})

const standalone = new URLSearchParams(window.location.search).get('standalone') === '1'
let sources: ShotSource[] = []
let layout: ShotLayout | null = null
let frameFilename = ''
let blurCanvas: HTMLCanvasElement | null = null
let marks: ShotMark[] = []
let history: HistoryAction[] = []
let redoHistory: HistoryAction[] = []
let cropRect: Box | null = null
let cropDrag: CropDrag | null = null
let zoomMode: 'fit' | 'manual' = 'fit'
let zoomScale = 1
let panDrag: PanDrag | null = null
let spaceHeld = false
let activeEdit: ActiveEdit | null = null
let textEdit: TextEdit | null = null
let activeTool: ShotTool = 'arrow'
const toolSizes: Record<ShotDrawTool, number> = {
  arrow: 2,
  line: 2,
  box: 2,
  redact: 2,
  text: 4,
  blur: 5,
  step: 4,
}
let selectedMark: ShotMark | null = null
let selectedPhoto: ShotPlacement | null = null
let lastTextClick: { mark: ShotTextMark; time: number; x: number; y: number } | null = null
let drag: { mark: ShotDragMark | ShotBlurMark } | null = null
let moveDrag: MoveDrag | null = null
let markResize: MarkResizeDrag | null = null
let elementClipboard: ShotMark | null = null
let pasteCount = 0
let photoDrag: PhotoDrag | null = null
let photoResize: PhotoResizeDrag | null = null
let statusTimer: number | null = null
let loadGeneration = 0

function setStatus(message: string, tone: 'ok' | 'error' | '' = '', hideAfter = 0): void {
  ui.status.textContent = message
  ui.status.classList.toggle('ok', tone === 'ok')
  ui.status.classList.toggle('error', tone === 'error')
  ui.status.hidden = false
  if (statusTimer !== null) window.clearTimeout(statusTimer)
  statusTimer = hideAfter
    ? window.setTimeout(() => {
        ui.status.hidden = true
        statusTimer = null
      }, hideAfter)
    : null
}

function clearStatus(): void {
  if (statusTimer !== null) {
    window.clearTimeout(statusTimer)
    statusTimer = null
  }
  ui.status.hidden = true
}

function fullFrame(): Box {
  if (!layout) return { x: 0, y: 0, width: 0, height: 0 }
  return { x: 0, y: 0, width: layout.width, height: layout.height }
}

function activeView(): Box {
  return cropRect ?? fullFrame()
}

function sameBox(a: Box | null, b: Box | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function setCanvasBitmapSize(): void {
  const view = activeView()
  ui.canvas.width = Math.max(1, Math.round(view.width))
  ui.canvas.height = Math.max(1, Math.round(view.height))
}

function updateMeta(): void {
  if (!layout) return
  const view = activeView()
  const size = `${Math.round(view.width).toLocaleString('en-US')} × ${Math.round(view.height).toLocaleString('en-US')}`
  const first = sources[0]
  const detail =
    sources.length > 1 ? `${sources.length} images` : imageTypeLabel(first?.dataUrl ?? '')
  ui.meta.textContent = `${size} • ${detail}${cropRect ? ' • cropped' : ''}`
}

function fitScale(): number {
  if (!layout) return 1
  return fitZoom(activeView(), ui.stage.clientWidth, ui.stage.clientHeight, FIT_PADDING)
}

function currentZoom(): number {
  if (!layout) return 1
  return zoomMode === 'fit' ? fitScale() : zoomScale
}

function syncZoomControls(scale = currentZoom()): void {
  const hasLayout = !!layout
  ui.zoomOut.disabled = !hasLayout
  ui.zoomIn.disabled = !hasLayout
  ui.zoomFit.disabled = !hasLayout
  ui.zoom100.disabled = !hasLayout
  ui.zoomValue.textContent = hasLayout ? `${Math.round(scale * 100)}%` : '100%'
  const fitActive = zoomMode === 'fit'
  const actualActive = zoomMode === 'manual' && Math.abs(zoomScale - 1) < 0.001
  ui.zoomFit.setAttribute('aria-pressed', String(fitActive))
  ui.zoom100.setAttribute('aria-pressed', String(actualActive))
}

function applyZoom(): void {
  if (!layout) {
    syncZoomControls(1)
    return
  }
  const view = activeView()
  const sizeCanvas = (scale: number): void => {
    ui.canvas.style.width = `${Math.max(1, Math.round(view.width * scale))}px`
    ui.canvas.style.height = `${Math.max(1, Math.round(view.height * scale))}px`
  }
  let scale = currentZoom()
  sizeCanvas(scale)
  if (zoomMode === 'fit') {
    // Scrollbars can disappear after shrinking; measure once more so Fit fills the freed space.
    const remeasured = currentZoom()
    if (Math.abs(remeasured - scale) > 1e-6) {
      scale = remeasured
      sizeCanvas(scale)
    }
  }
  syncZoomControls(scale)
  syncTextEditor()
  draw()
}

function zoomBy(direction: 'in' | 'out'): void {
  if (!layout) return
  const current = currentZoom()
  const fit = fitScale()
  const next = nextZoom(current, direction, fit)
  if (direction === 'out' && next >= current - 1e-6) return
  zoomScale = next
  zoomMode = 'manual'
  applyZoom()
}

function zoomToFit(): void {
  if (!layout) return
  zoomMode = 'fit'
  ui.stage.scrollLeft = 0
  ui.stage.scrollTop = 0
  applyZoom()
}

function zoomToActual(): void {
  if (!layout) return
  zoomMode = 'manual'
  zoomScale = 1
  applyZoom()
}

function normalizeCropBox(
  start: { x: number; y: number },
  end: { x: number; y: number },
  bounds: Box,
): Box | null {
  const x1 = Math.round(Math.max(bounds.x, Math.min(start.x, end.x)))
  const y1 = Math.round(Math.max(bounds.y, Math.min(start.y, end.y)))
  const x2 = Math.round(Math.min(bounds.x + bounds.width, Math.max(start.x, end.x)))
  const y2 = Math.round(Math.min(bounds.y + bounds.height, Math.max(start.y, end.y)))
  if (x2 - x1 < 6 || y2 - y1 < 6) return null
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

function cancelCropDrag(): void {
  if (!cropDrag) return
  const pointerId = cropDrag.pointerId
  cropDrag = null
  if (ui.canvas.hasPointerCapture(pointerId)) ui.canvas.releasePointerCapture(pointerId)
}

function startPan(event: PointerEvent): void {
  if (!layout) return
  event.preventDefault()
  commitTextEdit()
  closeEdit()
  cancelDragWork()
  draw()
  ui.canvas.focus({ preventScroll: true })
  panDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    scrollLeft: ui.stage.scrollLeft,
    scrollTop: ui.stage.scrollTop,
  }
  ui.canvas.setPointerCapture(event.pointerId)
  ui.canvas.classList.add('is-panning')
}

function endPan(pointerId?: number, restore = false): void {
  if (!panDrag || (pointerId !== undefined && pointerId !== panDrag.pointerId)) return
  const current = panDrag
  panDrag = null
  if (restore) {
    ui.stage.scrollLeft = current.scrollLeft
    ui.stage.scrollTop = current.scrollTop
  }
  ui.canvas.classList.remove('is-panning')
  if (ui.canvas.hasPointerCapture(current.pointerId)) {
    ui.canvas.releasePointerCapture(current.pointerId)
  }
}

// A small copy of the composed frame is the source for the blur tool. Redrawing
// it back at full size gives a mosaic that cannot be reversed from the PNG.
function pixelCanvas(sourceList: ShotSource[], frameLayout: ShotLayout): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(frameLayout.width / 10))
  canvas.height = Math.max(1, Math.round(frameLayout.height / 10))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  if (frameLayout.background) {
    ctx.fillStyle = frameLayout.background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  const scaleX = canvas.width / frameLayout.width
  const scaleY = canvas.height / frameLayout.height
  for (let index = 0; index < sourceList.length; index++) {
    const source = sourceList[index]
    const place = frameLayout.placements[index]
    if (!source || !place) continue
    ctx.drawImage(
      source.image,
      place.x * scaleX,
      place.y * scaleY,
      place.width * scaleX,
      place.height * scaleY,
    )
  }
  return canvas
}

function toolSizePixels(tool: ShotDrawTool, rawLevel = toolSizes[tool]): number {
  const width = layout?.width ?? 1280
  const level = Math.min(10, Math.max(1, Math.round(rawLevel)))
  if (tool === 'text') {
    return Math.max(6 + level * 2, Math.round((width * level) / 110))
  }
  if (tool === 'blur') {
    return Math.max(level, Math.round((width * level) / 300))
  }
  if (tool === 'step') {
    return Math.max(20, Math.round((width * level) / 140))
  }
  return Math.max(level, Math.round((width * level) / 600))
}

function syncSizeControl(): void {
  let level = 2
  let tool: ShotDrawTool | undefined
  if (activeTool === 'select') {
    if (selectedMark) {
      level = selectedMark.level
      tool = selectedMark.tool
    }
  } else if (activeTool !== 'crop') {
    level = toolSizes[activeTool]
    tool = activeTool
    toolSizes[activeTool] = Math.min(10, Math.max(1, Math.round(level)))
  }
  level = Math.min(10, Math.max(1, Math.round(level)))
  ui.size.min = '1'
  ui.size.max = '10'
  ui.size.value = String(level)
  ui.sizeValue.textContent = String(level)
  const label = tool === 'blur' ? 'pixelate' : tool
  ui.size.setAttribute('aria-label', `${label ?? 'annotation'} size`)
}

function markUsesSizeControl(mark: ShotMark): mark is ShotBlurMark | ShotStepMark {
  return mark.tool === 'blur' || mark.tool === 'step'
}

function toolUsesSizeControl(tool: ShotTool): tool is 'blur' | 'step' {
  return tool === 'blur' || tool === 'step'
}

function markUsesHandles(mark: ShotMark): boolean {
  return (
    mark.tool === 'arrow' ||
    mark.tool === 'line' ||
    mark.tool === 'box' ||
    mark.tool === 'redact' ||
    mark.tool === 'text' ||
    mark.tool === 'step'
  )
}

function syncSelectionControls(): void {
  syncSizeControl()
  const selecting = activeTool === 'select'
  ui.removeSelected.disabled = !(selecting && selectedMark)
  ui.size.disabled = selecting
    ? !(selectedMark && markUsesSizeControl(selectedMark))
    : !toolUsesSizeControl(activeTool)
  ui.color.disabled =
    activeTool === 'blur' ||
    activeTool === 'crop' ||
    (selecting && (!selectedMark || selectedMark.tool === 'blur'))
  if (selecting && selectedMark && selectedMark.tool !== 'blur') {
    ui.color.value = selectedMark.color
  }
}

function resetToolSizes(): void {
  toolSizes.arrow = 2
  toolSizes.line = 2
  toolSizes.box = 2
  toolSizes.redact = 2
  toolSizes.text = 4
  toolSizes.blur = 5
  toolSizes.step = 4
  syncSelectionControls()
}

function snapshotMark(mark: ShotMark): MarkEditSnapshot {
  return {
    level: mark.level,
    size: mark.size,
    color: mark.tool === 'blur' ? null : mark.color,
  }
}

function recordHistory(action: HistoryAction): void {
  history.push(action)
  redoHistory = []
  ui.undo.disabled = false
  ui.redo.disabled = true
}

function applyEditSnapshot(mark: ShotMark, snapshot: MarkEditSnapshot): void {
  mark.level = snapshot.level
  mark.size = snapshot.size
  if (snapshot.color !== null && mark.tool !== 'blur') mark.color = snapshot.color
}

function sameEditSnapshot(a: MarkEditSnapshot, b: MarkEditSnapshot): boolean {
  return a.level === b.level && a.size === b.size && a.color === b.color
}

function closeEdit(): void {
  if (!activeEdit) return
  const action = activeEdit.action
  action.after = snapshotMark(action.mark)
  activeEdit = null
  if (!sameEditSnapshot(action.before, action.after)) recordHistory(action)
}

function beginEdit(mark: ShotMark, control: 'size' | 'color'): void {
  if (activeEdit && activeEdit.mark === mark && activeEdit.control === control) return
  closeEdit()
  const action: EditHistoryAction = {
    type: 'edit',
    mark,
    before: snapshotMark(mark),
    after: snapshotMark(mark),
  }
  activeEdit = { mark, control, action }
}

function snapshotPosition(mark: ShotMark): MarkPosition {
  if (mark.tool === 'blur') {
    return { tool: 'blur', points: mark.points.map((item) => ({ x: item.x, y: item.y })) }
  }
  if (mark.tool === 'text') return { tool: 'text', x: mark.x, y: mark.y }
  if (mark.tool === 'step') return { tool: 'step', x: mark.x, y: mark.y }
  return { tool: mark.tool, x1: mark.x1, y1: mark.y1, x2: mark.x2, y2: mark.y2 }
}

function samePosition(a: MarkPosition, b: MarkPosition): boolean {
  if (a.tool !== b.tool) return false
  if (a.tool === 'blur') {
    if (b.tool !== 'blur' || a.points.length !== b.points.length) return false
    return a.points.every((point, index) => {
      const other = b.points[index]
      return !!other && point.x === other.x && point.y === other.y
    })
  }
  if (a.tool === 'text' || a.tool === 'step') {
    if (b.tool !== a.tool) return false
    return a.x === b.x && a.y === b.y
  }
  if (b.tool !== 'arrow' && b.tool !== 'line' && b.tool !== 'box' && b.tool !== 'redact') {
    return false
  }
  return a.x1 === b.x1 && a.y1 === b.y1 && a.x2 === b.x2 && a.y2 === b.y2
}

function applyPosition(mark: ShotMark, before: MarkPosition, dx: number, dy: number): void {
  if (mark.tool === 'step') {
    if (before.tool !== 'step') return
    mark.x = before.x + dx
    mark.y = before.y + dy
    return
  }
  if (mark.tool === 'blur') {
    if (before.tool !== 'blur') return
    mark.points = translatePoints(before.points, dx, dy)
    return
  }
  if (mark.tool === 'text') {
    if (before.tool !== 'text') return
    mark.x = before.x + dx
    mark.y = before.y + dy
    return
  }
  if (
    before.tool !== 'arrow' &&
    before.tool !== 'line' &&
    before.tool !== 'box' &&
    before.tool !== 'redact'
  ) {
    return
  }
  if (before.tool !== mark.tool) return
  mark.x1 = before.x1 + dx
  mark.y1 = before.y1 + dy
  mark.x2 = before.x2 + dx
  mark.y2 = before.y2 + dy
}

function translateMarkPosition(position: MarkPosition, dx: number, dy: number): MarkPosition {
  if (position.tool === 'blur') {
    return { tool: 'blur', points: translatePoints(position.points, dx, dy) }
  }
  if (position.tool === 'text') return { tool: 'text', x: position.x + dx, y: position.y + dy }
  if (position.tool === 'step') return { tool: 'step', x: position.x + dx, y: position.y + dy }
  return {
    tool: position.tool,
    x1: position.x1 + dx,
    y1: position.y1 + dy,
    x2: position.x2 + dx,
    y2: position.y2 + dy,
  }
}

function snapshotMarkScale(mark: ShotMark): MarkScaleSnapshot {
  return { position: snapshotPosition(mark), level: mark.level, size: mark.size }
}

function sameMarkScale(a: MarkScaleSnapshot, b: MarkScaleSnapshot): boolean {
  return a.level === b.level && a.size === b.size && samePosition(a.position, b.position)
}

function applyMarkScale(mark: ShotMark, snapshot: MarkScaleSnapshot): void {
  mark.level = snapshot.level
  mark.size = snapshot.size
  applyPosition(mark, snapshot.position, 0, 0)
}

function scaleMarkPosition(
  mark: ShotMark,
  before: MarkScaleSnapshot,
  anchorX: number,
  anchorY: number,
  scale: number,
): void {
  if ((mark.tool === 'text' || mark.tool === 'step') && before.position.tool === mark.tool) {
    mark.x = anchorX + (before.position.x - anchorX) * scale
    mark.y = anchorY + (before.position.y - anchorY) * scale
    return
  }
  if (
    (mark.tool === 'arrow' || mark.tool === 'line' || mark.tool === 'box' || mark.tool === 'redact') &&
    before.position.tool === mark.tool
  ) {
    mark.x1 = anchorX + (before.position.x1 - anchorX) * scale
    mark.y1 = anchorY + (before.position.y1 - anchorY) * scale
    mark.x2 = anchorX + (before.position.x2 - anchorX) * scale
    mark.y2 = anchorY + (before.position.y2 - anchorY) * scale
  }
}

function applyMarkResize(resize: MarkResizeDrag, dx: number, dy: number): void {
  const { mark, before, beforeExtent, corner } = resize
  const zoom = Math.max(0.01, currentZoom())
  const minExtent = 8 / zoom
  const maxDimension = Math.max(beforeExtent.width, beforeExtent.height, 1)
  let minScale = Math.min(1, minExtent / maxDimension)
  const minTextSize = Math.min(before.size, toolSizePixels('text', 1))
  if (mark.tool === 'text') {
    minScale = Math.max(minScale, Math.min(1, minTextSize / Math.max(1, before.size)))
  } else if (mark.tool === 'step') {
    const minStepSize = Math.min(before.size, toolSizePixels('step', 1))
    minScale = Math.max(minScale, Math.min(1, minStepSize / Math.max(1, before.size)))
  }
  const { scale } = scaleBoxFromCorner(
    beforeExtent,
    corner,
    dx,
    dy,
    activeView(),
    minScale,
  )
  const anchorX =
    corner === 'ne' || corner === 'se' ? beforeExtent.x : beforeExtent.x + beforeExtent.width
  const anchorY =
    corner === 'sw' || corner === 'se' ? beforeExtent.y : beforeExtent.y + beforeExtent.height
  applyMarkScale(mark, before)
  scaleMarkPosition(mark, before, anchorX, anchorY, scale)
  mark.level = Math.min(10, Math.max(1, Math.round(before.level * scale)))
  const minStroke =
    mark.tool === 'text'
      ? minTextSize
      : Math.min(before.size, toolSizePixels(mark.tool, 1))
  mark.size = Math.max(minStroke, before.size * scale)
}

function cancelMarkResize(): void {
  if (!markResize) return
  const current = markResize
  markResize = null
  applyMarkScale(current.mark, current.before)
  syncSizeControl()
  if (ui.canvas.hasPointerCapture(current.pointerId)) {
    ui.canvas.releasePointerCapture(current.pointerId)
  }
}

function cancelMoveDrag(): void {
  if (!moveDrag) return
  if (moveDrag.moved) applyPosition(moveDrag.mark, moveDrag.before, 0, 0)
  const pointerId = moveDrag.pointerId
  moveDrag = null
  if (ui.canvas.hasPointerCapture(pointerId)) ui.canvas.releasePointerCapture(pointerId)
}

function cancelDragWork(): void {
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  cancelMarkResize()
  cancelCropDrag()
  endPan(undefined, true)
  drag = null
}

function cancelPhotoDrag(): void {
  if (!photoDrag) return
  const current = photoDrag
  photoDrag = null
  if (current.placement.x !== current.beforeX || current.placement.y !== current.beforeY) {
    current.placement.x = current.beforeX
    current.placement.y = current.beforeY
    if (layout) blurCanvas = pixelCanvas(sources, layout)
  }
  if (ui.canvas.hasPointerCapture(current.pointerId)) {
    ui.canvas.releasePointerCapture(current.pointerId)
  }
}

function samePlacement(a: ShotPlacement, b: ShotPlacement): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function cancelPhotoResize(): void {
  if (!photoResize) return
  const current = photoResize
  photoResize = null
  if (!samePlacement(current.placement, current.before)) {
    current.placement.x = current.before.x
    current.placement.y = current.before.y
    current.placement.width = current.before.width
    current.placement.height = current.before.height
    if (layout) blurCanvas = pixelCanvas(sources, layout)
  }
  if (ui.canvas.hasPointerCapture(current.pointerId)) {
    ui.canvas.releasePointerCapture(current.pointerId)
  }
}

function addBrushCircle(path: Path2D, x: number, y: number, radius: number): void {
  path.moveTo(x + radius, y)
  path.arc(x, y, radius, 0, Math.PI * 2)
}

function blurBrushPath(mark: ShotBlurMark): Path2D {
  const path = new Path2D()
  const first = mark.points[0]
  if (!first) return path
  const radius = Math.max(1, mark.size / 2)
  const step = Math.max(1, radius / 2)
  addBrushCircle(path, first.x, first.y, radius)
  let previous = first
  for (let index = 1; index < mark.points.length; index++) {
    const next = mark.points[index]
    if (!next) continue
    const distance = Math.hypot(next.x - previous.x, next.y - previous.y)
    const count = Math.max(1, Math.ceil(distance / step))
    for (let sample = 1; sample <= count; sample++) {
      const t = sample / count
      addBrushCircle(
        path,
        previous.x + (next.x - previous.x) * t,
        previous.y + (next.y - previous.y) * t,
        radius,
      )
    }
    previous = next
  }
  return path
}

function paintMark(ctx: CanvasRenderingContext2D, mark: ShotMark): void {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (mark.tool === 'text') {
    ctx.fillStyle = mark.color
    ctx.font = `600 ${mark.size}px Inter, system-ui, sans-serif`
    ctx.textBaseline = 'top'
    ctx.lineWidth = Math.max(2, mark.size / 7)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
    ctx.strokeText(mark.text, mark.x, mark.y)
    ctx.fillText(mark.text, mark.x, mark.y)
    ctx.restore()
    return
  }

  if (mark.tool === 'blur') {
    if (!blurCanvas || mark.points.length === 0) {
      ctx.restore()
      return
    }
    if (!layout) {
      ctx.restore()
      return
    }
    ctx.clip(blurBrushPath(mark))
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(blurCanvas, 0, 0, layout.width, layout.height)
    ctx.restore()
    return
  }

  if (mark.tool === 'redact') {
    const box = boxBetween(mark.x1, mark.y1, mark.x2, mark.y2)
    ctx.fillStyle = mark.color
    ctx.fillRect(box.x, box.y, box.width, box.height)
    ctx.restore()
    return
  }

  if (mark.tool === 'step') {
    const radius = Math.max(1, mark.size / 2)
    const ink = contrastInk(mark.color)
    const border = Math.max(2, mark.size * 0.1)
    ctx.beginPath()
    ctx.arc(mark.x, mark.y, radius, 0, Math.PI * 2)
    ctx.fillStyle = mark.color
    ctx.fill()
    ctx.beginPath()
    ctx.arc(mark.x, mark.y, Math.max(0.5, radius - border / 2), 0, Math.PI * 2)
    ctx.lineWidth = border
    ctx.strokeStyle = ink
    ctx.stroke()
    const label = String(stepNumber(marks, mark))
    let fontSize = Math.max(1, mark.size * 0.55)
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`
    const measured = ctx.measureText(label).width
    const maxWidth = mark.size * 0.7
    if (measured > maxWidth && measured > 0) {
      fontSize = Math.max(1, fontSize * (maxWidth / measured))
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`
    }
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, mark.x, mark.y)
    ctx.restore()
    return
  }

  ctx.strokeStyle = mark.color
  ctx.fillStyle = mark.color
  ctx.lineWidth = mark.size
  const box = boxBetween(mark.x1, mark.y1, mark.x2, mark.y2)

  if (mark.tool === 'arrow' || mark.tool === 'line') {
    ctx.beginPath()
    ctx.moveTo(mark.x1, mark.y1)
    ctx.lineTo(mark.x2, mark.y2)
    ctx.stroke()
    if (mark.tool === 'arrow') {
      ctx.beginPath()
      for (const [x, y] of arrowHead(mark.x1, mark.y1, mark.x2, mark.y2, mark.size * 3.2)) {
        ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
    }
  } else {
    ctx.strokeRect(box.x, box.y, box.width, box.height)
  }
  ctx.restore()
}

function selectionPadding(): number {
  return 4 / Math.max(0.01, currentZoom())
}

function expandBox(box: Box, pad: number): Box {
  return { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 }
}

function boxContains(box: Box, point: { x: number; y: number }): boolean {
  return (
    point.x >= box.x &&
    point.x <= box.x + box.width &&
    point.y >= box.y &&
    point.y <= box.y + box.height
  )
}

function boundsOfPoints(points: { x: number; y: number }[], pad: number): Box {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const item of points) {
    minX = Math.min(minX, item.x)
    minY = Math.min(minY, item.y)
    maxX = Math.max(maxX, item.x)
    maxY = Math.max(maxY, item.y)
  }
  return {
    x: minX - pad,
    y: minY - pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  }
}

function textBox(mark: ShotTextMark): Box {
  return {
    x: mark.x,
    y: mark.y,
    width: measureTextWidth(mark.text, mark.size),
    height: mark.size * 1.2,
  }
}

function positionExtent(mark: ShotMark, position: MarkPosition): Box {
  if (position.tool === 'arrow') {
    return boundsOfPoints(
      [
        { x: position.x1, y: position.y1 },
        { x: position.x2, y: position.y2 },
        ...arrowHead(
          position.x1,
          position.y1,
          position.x2,
          position.y2,
          mark.size * 3.2,
        ).map(([x, y]) => ({ x, y })),
      ],
      mark.size / 2,
    )
  }
  if (position.tool === 'line' || position.tool === 'box') {
    return expandBox(
      boxBetween(position.x1, position.y1, position.x2, position.y2),
      mark.size / 2,
    )
  }
  if (position.tool === 'redact') {
    return boxBetween(position.x1, position.y1, position.x2, position.y2)
  }
  if (position.tool === 'text') {
    return expandBox(
      {
        x: position.x,
        y: position.y,
        width: measureTextWidth(mark.tool === 'text' ? mark.text : '', mark.size),
        height: mark.size * 1.2,
      },
      Math.max(2, mark.size / 7) / 2,
    )
  }
  if (position.tool === 'blur') {
    if (position.points.length === 0) return { x: 0, y: 0, width: 0, height: 0 }
    return boundsOfPoints(position.points, mark.size / 2)
  }
  if (position.tool === 'step') {
    return {
      x: position.x - mark.size / 2,
      y: position.y - mark.size / 2,
      width: mark.size,
      height: mark.size,
    }
  }
  return { x: 0, y: 0, width: 0, height: 0 }
}

function markExtent(mark: ShotMark): Box {
  return positionExtent(mark, snapshotPosition(mark))
}

function markBounds(mark: ShotMark): Box {
  return expandBox(markExtent(mark), selectionPadding())
}

function selectionHandleSize(): number {
  return 11 / Math.max(0.01, currentZoom())
}

function markHandles(
  mark: ShotMark,
): { corner: ShotCorner; center: { x: number; y: number } }[] {
  if (!markUsesHandles(mark)) return []
  const view = activeView()
  const bounds = markBounds(mark)
  const visible = intersectBox(bounds, view)
  if (visible.width <= 0 || visible.height <= 0) return []
  return PHOTO_CORNERS.map((corner) => {
    const raw = cornerPoint(bounds, corner)
    return { corner, center: clampPointInBox(raw.x, raw.y, view) }
  })
}

function drawSelection(ctx: CanvasRenderingContext2D): void {
  if (!selectedMark || activeTool !== 'select') return
  const box = markBounds(selectedMark)
  const view = activeView()
  const zoom = Math.max(0.01, currentZoom())
  const dash = 6 / zoom
  const width = 2 / zoom
  ctx.save()
  ctx.translate(-view.x, -view.y)
  ctx.setLineDash([dash, dash * 0.65])
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)'
  ctx.lineWidth = width * 2
  ctx.strokeRect(box.x, box.y, box.width, box.height)
  ctx.strokeStyle = '#c4b5fd'
  ctx.lineWidth = width
  ctx.strokeRect(box.x, box.y, box.width, box.height)
  const handles = markHandles(selectedMark)
  if (handles.length > 0) {
    const side = selectionHandleSize()
    ctx.setLineDash([])
    ctx.fillStyle = '#c4b5fd'
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)'
    ctx.lineWidth = 1.5 / zoom
    for (const { center } of handles) {
      const left = center.x - side / 2
      const top = center.y - side / 2
      ctx.fillRect(left, top, side, side)
      ctx.strokeRect(left, top, side, side)
    }
  }
  ctx.restore()
}

function photoHandles(
  place: ShotPlacement,
): { corner: ShotCorner; center: { x: number; y: number } }[] {
  const view = activeView()
  const visible = intersectBox(place, view)
  if (visible.width <= 0 || visible.height <= 0) return []
  return PHOTO_CORNERS.map((corner) => {
    const raw = cornerPoint(place, corner)
    return { corner, center: clampPointInBox(raw.x, raw.y, view) }
  })
}

function drawPhotoSelection(ctx: CanvasRenderingContext2D): void {
  if (activeTool !== 'select' || !selectedPhoto || !layout) return
  if (!layout.placements.includes(selectedPhoto)) return
  const place = selectedPhoto
  const handles = photoHandles(place)
  if (handles.length === 0) return
  const view = activeView()
  const bounds = intersectBox(place, view)
  const zoom = Math.max(0.01, currentZoom())
  const lineWidth = 2 / zoom
  const side = selectionHandleSize()
  ctx.save()
  ctx.translate(-view.x, -view.y)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
  ctx.lineWidth = lineWidth * 2
  ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = lineWidth
  ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height)
  ctx.fillStyle = '#38bdf8'
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)'
  ctx.lineWidth = 1.5 / zoom
  for (const { center } of handles) {
    const left = center.x - side / 2
    const top = center.y - side / 2
    ctx.fillRect(left, top, side, side)
    ctx.strokeRect(left, top, side, side)
  }
  ctx.restore()
}

function measureTextWidth(text: string, size: number): number {
  const ctx = ui.canvas.getContext('2d')
  if (!ctx) return size * 0.6 * text.length
  ctx.save()
  ctx.font = `600 ${size}px Inter, system-ui, sans-serif`
  const width = ctx.measureText(text).width
  ctx.restore()
  return width
}

function paintBase(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (!layout) return
  const view = activeView()
  ctx.save()
  ctx.translate(-view.x, -view.y)
  if (layout.background) {
    ctx.fillStyle = layout.background
    ctx.fillRect(0, 0, layout.width, layout.height)
  }
  for (let index = 0; index < sources.length; index++) {
    const source = sources[index]
    const place = layout.placements[index]
    if (!source || !place) continue
    ctx.drawImage(source.image, place.x, place.y, place.width, place.height)
  }
  for (const mark of marks) {
    if (textEdit?.mode === 'edit' && textEdit.mark === mark) continue
    paintMark(ctx, mark)
  }
  ctx.restore()
}

function drawCropOverlay(ctx: CanvasRenderingContext2D): void {
  if (activeTool !== 'crop' || !cropDrag) return
  const view = activeView()
  const x = Math.max(view.x, Math.min(cropDrag.start.x, cropDrag.end.x))
  const y = Math.max(view.y, Math.min(cropDrag.start.y, cropDrag.end.y))
  const right = Math.min(view.x + view.width, Math.max(cropDrag.start.x, cropDrag.end.x))
  const bottom = Math.min(view.y + view.height, Math.max(cropDrag.start.y, cropDrag.end.y))
  const width = Math.max(0, right - x)
  const height = Math.max(0, bottom - y)
  const zoom = Math.max(0.01, currentZoom())
  ctx.save()
  ctx.translate(-view.x, -view.y)
  ctx.fillStyle = 'rgba(4, 7, 14, 0.62)'
  ctx.fillRect(view.x, view.y, view.width, Math.max(0, y - view.y))
  ctx.fillRect(view.x, bottom, view.width, Math.max(0, view.y + view.height - bottom))
  ctx.fillRect(view.x, y, Math.max(0, x - view.x), height)
  ctx.fillRect(right, y, Math.max(0, view.x + view.width - right), height)
  ctx.strokeStyle = '#c4b5fd'
  ctx.lineWidth = 2 / zoom
  ctx.setLineDash([8 / zoom, 5 / zoom])
  ctx.strokeRect(x, y, width, height)
  ctx.restore()
}

function draw(): void {
  const ctx = ui.canvas.getContext('2d')
  if (!ctx) return
  if (selectedMark && !marks.includes(selectedMark)) {
    selectedMark = null
    syncSelectionControls()
  }
  if (selectedPhoto && (!layout || !layout.placements.includes(selectedPhoto))) {
    selectedPhoto = null
    syncSelectionControls()
  }
  paintBase(ctx)
  if (drag) {
    const view = activeView()
    ctx.save()
    ctx.translate(-view.x, -view.y)
    paintMark(ctx, drag.mark)
    ctx.restore()
  }
  drawSelection(ctx)
  drawPhotoSelection(ctx)
  drawCropOverlay(ctx)
  const empty = marks.length === 0 && !cropRect
  ui.undo.disabled = history.length === 0
  ui.redo.disabled = redoHistory.length === 0
  ui.reset.disabled = empty
  ui.remove.disabled = sources.length === 0
  ui.removeSelected.disabled = !(activeTool === 'select' && selectedMark)
}

function hitTolerance(): number {
  return 8 / Math.max(0.01, currentZoom())
}

function hitTestMark(mark: ShotMark, point: { x: number; y: number }, tolerance: number): boolean {
  if (mark.tool === 'arrow' || mark.tool === 'line') {
    return (
      distanceToSegment(point.x, point.y, mark.x1, mark.y1, mark.x2, mark.y2) <=
      Math.max(tolerance, mark.size * 2)
    )
  }
  if (mark.tool === 'box') {
    return pointNearBoxEdge(
      boxBetween(mark.x1, mark.y1, mark.x2, mark.y2),
      point,
      Math.max(tolerance, mark.size / 2),
    )
  }
  if (mark.tool === 'redact') {
    return boxContains(
      expandBox(boxBetween(mark.x1, mark.y1, mark.x2, mark.y2), tolerance),
      point,
    )
  }
  if (mark.tool === 'step') {
    return Math.hypot(point.x - mark.x, point.y - mark.y) <= mark.size / 2 + tolerance
  }
  if (mark.tool === 'text') {
    return boxContains(expandBox(textBox(mark), tolerance), point)
  }
  if (mark.tool === 'blur') {
    const radius = mark.size / 2 + tolerance
    const first = mark.points[0]
    if (!first) return false
    if (mark.points.length === 1) {
      return Math.hypot(point.x - first.x, point.y - first.y) <= radius
    }
    for (let index = 1; index < mark.points.length; index++) {
      const from = mark.points[index - 1]
      const to = mark.points[index]
      if (!from || !to) continue
      if (distanceToSegment(point.x, point.y, from.x, from.y, to.x, to.y) <= radius) return true
    }
  }
  return false
}

function pickMark(point: { x: number; y: number }): ShotMark | null {
  const tolerance = hitTolerance()
  for (let index = marks.length - 1; index >= 0; index--) {
    const mark = marks[index]
    if (mark && hitTestMark(mark, point, tolerance)) return mark
  }
  return null
}

function pickPlacement(point: { x: number; y: number }): ShotPlacement | null {
  if (!layout) return null
  for (let index = layout.placements.length - 1; index >= 0; index--) {
    const place = layout.placements[index]
    if (place && boxContains(place, point)) return place
  }
  return null
}

function photoHandleAt(point: { x: number; y: number }): {
  corner: ShotCorner
  placement: ShotPlacement
} | null {
  if (activeTool !== 'select' || !selectedPhoto || !layout) return null
  if (!layout.placements.includes(selectedPhoto)) return null
  const half = selectionHandleSize() / 2 + hitTolerance() / 2
  for (const { corner, center } of photoHandles(selectedPhoto)) {
    if (
      point.x >= center.x - half &&
      point.x <= center.x + half &&
      point.y >= center.y - half &&
      point.y <= center.y + half
    ) {
      return { corner, placement: selectedPhoto }
    }
  }
  return null
}

function markHandleAt(point: { x: number; y: number }): {
  corner: ShotCorner
  mark: ShotMark
} | null {
  if (activeTool !== 'select' || !selectedMark) return null
  const half = selectionHandleSize() / 2 + 1.5 / Math.max(0.01, currentZoom())
  let best: { corner: ShotCorner; mark: ShotMark } | null = null
  let bestDistance = Infinity
  for (const { corner, center } of markHandles(selectedMark)) {
    const dx = point.x - center.x
    const dy = point.y - center.y
    if (Math.abs(dx) > half || Math.abs(dy) > half) continue
    const distance = dx * dx + dy * dy
    if (distance < bestDistance) {
      best = { corner, mark: selectedMark }
      bestDistance = distance
    }
  }
  return best
}

function prefersMarkBody(mark: ShotMark, point: { x: number; y: number }): boolean {
  if (mark.tool === 'text') return boxContains(textBox(mark), point)
  if (mark.tool === 'redact') {
    return boxContains(boxBetween(mark.x1, mark.y1, mark.x2, mark.y2), point)
  }
  if (mark.tool === 'step') {
    return Math.hypot(point.x - mark.x, point.y - mark.y) <= mark.size / 2
  }
  return false
}

function rawPoint(event: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = ui.canvas.getBoundingClientRect()
  const left = rect.left + ui.canvas.clientLeft
  const top = rect.top + ui.canvas.clientTop
  const width = ui.canvas.clientWidth || rect.width
  const height = ui.canvas.clientHeight || rect.height
  const view = activeView()
  if (width <= 0 || height <= 0 || view.width <= 0 || view.height <= 0) return { x: 0, y: 0 }
  return {
    x: view.x + ((event.clientX - left) / width) * view.width,
    y: view.y + ((event.clientY - top) / height) * view.height,
  }
}

function point(event: { clientX: number; clientY: number }): { x: number; y: number } {
  const raw = rawPoint(event)
  return clampPointInBox(raw.x, raw.y, activeView())
}

function moveThreshold(): number {
  return 3 / Math.max(0.01, currentZoom())
}

function clampMoveShift(
  mark: ShotMark,
  before: MarkPosition,
  dx: number,
  dy: number,
): { x: number; y: number } {
  return clampShift(positionExtent(mark, before), dx, dy, activeView())
}

function clampStepCenter(x: number, y: number, radius: number): { x: number; y: number } {
  const view = activeView()
  const fit = (value: number, min: number, max: number): number => {
    if (max - min < radius * 2) return (min + max) / 2
    return Math.min(Math.max(value, min + radius), max - radius)
  }
  return {
    x: fit(x, view.x, view.x + view.width),
    y: fit(y, view.y, view.y + view.height),
  }
}

function syncTextEditor(): void {
  if (!textEdit) return
  const canvas = ui.canvas
  const edit = textEdit
  const value = ui.textEditor.value
  const view = activeView()
  const scaleX = canvas.clientWidth > 0 ? canvas.clientWidth / canvas.width : 1
  const scaleY = canvas.clientHeight > 0 ? canvas.clientHeight / canvas.height : 1
  const target =
    edit.mode === 'edit' && edit.mark
      ? { color: edit.mark.color, size: edit.mark.size, x: edit.mark.x, y: edit.mark.y }
      : { color: edit.color, size: edit.size, x: edit.x, y: edit.y }
  const left = canvas.offsetLeft + canvas.clientLeft + (target.x - view.x) * scaleX
  const top = canvas.offsetTop + canvas.clientTop + (target.y - view.y) * scaleY
  const fontSize = Math.max(1, target.size * scaleY)
  const textWidth = measureTextWidth(value, target.size) * scaleX
  const lineHeight = Math.max(fontSize * 1.2, fontSize + 4)
  const style = ui.textEditor.style
  style.left = `${left - 2}px`
  style.top = `${top}px`
  style.width = `${Math.max(fontSize * 3, textWidth + 8)}px`
  style.height = `${lineHeight}px`
  style.font = `600 ${fontSize}px Inter, system-ui, sans-serif`
  style.lineHeight = `${lineHeight}px`
  style.color = target.color
  style.caretColor = target.color
}

function closeTextEditor(): void {
  textEdit = null
  ui.textEditor.hidden = true
  ui.textEditor.value = ''
  if (document.activeElement === ui.textEditor) ui.textEditor.blur()
}

function commitTextEdit(): void {
  const edit = textEdit
  if (!edit) return
  const value = ui.textEditor.value.trim()
  if (edit.mode === 'new') {
    closeTextEditor()
    if (value) {
      const mark: ShotTextMark = {
        tool: 'text',
        color: edit.color,
        level: edit.level,
        size: edit.size,
        x: edit.x,
        y: edit.y,
        text: value,
      }
      marks.push(mark)
      recordHistory({ type: 'add', mark })
      selectedMark = mark
    }
    draw()
    return
  }
  const mark = edit.mark
  closeTextEditor()
  if (!mark) {
    draw()
    return
  }
  if (!value) {
    mark.text = edit.beforeText
  } else {
    mark.text = value
    if (value !== edit.beforeText) {
      recordHistory({ type: 'text', mark, before: edit.beforeText, after: value })
    }
  }
  syncSelectionControls()
  draw()
}

function cancelTextEdit(): void {
  const edit = textEdit
  if (!edit) return
  const mark = edit.mode === 'edit' ? edit.mark : null
  closeTextEditor()
  if (mark) {
    mark.text = edit.beforeText
    syncSelectionControls()
  }
  draw()
}

function startNewText(x: number, y: number): void {
  commitTextEdit()
  lastTextClick = null
  const level = toolSizes.text
  textEdit = {
    mode: 'new',
    mark: null,
    x,
    y,
    color: ui.color.value,
    level,
    size: toolSizePixels('text', level),
    beforeText: '',
  }
  selectedMark = null
  syncSelectionControls()
  ui.textEditor.value = ''
  ui.textEditor.hidden = false
  syncTextEditor()
  ui.textEditor.focus({ preventScroll: true })
  draw()
}

function startMarkTextEdit(mark: ShotTextMark): void {
  commitTextEdit()
  lastTextClick = null
  selectedMark = mark
  syncSelectionControls()
  textEdit = {
    mode: 'edit',
    mark,
    x: mark.x,
    y: mark.y,
    color: mark.color,
    level: mark.level,
    size: mark.size,
    beforeText: mark.text,
  }
  ui.textEditor.value = mark.text
  ui.textEditor.hidden = false
  syncTextEditor()
  draw()
  ui.textEditor.focus({ preventScroll: true })
  ui.textEditor.select()
}

function selectTool(tool: ShotTool): void {
  hideContextMenu()
  commitTextEdit()
  cancelDragWork()
  closeEdit()
  lastTextClick = null
  activeTool = tool
  if (tool !== 'select') selectedMark = null
  selectedPhoto = null
  for (const button of ui.tools.querySelectorAll<HTMLButtonElement>('[data-shot-tool]')) {
    const active = button.dataset.shotTool === tool
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.canvas.classList.toggle('is-selecting', tool === 'select')
  ui.canvas.classList.toggle('is-blurring', tool === 'blur')
  syncSelectionControls()
  if (layout) draw()
}

function applyHistory(action: HistoryAction, direction: 'undo' | 'redo'): void {
  // History steps can change crop geometry, so any active pointer work is cancelled first.
  const undoStep = direction === 'undo'
  if (action.type === 'add') {
    if (undoStep) {
      const index = marks.indexOf(action.mark)
      if (index !== -1) marks.splice(index, 1)
      if (selectedMark === action.mark) selectedMark = null
    } else if (!marks.includes(action.mark)) {
      marks.push(action.mark)
    }
    return
  }
  if (action.type === 'remove') {
    if (undoStep) {
      if (!marks.includes(action.mark)) {
        marks.splice(Math.min(action.index, marks.length), 0, action.mark)
      }
    } else {
      const index = marks.indexOf(action.mark)
      if (index !== -1) marks.splice(index, 1)
      if (selectedMark === action.mark) selectedMark = null
    }
    return
  }
  if (action.type === 'edit') {
    applyEditSnapshot(action.mark, undoStep ? action.before : action.after)
    return
  }
  if (action.type === 'text') {
    action.mark.text = undoStep ? action.before : action.after
    return
  }
  if (action.type === 'move') {
    applyPosition(action.mark, undoStep ? action.before : action.after, 0, 0)
    return
  }
  if (action.type === 'scale') {
    applyMarkScale(action.mark, undoStep ? action.before : action.after)
    return
  }
  if (action.type === 'crop') {
    cropRect = undoStep ? action.before : action.after
    cancelCropDrag()
    selectedMark = null
    selectedPhoto = null
    zoomMode = 'fit'
    ui.stage.scrollLeft = 0
    ui.stage.scrollTop = 0
    setCanvasBitmapSize()
    updateMeta()
    applyZoom()
    return
  }
  if (action.type === 'resize') {
    const target = undoStep ? action.before : action.after
    action.placement.x = target.x
    action.placement.y = target.y
    action.placement.width = target.width
    action.placement.height = target.height
    if (layout) blurCanvas = pixelCanvas(sources, layout)
    return
  }
  const target = undoStep ? action.before : action.after
  action.placement.x = target.x
  action.placement.y = target.y
  if (layout) blurCanvas = pixelCanvas(sources, layout)
}

function finishHistoryStep(): void {
  if (selectedMark && !marks.includes(selectedMark)) selectedMark = null
  if (selectedPhoto && (!layout || !layout.placements.includes(selectedPhoto))) {
    selectedPhoto = null
  }
  syncSelectionControls()
  draw()
}

function undo(): void {
  hideContextMenu()
  commitTextEdit()
  cancelDragWork()
  closeEdit()
  lastTextClick = null
  const action = history.pop()
  if (!action) {
    draw()
    return
  }
  redoHistory.push(action)
  applyHistory(action, 'undo')
  finishHistoryStep()
}

function redo(): void {
  hideContextMenu()
  commitTextEdit()
  cancelDragWork()
  closeEdit()
  lastTextClick = null
  const action = redoHistory.pop()
  if (!action) {
    draw()
    return
  }
  history.push(action)
  applyHistory(action, 'redo')
  finishHistoryStep()
}

function removeSelected(): void {
  if (activeTool !== 'select' || !selectedMark) return
  hideContextMenu()
  commitTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  cancelMarkResize()
  closeEdit()
  lastTextClick = null
  const mark = selectedMark
  const index = marks.indexOf(mark)
  if (index === -1) {
    selectedMark = null
    syncSelectionControls()
    draw()
    return
  }
  marks.splice(index, 1)
  recordHistory({ type: 'remove', mark, index })
  selectedMark = null
  syncSelectionControls()
  draw()
}

// The canvas bitmap stays at crop resolution; CSS size applies zoom, so pointer
// coordinates map from the content box while export keeps native pixels.
function fitCanvas(): void {
  applyZoom()
}

function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const loaded = new Image()
    loaded.onload = () => resolve(loaded)
    loaded.onerror = () => reject(new Error('The image could not be loaded'))
    loaded.src = dataUrl
  })
}

function isKeptHistory(action: HistoryAction): action is KeptHistoryAction {
  return (
    action.type === 'add' ||
    action.type === 'edit' ||
    action.type === 'move' ||
    action.type === 'scale' ||
    action.type === 'text' ||
    action.type === 'remove'
  )
}

function carryMarkEdits(
  previousMarks: ShotMark[],
  previousHistory: HistoryAction[],
  previousRedoHistory: HistoryAction[],
  previousLayout: ShotLayout,
  nextLayout: ShotLayout,
): { marks: ShotMark[]; history: KeptHistoryAction[]; redoHistory: KeptHistoryAction[] } {
  const keptHistory = previousHistory.filter(isKeptHistory)
  const keptRedoHistory = previousRedoHistory.filter(isKeptHistory)
  const shifts = new WeakMap<ShotMark, { x: number; y: number }>()
  const uniqueMarks = new Set<ShotMark>(previousMarks)
  for (const action of [...keptHistory, ...keptRedoHistory]) uniqueMarks.add(action.mark)
  for (const mark of uniqueMarks) {
    const extent = markExtent(mark)
    const center = { x: extent.x + extent.width / 2, y: extent.y + extent.height / 2 }
    let sourceIndex = 0
    for (let index = previousLayout.placements.length - 1; index >= 0; index--) {
      const place = previousLayout.placements[index]
      if (place && boxContains(place, center)) {
        sourceIndex = index
        break
      }
    }
    const oldPlace = previousLayout.placements[sourceIndex]
    const newPlace = nextLayout.placements[sourceIndex]
    const dx = oldPlace && newPlace ? newPlace.x - oldPlace.x : 0
    const dy = oldPlace && newPlace ? newPlace.y - oldPlace.y : 0
    shifts.set(mark, { x: dx, y: dy })
    applyPosition(mark, snapshotPosition(mark), dx, dy)
  }
  const translateAction = (action: KeptHistoryAction): KeptHistoryAction => {
    if (action.type === 'move') {
      const shift = shifts.get(action.mark)
      if (!shift) return action
      return {
        ...action,
        before: translateMarkPosition(action.before, shift.x, shift.y),
        after: translateMarkPosition(action.after, shift.x, shift.y),
      }
    }
    if (action.type === 'scale') {
      const shift = shifts.get(action.mark)
      if (!shift) return action
      return {
        ...action,
        before: {
          ...action.before,
          position: translateMarkPosition(action.before.position, shift.x, shift.y),
        },
        after: {
          ...action.after,
          position: translateMarkPosition(action.after.position, shift.x, shift.y),
        },
      }
    }
    return action
  }
  return {
    marks: previousMarks,
    history: keptHistory.map(translateAction),
    redoHistory: keptRedoHistory.map(translateAction),
  }
}

function applySources(
  nextSources: ShotSource[],
  nextLayout: ShotLayout,
  addedCount: number,
  carryEdits = false,
): void {
  cancelTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  cancelMarkResize()
  cancelCropDrag()
  endPan()
  closeEdit()
  hideContextMenu()
  lastTextClick = null
  const previousSources = sources
  const previousLayout = layout
  const previousMarks = marks
  const previousHistory = history
  const previousRedoHistory = redoHistory
  const carried =
    carryEdits && previousLayout && previousSources.length > 0
      ? carryMarkEdits(
          previousMarks,
          previousHistory,
          previousRedoHistory,
          previousLayout,
          nextLayout,
        )
      : null
  sources = nextSources
  layout = nextLayout
  cropRect = null
  zoomMode = 'fit'
  zoomScale = 1
  marks = carried ? carried.marks : []
  history = carried ? carried.history : []
  redoHistory = carried ? carried.redoHistory : []
  pasteCount = 0
  selectedMark = null
  selectedPhoto = null
  drag = null
  setCanvasBitmapSize()
  resetToolSizes()
  blurCanvas = pixelCanvas(nextSources, nextLayout)
  draw()

  const first = nextSources[0]
  frameFilename =
    nextSources.length > 1
      ? comparisonFilename(nextSources.length)
      : (first?.filename ?? 'image.png')
  ui.filename.textContent = frameFilename
  updateMeta()
  document.title = `Screenshot Editor - ${frameFilename}`
  ui.empty.hidden = true
  ui.workspace.hidden = false
  ui.copy.disabled = false
  ui.download.disabled = false
  if (standalone) {
    const total = nextSources.length
    const message =
      total === 1
        ? `Loaded ${frameFilename}.`
        : total > addedCount
          ? `Added ${addedCount} image${addedCount === 1 ? '' : 's'} (${total} total).`
          : `Loaded ${total} images.`
    setStatus(message, 'ok', 2500)
    ui.canvas.focus({ preventScroll: true })
  } else {
    clearStatus()
  }
  ui.stage.scrollLeft = 0
  ui.stage.scrollTop = 0
  applyZoom()
  glassMotion.playDealIn()
}

function removePhotos(): void {
  loadGeneration++
  cancelTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  cancelMarkResize()
  cancelCropDrag()
  endPan()
  closeEdit()
  hideContextMenu()
  lastTextClick = null
  clearStatus()
  sources = []
  layout = null
  frameFilename = ''
  blurCanvas = null
  cropRect = null
  zoomMode = 'fit'
  zoomScale = 1
  marks = []
  history = []
  redoHistory = []
  pasteCount = 0
  selectedMark = null
  selectedPhoto = null
  drag = null
  ui.canvas.width = 1
  ui.canvas.height = 1
  ui.filename.textContent = standalone ? 'No image loaded' : 'No screenshot loaded'
  ui.meta.textContent = ''
  document.title = 'Screenshot Editor - MEA Toolkit'
  ui.workspace.hidden = true
  ui.empty.hidden = false
  ui.copy.disabled = true
  ui.download.disabled = true
  ui.remove.disabled = true
  ui.file.value = ''
  syncSelectionControls()
  draw()
  applyZoom()
  glassMotion.playDealIn()
}

async function showImage(next: ShotEditPayload, generation: number): Promise<void> {
  const loaded = await decodeImage(next.dataUrl)
  const dimensionError = imageDimensionError(loaded.naturalWidth, loaded.naturalHeight)
  if (dimensionError) throw new Error(dimensionError)
  if (generation !== loadGeneration) return
  const nextSources: ShotSource[] = [
    { image: loaded, dataUrl: next.dataUrl, filename: next.filename },
  ]
  const nextLayout = shotLayout([
    { width: loaded.naturalWidth, height: loaded.naturalHeight },
  ])
  applySources(nextSources, nextLayout, 0)
}

async function load(): Promise<void> {
  if (standalone) {
    ui.empty.hidden = false
    return
  }
  const stored = (await browser.storage.local.get(SHOT_EDIT_KEY))[SHOT_EDIT_KEY] as
    | ShotEditPayload
    | undefined
  if (!stored?.dataUrl) {
    ui.empty.hidden = false
    return
  }
  const generation = ++loadGeneration
  await showImage(stored, generation)
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('The image could not be read'))
    }
    reader.onerror = () => reject(reader.error ?? new Error('The image could not be read'))
    reader.readAsDataURL(file)
  })
}

function pasteStamp(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `${date}-${time}`
}

function pasteFilename(): string {
  return `pasted-image-${pasteStamp()}.png`
}

function comparisonFilename(count: number): string {
  return `comparison-${count}-images-${pasteStamp()}.png`
}

async function loadFiles(files: File[], source: 'upload' | 'paste'): Promise<void> {
  if (files.length === 0) return
  commitTextEdit()
  for (const file of files) {
    const invalid = imageFileError(file.type, file.size)
    if (invalid) {
      setStatus(invalid, 'error', 4000)
      return
    }
  }
  const previousSources = sources
  const previousLayout = layout
  const generation = ++loadGeneration
  try {
    const loaded = await Promise.all(
      files.map(async (file): Promise<ShotSource> => {
        const dataUrl = await readFile(file)
        const image = await decodeImage(dataUrl)
        const dimensionError = imageDimensionError(image.naturalWidth, image.naturalHeight)
        if (dimensionError) throw new Error(dimensionError)
        return {
          image,
          dataUrl,
          filename: source === 'paste' ? pasteFilename() : pngFilename(file.name, 'image'),
        }
      }),
    )
    if (generation !== loadGeneration) return
    const nextSources = [...previousSources, ...loaded]
    const nextAuto = shotLayout(
      nextSources.map((item) => ({
        width: item.image.naturalWidth,
        height: item.image.naturalHeight,
      })),
    )
    const previousSizes = previousSources.map((item) => ({
      width: item.image.naturalWidth,
      height: item.image.naturalHeight,
    }))
    const nextLayout =
      previousLayout && previousSources.length > 0
        ? carryShotLayout(previousLayout, previousSizes, nextAuto)
        : nextAuto
    const frameError = imageDimensionError(nextLayout.width, nextLayout.height)
    if (frameError) throw new Error(frameError)
    applySources(
      nextSources,
      nextLayout,
      loaded.length,
      Boolean(previousLayout && previousSources.length > 0),
    )
  } catch (error) {
    if (generation !== loadGeneration) return
    setStatus(error instanceof Error ? error.message : String(error), 'error', 4000)
  }
}

function clipboardImages(event: ClipboardEvent): File[] {
  const files: File[] = []
  for (const item of Array.from(event.clipboardData?.items ?? [])) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) files.push(file)
  }
  if (files.length > 0) return files
  return Array.from(event.clipboardData?.files ?? []).filter((file) =>
    file.type.startsWith('image/'),
  )
}

function blob(): Promise<Blob | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas')
    const view = activeView()
    canvas.width = Math.max(1, Math.round(view.width))
    canvas.height = Math.max(1, Math.round(view.height))
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      resolve(null)
      return
    }
    paintBase(ctx)
    canvas.toBlob(resolve, 'image/png')
  })
}

async function copyShot(): Promise<void> {
  commitTextEdit()
  const file = await blob()
  if (!file) {
    setStatus('Could not export the image.', 'error', 4000)
    return
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })])
    setStatus('Copied the annotated image.', 'ok', 2500)
  } catch {
    setStatus('Copy failed. Use Download instead.', 'error')
  }
}

async function downloadShot(): Promise<void> {
  commitTextEdit()
  const file = await blob()
  if (!file || !frameFilename) {
    setStatus('Could not export the image.', 'error', 4000)
    return
  }
  const filename = frameFilename
  const url = URL.createObjectURL(file)
  try {
    await browser.downloads.download({ url, filename, saveAs: false })
    setStatus(`Downloaded ${filename}.`, 'ok', 3000)
  } catch {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    setStatus(`Downloaded ${filename}.`, 'ok', 3000)
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

function cloneMark(mark: ShotMark): ShotMark {
  if (mark.tool === 'blur') {
    return { ...mark, points: mark.points.map((point) => ({ x: point.x, y: point.y })) }
  }
  return { ...mark }
}

function syncContextMenu(): void {
  ui.contextCopy.disabled = !selectedMark
  ui.contextPaste.disabled = !elementClipboard || !layout
}

function hideContextMenu(): void {
  if (ui.contextMenu.hidden) return
  ui.contextMenu.hidden = true
}

function openContextMenu(event: MouseEvent): void {
  event.preventDefault()
  if (!layout) return
  commitTextEdit()
  closeEdit()
  const raw = rawPoint(event)
  const picked = pickMark(raw)
  if (picked) {
    cancelMoveDrag()
    cancelPhotoDrag()
    cancelPhotoResize()
    cancelMarkResize()
    cancelCropDrag()
    selectedMark = picked
    selectedPhoto = null
    lastTextClick = null
    syncSelectionControls()
    draw()
  } else if (activeTool !== 'select') {
    selectedMark = null
    selectedPhoto = null
  }
  syncContextMenu()
  ui.contextMenu.hidden = false
  ui.contextMenu.style.left = '0px'
  ui.contextMenu.style.top = '0px'
  const width = ui.contextMenu.offsetWidth
  const height = ui.contextMenu.offsetHeight
  const left = Math.min(Math.max(4, event.clientX), Math.max(4, window.innerWidth - width - 4))
  const top = Math.min(Math.max(4, event.clientY), Math.max(4, window.innerHeight - height - 4))
  ui.contextMenu.style.left = `${left}px`
  ui.contextMenu.style.top = `${top}px`
  const first = !ui.contextCopy.disabled
    ? ui.contextCopy
    : !ui.contextPaste.disabled
      ? ui.contextPaste
      : null
  first?.focus({ preventScroll: true })
}

function copySelectedMark(): boolean {
  if (!selectedMark) return false
  elementClipboard = cloneMark(selectedMark)
  pasteCount = 0
  hideContextMenu()
  syncContextMenu()
  setStatus('Copied annotation.', 'ok', 1800)
  return true
}

function pasteMark(): boolean {
  if (!elementClipboard || !layout) return false
  commitTextEdit()
  cancelDragWork()
  closeEdit()
  hideContextMenu()
  const clone = cloneMark(elementClipboard)
  pasteCount += 1
  const step = 16 / Math.max(0.01, currentZoom())
  const shift = clampShift(markExtent(clone), step * pasteCount, step * pasteCount, activeView())
  applyPosition(clone, snapshotPosition(clone), shift.x, shift.y)
  marks.push(clone)
  selectedMark = clone
  selectedPhoto = null
  recordHistory({ type: 'add', mark: clone })
  selectTool('select')
  setStatus('Pasted annotation.', 'ok', 1800)
  return true
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target === ui.textEditor ||
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  )
}

function isTextEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target === ui.textEditor || target.isContentEditable) return true
  if (target.tagName === 'TEXTAREA') return true
  if (target instanceof HTMLInputElement) {
    return [
      'text',
      'search',
      'url',
      'tel',
      'email',
      'password',
      'number',
    ].includes(target.type.toLowerCase())
  }
  return false
}

ui.tools.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('[data-shot-tool]')
  const tool = button?.dataset.shotTool as ShotTool | undefined
  if (tool) selectTool(tool)
  if (event.detail > 0 && target.closest('button') && layout) {
    ui.canvas.focus({ preventScroll: true })
  }
})

ui.size.addEventListener('input', () => {
  commitTextEdit()
  const value = Number(ui.size.value)
  if (!Number.isFinite(value)) return
  const level = Math.min(10, Math.max(1, Math.round(value)))
  ui.sizeValue.textContent = String(level)
  if (activeTool === 'select') {
    if (!selectedMark || !markUsesSizeControl(selectedMark)) return
    const mark = selectedMark
    const size = toolSizePixels(mark.tool, level)
    if (mark.level === level && mark.size === size) return
    beginEdit(mark, 'size')
    mark.level = level
    mark.size = size
    toolSizes[mark.tool] = level
    draw()
    return
  }
  if (!toolUsesSizeControl(activeTool)) return
  toolSizes[activeTool] = level
})

ui.size.addEventListener('change', closeEdit)
ui.size.addEventListener('blur', closeEdit)

ui.color.addEventListener('input', () => {
  commitTextEdit()
  if (activeTool !== 'select') return
  const mark = selectedMark
  if (!mark || mark.tool === 'blur') return
  if (mark.color === ui.color.value) return
  beginEdit(mark, 'color')
  mark.color = ui.color.value
  draw()
})

ui.color.addEventListener('change', closeEdit)
ui.color.addEventListener('blur', closeEdit)

ui.undo.addEventListener('click', undo)
ui.redo.addEventListener('click', redo)
ui.removeSelected.addEventListener('click', removeSelected)
ui.zoomOut.addEventListener('click', () => zoomBy('out'))
ui.zoomIn.addEventListener('click', () => zoomBy('in'))
ui.zoomFit.addEventListener('click', zoomToFit)
ui.zoom100.addEventListener('click', zoomToActual)
ui.reset.addEventListener('click', () => {
  if (
    (marks.length > 0 || cropRect !== null) &&
    !window.confirm('Reset all annotations and crop?')
  ) {
    return
  }
  cancelTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  cancelMarkResize()
  cancelCropDrag()
  endPan()
  closeEdit()
  hideContextMenu()
  lastTextClick = null
  marks = []
  history = []
  redoHistory = []
  pasteCount = 0
  selectedMark = null
  selectedPhoto = null
  drag = null
  cropRect = null
  zoomMode = 'fit'
  zoomScale = 1
  setCanvasBitmapSize()
  updateMeta()
  syncSelectionControls()
  ui.stage.scrollLeft = 0
  ui.stage.scrollTop = 0
  applyZoom()
  draw()
})

ui.textEditor.addEventListener('input', () => {
  if (!textEdit) return
  if (textEdit.mode === 'edit' && textEdit.mark) {
    textEdit.mark.text = ui.textEditor.value
  }
  syncTextEditor()
  if (textEdit.mode === 'edit') draw()
})

ui.textEditor.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault()
    commitTextEdit()
    ui.canvas.focus({ preventScroll: true })
  } else if (event.key === 'Escape') {
    event.preventDefault()
    cancelTextEdit()
    ui.canvas.focus({ preventScroll: true })
  }
})

ui.textEditor.addEventListener('blur', () => {
  if (textEdit) commitTextEdit()
})

ui.canvas.addEventListener('pointerdown', (event) => {
  if (!layout) return
  if (event.button === 1 || (event.button === 0 && spaceHeld)) {
    startPan(event)
    return
  }
  if (event.button !== 0) return
  commitTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  cancelMarkResize()
  cancelCropDrag()
  closeEdit()
  event.preventDefault()
  ui.canvas.focus({ preventScroll: true })
  const start = point(event)
  if (activeTool === 'crop') {
    cropDrag = { pointerId: event.pointerId, start, end: start }
    ui.canvas.setPointerCapture(event.pointerId)
    draw()
    return
  }
  if (activeTool === 'select') {
    const raw = rawPoint(event)
    const handle = photoHandleAt(raw)
    if (handle) {
      selectedMark = null
      selectedPhoto = handle.placement
      lastTextClick = null
      photoResize = {
        placement: handle.placement,
        pointerId: event.pointerId,
        corner: handle.corner,
        startX: raw.x,
        startY: raw.y,
        before: {
          x: handle.placement.x,
          y: handle.placement.y,
          width: handle.placement.width,
          height: handle.placement.height,
        },
        moved: false,
      }
      ui.canvas.setPointerCapture(event.pointerId)
      syncSelectionControls()
      draw()
      return
    }
    const picked = pickMark(start)
    const markHandle = markHandleAt(raw)
    if (
      markHandle &&
      !(picked === markHandle.mark && prefersMarkBody(markHandle.mark, raw))
    ) {
      selectedPhoto = null
      lastTextClick = null
      markResize = {
        mark: markHandle.mark,
        pointerId: event.pointerId,
        corner: markHandle.corner,
        startX: raw.x,
        startY: raw.y,
        before: snapshotMarkScale(markHandle.mark),
        beforeExtent: markExtent(markHandle.mark),
        moved: false,
      }
      ui.canvas.setPointerCapture(event.pointerId)
      syncSelectionControls()
      draw()
      return
    }
    selectedMark = picked
    if (picked) {
      selectedPhoto = null
      if (picked.tool === 'text') {
        const now = performance.now()
        const last = lastTextClick
        if (
          last &&
          last.mark === picked &&
          now - last.time <= 500 &&
          Math.hypot(raw.x - last.x, raw.y - last.y) <= moveThreshold() * 2
        ) {
          startMarkTextEdit(picked)
          return
        }
        lastTextClick = { mark: picked, time: now, x: raw.x, y: raw.y }
        ui.canvas.focus({ preventScroll: true })
      } else {
        lastTextClick = null
      }
      moveDrag = {
        mark: picked,
        pointerId: event.pointerId,
        startX: start.x,
        startY: start.y,
        before: snapshotPosition(picked),
        moved: false,
      }
      ui.canvas.setPointerCapture(event.pointerId)
    } else {
      lastTextClick = null
      const place = pickPlacement(raw)
      selectedPhoto = place
      if (place) {
        photoDrag = {
          placement: place,
          pointerId: event.pointerId,
          startX: raw.x,
          startY: raw.y,
          beforeX: place.x,
          beforeY: place.y,
          moved: false,
        }
        ui.canvas.setPointerCapture(event.pointerId)
      }
    }
    syncSelectionControls()
    draw()
    return
  }
  selectedMark = null
  if (activeTool === 'text') {
    startNewText(start.x, start.y)
    return
  }
  if (activeTool === 'step') {
    const level = toolSizes.step
    const size = toolSizePixels('step', level)
    const center = clampStepCenter(start.x, start.y, size / 2)
    const mark: ShotStepMark = {
      tool: 'step',
      color: ui.color.value,
      level,
      size,
      x: center.x,
      y: center.y,
    }
    marks.push(mark)
    lastTextClick = null
    selectedMark = mark
    recordHistory({ type: 'add', mark })
    ui.canvas.focus({ preventScroll: true })
    draw()
    return
  }
  if (activeTool === 'blur') {
    drag = {
      mark: {
        tool: 'blur',
        level: toolSizes.blur,
        size: toolSizePixels('blur'),
        points: [start],
      },
    }
  } else {
    drag = {
      mark: {
        tool: activeTool,
        color: ui.color.value,
        level: toolSizes[activeTool],
        size: toolSizePixels(activeTool),
        x1: start.x,
        y1: start.y,
        x2: start.x,
        y2: start.y,
      },
    }
  }
  ui.canvas.setPointerCapture(event.pointerId)
  draw()
})

ui.canvas.addEventListener('pointermove', (event) => {
  if (panDrag) {
    if (event.pointerId !== panDrag.pointerId) return
    ui.stage.scrollLeft = panDrag.scrollLeft - (event.clientX - panDrag.startX)
    ui.stage.scrollTop = panDrag.scrollTop - (event.clientY - panDrag.startY)
    return
  }
  if (cropDrag) {
    if (event.pointerId !== cropDrag.pointerId) return
    cropDrag.end = point(event)
    draw()
    return
  }
  if (photoResize) {
    if (event.pointerId !== photoResize.pointerId) return
    if (!layout) return
    const next = rawPoint(event)
    const dx = next.x - photoResize.startX
    const dy = next.y - photoResize.startY
    if (!photoResize.moved) {
      if (Math.hypot(dx, dy) < moveThreshold()) return
      photoResize.moved = true
    }
    const nextPlacement = resizePlacement(
      photoResize.before,
      photoResize.corner,
      dx,
      dy,
      layout,
    )
    if (
      nextPlacement.x === photoResize.placement.x &&
      nextPlacement.y === photoResize.placement.y &&
      nextPlacement.width === photoResize.placement.width &&
      nextPlacement.height === photoResize.placement.height
    ) {
      return
    }
    photoResize.placement.x = nextPlacement.x
    photoResize.placement.y = nextPlacement.y
    photoResize.placement.width = nextPlacement.width
    photoResize.placement.height = nextPlacement.height
    blurCanvas = pixelCanvas(sources, layout)
    draw()
    return
  }
  if (markResize) {
    if (event.pointerId !== markResize.pointerId) return
    if (event.buttons === 0) {
      cancelMarkResize()
      draw()
      return
    }
    const next = rawPoint(event)
    const dx = next.x - markResize.startX
    const dy = next.y - markResize.startY
    if (!markResize.moved) {
      if (Math.hypot(dx, dy) < moveThreshold()) return
      markResize.moved = true
      lastTextClick = null
    }
    applyMarkResize(markResize, dx, dy)
    syncSizeControl()
    draw()
    return
  }
  if (moveDrag) {
    if (event.pointerId !== moveDrag.pointerId) return
    const next = rawPoint(event)
    const dx = next.x - moveDrag.startX
    const dy = next.y - moveDrag.startY
    if (!moveDrag.moved) {
      if (Math.hypot(dx, dy) < moveThreshold()) return
      moveDrag.moved = true
      lastTextClick = null
    }
    const shift = clampMoveShift(moveDrag.mark, moveDrag.before, dx, dy)
    applyPosition(moveDrag.mark, moveDrag.before, shift.x, shift.y)
    draw()
    return
  }
  if (photoDrag) {
    if (event.pointerId !== photoDrag.pointerId) return
    const next = rawPoint(event)
    const dx = next.x - photoDrag.startX
    const dy = next.y - photoDrag.startY
    if (!photoDrag.moved) {
      if (Math.hypot(dx, dy) < moveThreshold()) return
      photoDrag.moved = true
    }
    if (!layout) return
    const nextPosition = clampPlacement(
      photoDrag.placement,
      photoDrag.beforeX + dx,
      photoDrag.beforeY + dy,
      layout,
    )
    if (
      nextPosition.x === photoDrag.placement.x &&
      nextPosition.y === photoDrag.placement.y
    ) {
      return
    }
    photoDrag.placement.x = nextPosition.x
    photoDrag.placement.y = nextPosition.y
    blurCanvas = pixelCanvas(sources, layout)
    draw()
    return
  }
  if (!drag) return
  const next = point(event)
  if (drag.mark.tool === 'blur') {
    const last = drag.mark.points[drag.mark.points.length - 1]
    if (last && Math.hypot(next.x - last.x, next.y - last.y) < 1) return
    drag.mark.points.push(next)
  } else {
    drag.mark.x2 = next.x
    drag.mark.y2 = next.y
  }
  draw()
})

ui.canvas.addEventListener('pointerup', (event) => {
  if (panDrag) {
    endPan(event.pointerId)
    return
  }
  if (cropDrag) {
    if (event.pointerId !== cropDrag.pointerId) return
    const drag = cropDrag
    cropDrag = null
    if (ui.canvas.hasPointerCapture(event.pointerId)) {
      ui.canvas.releasePointerCapture(event.pointerId)
    }
    const next = normalizeCropBox(drag.start, drag.end, activeView())
    if (!next || sameBox(next, activeView())) {
      draw()
      return
    }
    recordHistory({ type: 'crop', before: cropRect, after: next })
    cropRect = next
    selectedMark = null
    selectedPhoto = null
    zoomMode = 'fit'
    zoomScale = 1
    ui.stage.scrollLeft = 0
    ui.stage.scrollTop = 0
    setCanvasBitmapSize()
    updateMeta()
    syncSelectionControls()
    applyZoom()
    draw()
    return
  }
  if (photoResize) {
    if (event.pointerId !== photoResize.pointerId) return
    const resize = photoResize
    photoResize = null
    if (!samePlacement(resize.placement, resize.before)) {
      recordHistory({
        type: 'resize',
        placement: resize.placement,
        before: resize.before,
        after: {
          x: resize.placement.x,
          y: resize.placement.y,
          width: resize.placement.width,
          height: resize.placement.height,
        },
      })
    }
    if (ui.canvas.hasPointerCapture(event.pointerId)) {
      ui.canvas.releasePointerCapture(event.pointerId)
    }
    draw()
    return
  }
  if (markResize) {
    if (event.pointerId !== markResize.pointerId) return
    const resize = markResize
    markResize = null
    if (ui.canvas.hasPointerCapture(event.pointerId)) {
      ui.canvas.releasePointerCapture(event.pointerId)
    }
    const after = snapshotMarkScale(resize.mark)
    if (resize.moved && !sameMarkScale(resize.before, after)) {
      recordHistory({
        type: 'scale',
        mark: resize.mark,
        before: resize.before,
        after,
      })
    }
    syncSizeControl()
    draw()
    return
  }
  if (photoDrag) {
    if (event.pointerId !== photoDrag.pointerId) return
    const photo = photoDrag
    photoDrag = null
    if (photo.placement.x !== photo.beforeX || photo.placement.y !== photo.beforeY) {
      recordHistory({
        type: 'photo',
        placement: photo.placement,
        before: { x: photo.beforeX, y: photo.beforeY },
        after: { x: photo.placement.x, y: photo.placement.y },
      })
    }
    draw()
    return
  }
  if (moveDrag) {
    if (event.pointerId !== moveDrag.pointerId) return
    const move = moveDrag
    moveDrag = null
    const after = snapshotPosition(move.mark)
    if (move.moved && !samePosition(move.before, after)) {
      recordHistory({
        type: 'move',
        mark: move.mark,
        before: move.before,
        after,
      })
    }
    draw()
    return
  }
  if (!drag) return
  const mark = drag.mark
  drag = null
  if (mark.tool === 'blur') {
    marks.push(mark)
    selectedMark = mark
    recordHistory({ type: 'add', mark })
  } else {
    const box = boxBetween(mark.x1, mark.y1, mark.x2, mark.y2)
    const accepted =
      mark.tool === 'redact'
        ? box.width >= 6 && box.height >= 6
        : Math.max(box.width, box.height) >= 6
    if (accepted) {
      marks.push(mark)
      selectedMark = mark
      recordHistory({ type: 'add', mark })
    }
  }
  draw()
})

ui.canvas.addEventListener('pointercancel', (event) => {
  if (panDrag) {
    if (event.pointerId !== panDrag.pointerId) return
    endPan(event.pointerId, true)
    return
  }
  if (cropDrag) {
    if (event.pointerId !== cropDrag.pointerId) return
    cancelCropDrag()
    draw()
    return
  }
  if (photoResize) {
    if (event.pointerId !== photoResize.pointerId) return
    cancelPhotoResize()
    draw()
    return
  }
  if (markResize) {
    if (event.pointerId !== markResize.pointerId) return
    cancelMarkResize()
    draw()
    return
  }
  if (photoDrag) {
    if (event.pointerId !== photoDrag.pointerId) return
    cancelPhotoDrag()
    draw()
    return
  }
  if (moveDrag) {
    if (event.pointerId !== moveDrag.pointerId) return
    cancelMoveDrag()
    draw()
    return
  }
  drag = null
  draw()
})

ui.canvas.addEventListener('lostpointercapture', (event) => {
  if (!markResize || event.pointerId !== markResize.pointerId) return
  cancelMarkResize()
  draw()
})

window.addEventListener('keydown', (event) => {
  if (event.target === ui.textEditor) return
  const key = event.key
  const lower = key.toLowerCase()
  const mod = event.ctrlKey || event.metaKey
  const keyboardButton =
    event.target instanceof HTMLButtonElement && event.target.matches(':focus-visible')
  if (key === 'Escape' && !ui.contextMenu.hidden) {
    event.preventDefault()
    hideContextMenu()
    ui.canvas.focus({ preventScroll: true })
    return
  }
  if (
    event.code === 'Space' &&
    layout &&
    !mod &&
    !event.altKey &&
    !event.shiftKey &&
    !isTypingTarget(event.target) &&
    !keyboardButton
  ) {
    event.preventDefault()
    if (!spaceHeld) {
      spaceHeld = true
      ui.canvas.classList.add('is-pannable')
    }
    return
  }
  if (mod && !event.altKey && !event.shiftKey && lower === 'c') {
    if (isTextEditingTarget(event.target)) return
    if (selectedMark) {
      event.preventDefault()
      copySelectedMark()
      ui.canvas.focus({ preventScroll: true })
      return
    }
  }
  if (mod && !event.altKey && !event.shiftKey && lower === 'v') {
    if (isTextEditingTarget(event.target)) return
    if (!standalone && elementClipboard && layout) {
      event.preventDefault()
      pasteMark()
      ui.canvas.focus({ preventScroll: true })
      return
    }
  }
  if (mod && !event.altKey && (lower === 'z' || lower === 'y')) {
    if (isTextEditingTarget(event.target)) return
    event.preventDefault()
    if (lower === 'y' || event.shiftKey) redo()
    else undo()
    return
  }
  if (key === 'Escape') {
    if (textEdit) return
    let handled = false
    if (panDrag) {
      endPan(undefined, true)
      handled = true
    }
    if (cropDrag) {
      cancelCropDrag()
      handled = true
    }
    if (moveDrag) {
      cancelMoveDrag()
      handled = true
    }
    if (photoDrag) {
      cancelPhotoDrag()
      handled = true
    }
    if (photoResize) {
      cancelPhotoResize()
      handled = true
    }
    if (markResize) {
      cancelMarkResize()
      handled = true
    }
    if (drag) {
      drag = null
      handled = true
    }
    if (!handled && activeTool === 'crop') {
      event.preventDefault()
      selectTool('select')
      return
    }
    if (!handled && activeTool === 'select' && (selectedMark || selectedPhoto)) {
      selectedMark = null
      selectedPhoto = null
      syncSelectionControls()
      handled = true
    }
    if (handled) {
      event.preventDefault()
      if (layout) draw()
    }
    return
  }
  if ((key === 'Delete' || key === 'Backspace') && !mod && !event.altKey) {
    if (isTextEditingTarget(event.target)) return
    if (activeTool === 'select' && selectedMark) {
      event.preventDefault()
      removeSelected()
    }
    return
  }
  if (
    key === 'Enter' &&
    !mod &&
    !event.altKey &&
    activeTool === 'select' &&
    (event.target === ui.canvas || event.target === document.body)
  ) {
    const mark = selectedMark
    if (mark?.tool === 'text') {
      event.preventDefault()
      startMarkTextEdit(mark)
      return
    }
  }
  if (mod || event.altKey || event.repeat) return
  if (textEdit || isTextEditingTarget(event.target)) return
  if (layout && key === '0') {
    event.preventDefault()
    zoomToFit()
    return
  }
  if (layout && key === '1') {
    event.preventDefault()
    zoomToActual()
    return
  }
  if (layout && (key === '-' || key === '_')) {
    event.preventDefault()
    zoomBy('out')
    return
  }
  if (layout && (key === '+' || key === '=')) {
    event.preventDefault()
    zoomBy('in')
    return
  }
  const tool = TOOL_SHORTCUTS[lower]
  if (!tool) return
  event.preventDefault()
  selectTool(tool)
})

window.addEventListener('keyup', (event) => {
  if (event.code !== 'Space') return
  spaceHeld = false
  ui.canvas.classList.remove('is-pannable')
})

window.addEventListener('blur', () => {
  spaceHeld = false
  ui.canvas.classList.remove('is-pannable')
  endPan(undefined, true)
  if (markResize) {
    cancelMarkResize()
    if (layout) draw()
  }
})

window.addEventListener('resize', fitCanvas)

ui.canvas.addEventListener('contextmenu', openContextMenu)
ui.contextCopy.addEventListener('click', () => {
  if (copySelectedMark()) {
    hideContextMenu()
    ui.canvas.focus({ preventScroll: true })
  }
})
ui.contextPaste.addEventListener('click', () => {
  if (pasteMark()) {
    hideContextMenu()
    ui.canvas.focus({ preventScroll: true })
  } else {
    hideContextMenu()
  }
})
document.addEventListener(
  'pointerdown',
  (event) => {
    if (ui.contextMenu.hidden) return
    if (event.target instanceof Node && ui.contextMenu.contains(event.target)) return
    hideContextMenu()
  },
  true,
)
document.addEventListener('focusin', (event) => {
  if (ui.contextMenu.hidden) return
  if (event.target instanceof Node && ui.contextMenu.contains(event.target)) return
  hideContextMenu()
})
ui.stage.addEventListener('scroll', hideContextMenu, { passive: true })
window.addEventListener('blur', hideContextMenu)
window.addEventListener('resize', hideContextMenu)
ui.copy.addEventListener('click', () => void copyShot())
ui.download.addEventListener('click', () => void downloadShot())
ui.remove.addEventListener('click', () => {
  if (sources.length > 0 && !window.confirm('Remove all images?')) return
  removePhotos()
})
ui.upload.addEventListener('click', () => {
  commitTextEdit()
  ui.file.click()
})
ui.pickImage.addEventListener('click', () => ui.file.click())
ui.file.addEventListener('change', () => {
  const files = Array.from(ui.file.files ?? [])
  ui.file.value = ''
  if (files.length > 0) void loadFiles(files, 'upload')
})
document.addEventListener('paste', (event) => {
  if (!standalone) return
  const files = clipboardImages(event)
  if (files.length > 0) {
    event.preventDefault()
    void loadFiles(files, 'paste')
    return
  }
  if (textEdit || isTextEditingTarget(event.target)) return
  if (elementClipboard && layout) {
    event.preventDefault()
    pasteMark()
    ui.canvas.focus({ preventScroll: true })
  }
})

if (standalone) {
  ui.upload.hidden = false
  ui.filename.textContent = 'No image loaded'
  ui.emptyTitle.textContent = 'Upload or paste images'
  ui.emptyText.textContent =
    'Choose one or more images from your computer, or paste from your clipboard.'
  ui.emptyActions.hidden = false
  ui.pasteHint.hidden = false
}

glassMotion.playDealIn()

void load().catch((error) => {
  setStatus(error instanceof Error ? error.message : String(error), 'error')
  ui.empty.hidden = false
})
