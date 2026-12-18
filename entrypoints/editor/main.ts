import { browser } from 'wxt/browser'
import {
  arrowHead,
  boxBetween,
  clampPoint,
  distanceToSegment,
  pointNearBoxEdge,
  translatePoints,
  type Box,
} from '../../utils/annotate'
import {
  SHOT_EDIT_KEY,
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

type ShotDrawTool = 'arrow' | 'line' | 'box' | 'text' | 'blur'
type ShotTool = 'select' | ShotDrawTool
type ShotSource = {
  image: HTMLImageElement
  dataUrl: string
  filename: string
}
type ShotDragMark = {
  tool: 'arrow' | 'line' | 'box'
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
type ShotMark = ShotDragMark | ShotBlurMark | ShotTextMark
type MarkEditSnapshot = { level: number; size: number; color: string | null }
type MarkPosition =
  | { tool: 'arrow' | 'line' | 'box'; x1: number; y1: number; x2: number; y2: number }
  | { tool: 'text'; x: number; y: number }
  | { tool: 'blur'; points: { x: number; y: number }[] }
type HistoryAction =
  | { type: 'add'; mark: ShotMark }
  | { type: 'edit'; mark: ShotMark; before: MarkEditSnapshot }
  | { type: 'move'; mark: ShotMark; before: MarkPosition }
  | { type: 'text'; mark: ShotTextMark; before: string }
  | { type: 'photo'; placement: ShotPlacement; before: { x: number; y: number } }
  | { type: 'resize'; placement: ShotPlacement; before: ShotPlacement }
  | { type: 'remove'; mark: ShotMark; index: number }
type ActiveEdit = { mark: ShotMark; control: 'size' | 'color' }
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
const PHOTO_CORNERS: ShotCorner[] = ['nw', 'ne', 'sw', 'se']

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
  reset: el<HTMLButtonElement>('reset'),
  removeSelected: el<HTMLButtonElement>('remove-selected'),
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
}

const standalone = new URLSearchParams(window.location.search).get('standalone') === '1'
let sources: ShotSource[] = []
let layout: ShotLayout | null = null
let frameFilename = ''
let blurCanvas: HTMLCanvasElement | null = null
let marks: ShotMark[] = []
let history: HistoryAction[] = []
let activeEdit: ActiveEdit | null = null
let textEdit: TextEdit | null = null
let activeTool: ShotTool = 'arrow'
const toolSizes: Record<ShotDrawTool, number> = { arrow: 2, line: 2, box: 2, text: 4, blur: 5 }
let selectedMark: ShotMark | null = null
let selectedPhoto: ShotPlacement | null = null
let lastTextClick: { mark: ShotTextMark; time: number; x: number; y: number } | null = null
let drag: { mark: ShotDragMark | ShotBlurMark } | null = null
let moveDrag: MoveDrag | null = null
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
  } else {
    level = toolSizes[activeTool]
    tool = activeTool
    toolSizes[activeTool] = Math.min(10, Math.max(1, Math.round(level)))
  }
  level = Math.min(10, Math.max(1, Math.round(level)))
  ui.size.min = '1'
  ui.size.max = '10'
  ui.size.value = String(level)
  ui.sizeValue.textContent = String(level)
  ui.size.setAttribute('aria-label', `${tool ?? 'annotation'} size`)
}

function syncSelectionControls(): void {
  syncSizeControl()
  const selecting = activeTool === 'select'
  ui.removeSelected.disabled = !(selecting && selectedMark)
  ui.size.disabled = selecting && !selectedMark
  ui.color.disabled = selecting && (!selectedMark || selectedMark.tool === 'blur')
  if (selecting && selectedMark && selectedMark.tool !== 'blur') {
    ui.color.value = selectedMark.color
  }
}

function resetToolSizes(): void {
  toolSizes.arrow = 2
  toolSizes.line = 2
  toolSizes.box = 2
  toolSizes.text = 4
  toolSizes.blur = 5
  syncSelectionControls()
}

