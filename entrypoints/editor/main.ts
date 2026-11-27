import { browser } from 'wxt/browser'
import { arrowHead, boxBetween, clampPoint } from '../../utils/annotate'
import { SHOT_EDIT_KEY, type ShotEditPayload } from '../../utils/shot-edit'

type ShotTool = 'arrow' | 'box' | 'text' | 'blur'
type ShotDragMark = {
  tool: 'arrow' | 'box' | 'blur'
  color: string
  size: number
  x1: number
  y1: number
  x2: number
  y2: number
}
type ShotMark =
  | ShotDragMark
  | { tool: 'text'; color: string; size: number; x: number; y: number; text: string }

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
  text: el<HTMLInputElement>('text'),
  color: el<HTMLInputElement>('color'),
  undo: el<HTMLButtonElement>('undo'),
  reset: el<HTMLButtonElement>('reset'),
  copy: el<HTMLButtonElement>('copy'),
  download: el<HTMLButtonElement>('download'),
}

let payload: ShotEditPayload | null = null
let image: HTMLImageElement | null = null
let blurCanvas: HTMLCanvasElement | null = null
let marks: ShotMark[] = []
let activeTool: ShotTool = 'arrow'
let drag: { mark: ShotDragMark } | null = null
let statusTimer: number | null = null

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

// A small copy of the screenshot is the source for the blur tool. Redrawing it
// back at full size gives a mosaic that cannot be reversed from the PNG.
function pixelCanvas(source: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.naturalWidth / 10))
  canvas.height = Math.max(1, Math.round(source.naturalHeight / 10))
  canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

function strokeSize(): number {
  return Math.max(4, Math.round(ui.canvas.width / 120))
}

function fontSize(): number {
  return Math.max(18, Math.round(ui.canvas.width / 22))
}

function paintMark(ctx: CanvasRenderingContext2D, mark: ShotMark): void {
  ctx.save()
  ctx.strokeStyle = mark.color
  ctx.fillStyle = mark.color
  ctx.lineWidth = mark.size
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (mark.tool === 'text') {
    ctx.font = `600 ${mark.size}px Inter, system-ui, sans-serif`
    ctx.textBaseline = 'top'
    ctx.lineWidth = Math.max(2, mark.size / 7)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
    ctx.strokeText(mark.text, mark.x, mark.y)
    ctx.fillText(mark.text, mark.x, mark.y)
    ctx.restore()
    return
  }

  const box = boxBetween(mark.x1, mark.y1, mark.x2, mark.y2)
  if (mark.tool === 'blur') {
    if (!blurCanvas || box.width < 1 || box.height < 1) {
      ctx.restore()
      return
    }
    const scaleX = blurCanvas.width / ui.canvas.width
    const scaleY = blurCanvas.height / ui.canvas.height
    ctx.beginPath()
    ctx.rect(box.x, box.y, box.width, box.height)
    ctx.clip()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(
      blurCanvas,
      box.x * scaleX,
      box.y * scaleY,
      box.width * scaleX,
      box.height * scaleY,
      box.x,
      box.y,
      box.width,
      box.height,
    )
    ctx.restore()
    return
  }

  if (mark.tool === 'arrow') {
    ctx.beginPath()
    ctx.moveTo(mark.x1, mark.y1)
    ctx.lineTo(mark.x2, mark.y2)
    ctx.stroke()
    ctx.beginPath()
    for (const [x, y] of arrowHead(mark.x1, mark.y1, mark.x2, mark.y2, mark.size * 3.2)) {
      ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.strokeRect(box.x, box.y, box.width, box.height)
  }
  ctx.restore()
}

function draw(): void {
  const ctx = ui.canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, ui.canvas.width, ui.canvas.height)
  if (image) ctx.drawImage(image, 0, 0)
  for (const mark of marks) paintMark(ctx, mark)
  if (drag) paintMark(ctx, drag.mark)
  const empty = marks.length === 0
  ui.undo.disabled = empty
  ui.reset.disabled = empty
}

function point(event: PointerEvent): { x: number; y: number } {
  const rect = ui.canvas.getBoundingClientRect()
  return clampPoint(
    ((event.clientX - rect.left) / rect.width) * ui.canvas.width,
    ((event.clientY - rect.top) / rect.height) * ui.canvas.height,
    ui.canvas.width,
    ui.canvas.height,
  )
}