function snapshotMark(mark: ShotMark): MarkEditSnapshot {
  return {
    level: mark.level,
    size: mark.size,
    color: mark.tool === 'blur' ? null : mark.color,
  }
}

function closeEdit(): void {
  activeEdit = null
}

function beginEdit(mark: ShotMark, control: 'size' | 'color'): void {
  if (activeEdit && activeEdit.mark === mark && activeEdit.control === control) return
  const before = snapshotMark(mark)
  activeEdit = { mark, control }
  history.push({ type: 'edit', mark, before })
}

function snapshotPosition(mark: ShotMark): MarkPosition {
  if (mark.tool === 'blur') {
    return { tool: 'blur', points: mark.points.map((item) => ({ x: item.x, y: item.y })) }
  }
  if (mark.tool === 'text') return { tool: 'text', x: mark.x, y: mark.y }
  return { tool: mark.tool, x1: mark.x1, y1: mark.y1, x2: mark.x2, y2: mark.y2 }
}

function applyPosition(mark: ShotMark, before: MarkPosition, dx: number, dy: number): void {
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
  if (before.tool !== 'arrow' && before.tool !== 'line' && before.tool !== 'box') return
  mark.x1 = before.x1 + dx
  mark.y1 = before.y1 + dy
  mark.x2 = before.x2 + dx
  mark.y2 = before.y2 + dy
}

function cancelMoveDrag(): void {
  if (!moveDrag) return
  if (moveDrag.moved) applyPosition(moveDrag.mark, moveDrag.before, 0, 0)
  const pointerId = moveDrag.pointerId
  moveDrag = null
  if (ui.canvas.hasPointerCapture(pointerId)) ui.canvas.releasePointerCapture(pointerId)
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
    ctx.clip(blurBrushPath(mark))
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(blurCanvas, 0, 0, ui.canvas.width, ui.canvas.height)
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
  return Math.max(4, ui.canvas.width / 400)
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

function markBounds(mark: ShotMark): Box {
  const pad = selectionPadding()
  if (mark.tool === 'arrow') {
    return boundsOfPoints(
      [
        { x: mark.x1, y: mark.y1 },
        { x: mark.x2, y: mark.y2 },
        ...arrowHead(mark.x1, mark.y1, mark.x2, mark.y2, mark.size * 3.2).map(
          ([x, y]) => ({ x, y }),
        ),
      ],
      mark.size / 2 + pad,
    )
  }
  if (mark.tool === 'line') {
    return expandBox(boxBetween(mark.x1, mark.y1, mark.x2, mark.y2), mark.size / 2 + pad)
  }
  if (mark.tool === 'box') {
    return expandBox(boxBetween(mark.x1, mark.y1, mark.x2, mark.y2), mark.size / 2 + pad)
  }
  if (mark.tool === 'text') {
    return expandBox(textBox(mark), pad)
  }
  if (mark.tool === 'blur') {
    return boundsOfPoints(mark.points, mark.size / 2 + pad)
  }
  return { x: 0, y: 0, width: 0, height: 0 }
}

function drawSelection(ctx: CanvasRenderingContext2D): void {
  if (!selectedMark || activeTool !== 'select') return
  const box = markBounds(selectedMark)
  const dash = Math.max(6, ui.canvas.width / 140)
  const width = Math.max(2, ui.canvas.width / 500)
  ctx.save()
  ctx.setLineDash([dash, dash * 0.65])
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)'
  ctx.lineWidth = width + Math.max(2, width)
  ctx.strokeRect(box.x, box.y, box.width, box.height)
  ctx.strokeStyle = '#c4b5fd'
  ctx.lineWidth = width
  ctx.strokeRect(box.x, box.y, box.width, box.height)
  ctx.restore()
}

function photoHandleSize(): number {
  const rect = ui.canvas.getBoundingClientRect()
  const scale = rect.width > 0 ? ui.canvas.width / rect.width : 1
  return Math.max(ui.canvas.width / 80, 11 * scale)
}

function drawPhotoSelection(ctx: CanvasRenderingContext2D): void {
  if (activeTool !== 'select' || !selectedPhoto || !layout) return
  if (!layout.placements.includes(selectedPhoto)) return
  const place = selectedPhoto
  const lineWidth = Math.max(2, ui.canvas.width / 500)
  const side = photoHandleSize()
  ctx.save()
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
  ctx.lineWidth = lineWidth + 2
  ctx.strokeRect(place.x, place.y, place.width, place.height)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = lineWidth
  ctx.strokeRect(place.x, place.y, place.width, place.height)
  ctx.fillStyle = '#38bdf8'
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)'
  ctx.lineWidth = Math.max(1.5, lineWidth / 1.5)
  for (const corner of PHOTO_CORNERS) {
    const center = cornerPoint(place, corner)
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
  ctx.clearRect(0, 0, ui.canvas.width, ui.canvas.height)
  if (!layout) return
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
  if (drag) paintMark(ctx, drag.mark)
  drawSelection(ctx)
  drawPhotoSelection(ctx)
  const empty = marks.length === 0
  ui.undo.disabled = history.length === 0
  ui.reset.disabled = empty
  ui.remove.disabled = sources.length === 0
  ui.removeSelected.disabled = !(activeTool === 'select' && selectedMark)
}

function hitTolerance(): number {
  const rect = ui.canvas.getBoundingClientRect()
  const scale = rect.width > 0 ? ui.canvas.width / rect.width : 1
  return Math.max(6, 8 * scale)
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
  const half = photoHandleSize() / 2 + hitTolerance() / 2
  for (const corner of PHOTO_CORNERS) {
    const center = cornerPoint(selectedPhoto, corner)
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

function rawPoint(event: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = ui.canvas.getBoundingClientRect()
  return {
    x: ((event.clientX - rect.left) / rect.width) * ui.canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * ui.canvas.height,
  }
}

function point(event: { clientX: number; clientY: number }): { x: number; y: number } {
  const next = rawPoint(event)
  return clampPoint(next.x, next.y, ui.canvas.width, ui.canvas.height)
}

function moveThreshold(): number {
  const rect = ui.canvas.getBoundingClientRect()
  const scale = rect.width > 0 ? ui.canvas.width / rect.width : 1
  return Math.max(2, 3 * scale)
}

function syncTextEditor(): void {
  if (!textEdit) return
  const canvas = ui.canvas
  const edit = textEdit
  const value = ui.textEditor.value
  const scaleX = canvas.width > 0 ? canvas.clientWidth / canvas.width : 1
  const scaleY = canvas.height > 0 ? canvas.clientHeight / canvas.height : 1
  const target =
    edit.mode === 'edit' && edit.mark
      ? { color: edit.mark.color, size: edit.mark.size, x: edit.mark.x, y: edit.mark.y }
      : { color: edit.color, size: edit.size, x: edit.x, y: edit.y }
  const left = canvas.offsetLeft + canvas.clientLeft + target.x * scaleX
  const top = canvas.offsetTop + canvas.clientTop + target.y * scaleY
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
      history.push({ type: 'add', mark })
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
      history.push({ type: 'text', mark, before: edit.beforeText })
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
  commitTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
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

function undo(): void {
  commitTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  closeEdit()
  lastTextClick = null
  const action = history.pop()
  if (!action) {
    draw()
    return
  }
  if (action.type === 'add') {
    const index = marks.indexOf(action.mark)
    if (index !== -1) marks.splice(index, 1)
    if (selectedMark === action.mark) selectedMark = null
  } else if (action.type === 'edit') {
    action.mark.level = action.before.level
    action.mark.size = action.before.size
    if (action.before.color !== null && action.mark.tool !== 'blur') {
      action.mark.color = action.before.color
    }
  } else if (action.type === 'text') {
    action.mark.text = action.before
  } else if (action.type === 'resize') {
    action.placement.x = action.before.x
    action.placement.y = action.before.y
    action.placement.width = action.before.width
    action.placement.height = action.before.height
    if (layout) blurCanvas = pixelCanvas(sources, layout)
  } else if (action.type === 'photo') {
    action.placement.x = action.before.x
    action.placement.y = action.before.y
    if (layout) blurCanvas = pixelCanvas(sources, layout)
  } else if (action.type === 'remove') {
    marks.splice(Math.min(action.index, marks.length), 0, action.mark)
  } else {
    applyPosition(action.mark, action.before, 0, 0)
  }
  if (selectedPhoto && (!layout || !layout.placements.includes(selectedPhoto))) {
    selectedPhoto = null
  }
  syncSelectionControls()
  draw()
}

function removeSelected(): void {
  if (activeTool !== 'select' || !selectedMark) return
  commitTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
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
  history.push({ type: 'remove', mark, index })
  selectedMark = null
  syncSelectionControls()
  draw()
}

// Scale the canvas to the available stage, keeping the full-resolution bitmap
// for export. Pointer coordinates are mapped from the CSS box, so either size
// draws in the right place.
function fitCanvas(): void {
  if (!layout) return
  const width = Math.max(1, ui.stage.clientWidth - 36)
  const height = Math.max(1, ui.stage.clientHeight - 36)
  const scale = Math.min(1, width / layout.width, height / layout.height)
  ui.canvas.style.width = `${Math.max(1, Math.round(layout.width * scale))}px`
  ui.canvas.style.height = `${Math.max(1, Math.round(layout.height * scale))}px`
  syncTextEditor()
}

function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const loaded = new Image()
    loaded.onload = () => resolve(loaded)
    loaded.onerror = () => reject(new Error('The image could not be loaded'))
    loaded.src = dataUrl
  })
}