function selectTool(tool: ShotTool): void {
  activeTool = tool
  for (const button of ui.tools.querySelectorAll<HTMLButtonElement>('[data-shot-tool]')) {
    const active = button.dataset.shotTool === tool
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  if (tool === 'text') ui.text.focus()
}

function undo(): void {
  marks.pop()
  draw()
}

// Scale the canvas to the available stage, keeping the full-resolution bitmap
// for export. Pointer coordinates are mapped from the CSS box, so either size
// draws in the right place.
function fitCanvas(): void {
  if (!image) return
  const width = Math.max(1, ui.stage.clientWidth - 36)
  const height = Math.max(1, ui.stage.clientHeight - 36)
  const scale = Math.min(1, width / image.naturalWidth, height / image.naturalHeight)
  ui.canvas.style.width = `${Math.max(1, Math.round(image.naturalWidth * scale))}px`
  ui.canvas.style.height = `${Math.max(1, Math.round(image.naturalHeight * scale))}px`
}

async function load(): Promise<void> {
  const stored = (await browser.storage.local.get(SHOT_EDIT_KEY))[SHOT_EDIT_KEY] as
    | ShotEditPayload
    | undefined
  if (!stored?.dataUrl) {
    ui.empty.hidden = false
    return
  }

  const loaded = new Image()
  await new Promise<void>((resolve, reject) => {
    loaded.onload = () => resolve()
    loaded.onerror = () => reject(new Error('The screenshot could not be loaded'))
    loaded.src = stored.dataUrl
  })

  payload = stored
  image = loaded
  ui.canvas.width = loaded.naturalWidth
  ui.canvas.height = loaded.naturalHeight
  blurCanvas = pixelCanvas(loaded)
  draw()

  const type = stored.dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG'
  const size = `${loaded.naturalWidth.toLocaleString('en-US')} × ${loaded.naturalHeight.toLocaleString('en-US')}`
  ui.filename.textContent = stored.filename
  ui.meta.textContent = `${size} • ${type}`
  document.title = `Screenshot Editor - ${stored.filename}`
  ui.empty.hidden = true
  ui.workspace.hidden = false
  ui.copy.disabled = false
  ui.download.disabled = false
  fitCanvas()
}

function blob(): Promise<Blob | null> {
  return new Promise((resolve) => ui.canvas.toBlob(resolve, 'image/png'))
}

async function copyShot(): Promise<void> {
  const file = await blob()
  if (!file) return
  try {
    await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })])
    setStatus('Copied the annotated screenshot.', 'ok', 2500)
  } catch {
    setStatus('Copy failed. Use Download instead.', 'error')
  }
}

async function downloadShot(): Promise<void> {
  const file = await blob()
  if (!file || !payload) return
  const url = URL.createObjectURL(file)
  try {
    await browser.downloads.download({ url, filename: payload.filename, saveAs: false })
    setStatus(`Downloaded ${payload.filename}.`, 'ok', 3000)
  } catch {
    const link = document.createElement('a')
    link.href = url
    link.download = payload.filename
    link.click()
    setStatus(`Downloaded ${payload.filename}.`, 'ok', 3000)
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

ui.undo.addEventListener('click', undo)
ui.reset.addEventListener('click', () => {
  marks = []
  draw()
})

ui.canvas.addEventListener('pointerdown', (event) => {
  if (!image || event.button !== 0) return
  event.preventDefault()
  const start = point(event)
  if (activeTool === 'text') {
    const text = ui.text.value.trim()
    if (!text) {
      ui.text.focus()
      return
    }
    marks.push({
      tool: 'text',
      color: ui.color.value,
      size: fontSize(),
      x: start.x,
      y: start.y,
      text,
    })
    draw()
    return
  }
  drag = {
    mark: {
      tool: activeTool,
      color: ui.color.value,
      size: strokeSize(),
      x1: start.x,
      y1: start.y,
      x2: start.x,
      y2: start.y,
    },
  }
  ui.canvas.setPointerCapture(event.pointerId)
  draw()
})

ui.canvas.addEventListener('pointermove', (event) => {
  if (!drag) return
  const next = point(event)
  drag.mark.x2 = next.x
  drag.mark.y2 = next.y
  draw()
})

ui.canvas.addEventListener('pointerup', () => {
  if (!drag) return
  const mark = drag.mark
  drag = null
  const box = boxBetween(mark.x1, mark.y1, mark.x2, mark.y2)
  if (Math.max(box.width, box.height) >= 6) marks.push(mark)
  draw()
})

ui.canvas.addEventListener('pointercancel', () => {
  drag = null
  draw()
})

window.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
  if (event.target instanceof HTMLInputElement) return
  event.preventDefault()
  undo()
})

window.addEventListener('resize', fitCanvas)

ui.copy.addEventListener('click', () => void copyShot())
ui.download.addEventListener('click', () => void downloadShot())

void load().catch((error) => {
  setStatus(error instanceof Error ? error.message : String(error), 'error')
  ui.empty.hidden = false
})