function applySources(
  nextSources: ShotSource[],
  nextLayout: ShotLayout,
  addedCount: number,
): void {
  cancelTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  closeEdit()
  lastTextClick = null
  sources = nextSources
  layout = nextLayout
  marks = []
  history = []
  selectedMark = null
  selectedPhoto = null
  drag = null
  ui.canvas.width = nextLayout.width
  ui.canvas.height = nextLayout.height
  resetToolSizes()
  blurCanvas = pixelCanvas(nextSources, nextLayout)
  draw()

  const first = nextSources[0]
  frameFilename =
    nextSources.length > 1
      ? comparisonFilename(nextSources.length)
      : (first?.filename ?? 'image.png')
  const size = `${nextLayout.width.toLocaleString('en-US')} × ${nextLayout.height.toLocaleString('en-US')}`
  ui.filename.textContent = frameFilename
  ui.meta.textContent =
    nextSources.length > 1
      ? `${size} • ${nextSources.length} images`
      : `${size} • ${imageTypeLabel(first?.dataUrl ?? '')}`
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
  fitCanvas()
}

function removePhotos(): void {
  loadGeneration++
  cancelTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  closeEdit()
  lastTextClick = null
  clearStatus()
  sources = []
  layout = null
  frameFilename = ''
  blurCanvas = null
  marks = []
  history = []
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
  if (
    sources.length > 0 &&
    marks.length > 0 &&
    !window.confirm('Add image(s) and discard annotations?')
  ) {
    return
  }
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
    const nextSources = [...sources, ...loaded]
    const nextLayout = shotLayout(
      nextSources.map((item) => ({
        width: item.image.naturalWidth,
        height: item.image.naturalHeight,
      })),
    )
    const frameError = imageDimensionError(nextLayout.width, nextLayout.height)
    if (frameError) throw new Error(frameError)
    applySources(nextSources, nextLayout, loaded.length)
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
    canvas.width = ui.canvas.width
    canvas.height = ui.canvas.height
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

ui.tools.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('[data-shot-tool]')
  const tool = button?.dataset.shotTool as ShotTool | undefined
  if (tool) selectTool(tool)
})

ui.size.addEventListener('input', () => {
  commitTextEdit()
  const value = Number(ui.size.value)
  if (!Number.isFinite(value)) return
  const level = Math.min(10, Math.max(1, Math.round(value)))
  ui.sizeValue.textContent = String(level)
  if (activeTool === 'select') {
    if (!selectedMark) return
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
ui.removeSelected.addEventListener('click', removeSelected)
ui.reset.addEventListener('click', () => {
  cancelTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  closeEdit()
  lastTextClick = null
  marks = []
  history = []
  selectedMark = null
  selectedPhoto = null
  syncSelectionControls()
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
  } else if (event.key === 'Escape') {
    event.preventDefault()
    cancelTextEdit()
  }
})

ui.textEditor.addEventListener('blur', () => {
  if (textEdit) commitTextEdit()
})

ui.canvas.addEventListener('pointerdown', (event) => {
  if (!layout || event.button !== 0) return
  commitTextEdit()
  cancelMoveDrag()
  cancelPhotoDrag()
  cancelPhotoResize()
  closeEdit()
  event.preventDefault()
  const start = point(event)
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
  if (activeTool === 'text') {
    startNewText(start.x, start.y)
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
    applyPosition(moveDrag.mark, moveDrag.before, dx, dy)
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
  if (photoResize) {
    if (event.pointerId !== photoResize.pointerId) return
    const resize = photoResize
    photoResize = null
    if (!samePlacement(resize.placement, resize.before)) {
      history.push({
        type: 'resize',
        placement: resize.placement,
        before: resize.before,
      })
    }
    if (ui.canvas.hasPointerCapture(event.pointerId)) {
      ui.canvas.releasePointerCapture(event.pointerId)
    }
    draw()
    return
  }
  if (photoDrag) {
    if (event.pointerId !== photoDrag.pointerId) return
    const photo = photoDrag
    photoDrag = null
    if (photo.placement.x !== photo.beforeX || photo.placement.y !== photo.beforeY) {
      history.push({
        type: 'photo',
        placement: photo.placement,
        before: { x: photo.beforeX, y: photo.beforeY },
      })
    }
    draw()
    return
  }
  if (moveDrag) {
    if (event.pointerId !== moveDrag.pointerId) return
    const move = moveDrag
    moveDrag = null
    if (move.moved) history.push({ type: 'move', mark: move.mark, before: move.before })
    draw()
    return
  }
  if (!drag) return
  const mark = drag.mark
  drag = null
  if (mark.tool === 'blur') {
    marks.push(mark)
    history.push({ type: 'add', mark })
  } else {
    const box = boxBetween(mark.x1, mark.y1, mark.x2, mark.y2)
    if (Math.max(box.width, box.height) >= 6) {
      marks.push(mark)
      history.push({ type: 'add', mark })
    }
  }
  draw()
})

ui.canvas.addEventListener('pointercancel', (event) => {
  if (photoResize) {
    if (event.pointerId !== photoResize.pointerId) return
    cancelPhotoResize()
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

window.addEventListener('keydown', (event) => {
  if (event.target === ui.textEditor) return
  if (
    event.key === 'Enter' &&
    !event.ctrlKey &&
    !event.metaKey &&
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
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
  event.preventDefault()
  undo()
})

window.addEventListener('resize', fitCanvas)

ui.copy.addEventListener('click', () => void copyShot())
ui.download.addEventListener('click', () => void downloadShot())
ui.remove.addEventListener('click', removePhotos)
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
  if (files.length === 0) return
  event.preventDefault()
  void loadFiles(files, 'paste')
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

void load().catch((error) => {
  setStatus(error instanceof Error ? error.message : String(error), 'error')
  ui.empty.hidden = false
})
