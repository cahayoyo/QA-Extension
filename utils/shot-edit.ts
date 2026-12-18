export const SHOT_EDIT_KEY = 'qa:shot-edit'
export const SHOT_IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const SHOT_IMAGE_MAX_SIDE = 16_384
export const SHOT_IMAGE_MAX_PIXELS = 40 * 1024 * 1024
export const SHOT_LAYOUT_GAP = 16
export const SHOT_LAYOUT_PADDING = 16
export const SHOT_LAYOUT_BACKGROUND = '#0d1220'

const SHOT_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'])

export type ShotEditPayload = {
  dataUrl: string
  filename: string
}

export type ShotImageSize = { width: number; height: number }
export type ShotPlacement = { x: number; y: number; width: number; height: number }
export type ShotLayout = {
  width: number
  height: number
  columns: number
  gap: number
  padding: number
  background: string | null
  placements: ShotPlacement[]
}

// One image stays native size with no frame. Multiple images go into a centered
// grid of uniform cells at native resolution, with a dark gap between them.
export function shotLayout(sizes: ShotImageSize[]): ShotLayout {
  if (sizes.length === 0) {
    return {
      width: 0,
      height: 0,
      columns: 0,
      gap: 0,
      padding: 0,
      background: null,
      placements: [],
    }
  }
  const only = sizes[0]
  if (sizes.length === 1 && only) {
    return {
      width: only.width,
      height: only.height,
      columns: 1,
      gap: 0,
      padding: 0,
      background: null,
      placements: [{ x: 0, y: 0, width: only.width, height: only.height }],
    }
  }
  const columns = Math.ceil(Math.sqrt(sizes.length))
  const rows = Math.ceil(sizes.length / columns)
  let cellWidth = 0
  let cellHeight = 0
  for (const size of sizes) {
    cellWidth = Math.max(cellWidth, size.width)
    cellHeight = Math.max(cellHeight, size.height)
  }
  const gridWidth = columns * cellWidth + (columns - 1) * SHOT_LAYOUT_GAP
  const width = gridWidth + SHOT_LAYOUT_PADDING * 2
  const height = rows * cellHeight + (rows - 1) * SHOT_LAYOUT_GAP + SHOT_LAYOUT_PADDING * 2
  const placements = sizes.map((size, index) => {
    const row = Math.floor(index / columns)
    const column = index % columns
    const rowCount = Math.min(columns, sizes.length - row * columns)
    const rowWidth = rowCount * cellWidth + (rowCount - 1) * SHOT_LAYOUT_GAP
    const rowLeft = SHOT_LAYOUT_PADDING + Math.floor((gridWidth - rowWidth) / 2)
    const cellX = rowLeft + column * (cellWidth + SHOT_LAYOUT_GAP)
    const cellY = SHOT_LAYOUT_PADDING + row * (cellHeight + SHOT_LAYOUT_GAP)
    return {
      x: cellX + Math.floor((cellWidth - size.width) / 2),
      y: cellY + Math.floor((cellHeight - size.height) / 2),
      width: size.width,
      height: size.height,
    }
  })
  return {
    width,
    height,
    columns,
    gap: SHOT_LAYOUT_GAP,
    padding: SHOT_LAYOUT_PADDING,
    background: SHOT_LAYOUT_BACKGROUND,
    placements,
  }
}

export function clampPlacement(
  placement: ShotPlacement,
  x: number,
  y: number,
  frame: ShotImageSize,
): { x: number; y: number } {
  return {
    x: Math.min(Math.max(0, x), Math.max(0, frame.width - placement.width)),
    y: Math.min(Math.max(0, y), Math.max(0, frame.height - placement.height)),
  }
}

// Carries manual placement edits for existing images into a newly computed
// grid layout. Each existing placement keeps its offset and size relative to
// the auto placement it used to occupy; new images keep their auto placement.
export function carryShotLayout(
  previous: ShotLayout,
  previousSizes: ShotImageSize[],
  next: ShotLayout,
): ShotLayout {
  if (previous.placements.length === 0) return next
  const previousAuto = shotLayout(previousSizes)
  const placements = next.placements.map((nextAuto, index) => {
    const old = previous.placements[index]
    const oldAuto = previousAuto.placements[index]
    if (!old || !oldAuto) return nextAuto
    if (
      ![
        old.x,
        old.y,
        old.width,
        old.height,
        oldAuto.x,
        oldAuto.y,
        nextAuto.x,
        nextAuto.y,
      ].every(Number.isFinite)
    ) {
      return nextAuto
    }
    const width = old.width
    const height = old.height
    const rawX = nextAuto.x + (old.x - oldAuto.x)
    const rawY = nextAuto.y + (old.y - oldAuto.y)
    const clamped = clampPlacement({ x: rawX, y: rawY, width, height }, rawX, rawY, next)
    return { x: clamped.x, y: clamped.y, width, height }
  })
  return { ...next, placements }
}

export type ShotCorner = 'nw' | 'ne' | 'sw' | 'se'
export const SHOT_PLACEMENT_MIN_SIZE = 32

export function cornerPoint(
  placement: ShotPlacement,
  corner: ShotCorner,
): { x: number; y: number } {
  return {
    x: corner === 'ne' || corner === 'se' ? placement.x + placement.width : placement.x,
    y: corner === 'sw' || corner === 'se' ? placement.y + placement.height : placement.y,
  }
}

// Resizes from one corner with the opposite corner fixed, preserving the
// starting aspect ratio and keeping the result inside the frame.
export function resizePlacement(
  start: ShotPlacement,
  corner: ShotCorner,
  dx: number,
  dy: number,
  frame: ShotImageSize,
  minSize = SHOT_PLACEMENT_MIN_SIZE,
): ShotPlacement {
  if (start.width <= 0 || start.height <= 0) return { ...start }
  const right = corner === 'ne' || corner === 'se'
  const bottom = corner === 'sw' || corner === 'se'
  const signX = right ? 1 : -1
  const signY = bottom ? 1 : -1
  const proposedWidth = start.width + signX * dx
  const proposedHeight = start.height + signY * dy
  const denom = start.width * start.width + start.height * start.height
  let scale = (proposedWidth * start.width + proposedHeight * start.height) / denom

  const safeMin = Number.isFinite(minSize) ? Math.max(0, minSize) : SHOT_PLACEMENT_MIN_SIZE
  const minWidth = Math.min(safeMin, start.width)
  const minHeight = Math.min(safeMin, start.height)
  const minScale = Math.max(minWidth / start.width, minHeight / start.height)
  const availableWidth = right ? frame.width - start.x : start.x + start.width
  const availableHeight = bottom ? frame.height - start.y : start.y + start.height
  const maxScale = Math.min(
    Math.max(0, availableWidth) / start.width,
    Math.max(0, availableHeight) / start.height,
  )
  scale = Math.min(Math.max(scale, minScale), Math.max(minScale, maxScale))

  const width = start.width * scale
  const height = start.height * scale
  let x = right ? start.x : start.x + start.width - width
  let y = bottom ? start.y : start.y + start.height - height
  // Guard against the frame edge drifting by floating-point rounding.
  if (x < 0) x = 0
  if (y < 0) y = 0
  if (x + width > frame.width) x = Math.max(0, frame.width - width)
  if (y + height > frame.height) y = Math.max(0, frame.height - height)
  return { x, y, width, height }
}

export function imageFileError(mime: string, size: number): string {
  if (!SHOT_IMAGE_TYPES.has(mime.toLowerCase()) || size <= 0) {
    return 'Choose a PNG, JPG, WebP, or GIF image.'
  }
  if (size > SHOT_IMAGE_MAX_BYTES) return 'Image must be 10 MB or smaller.'
  return ''
}

export function imageDimensionError(width: number, height: number): string {
  if (width <= 0 || height <= 0) return 'The image could not be loaded.'
  if (
    width > SHOT_IMAGE_MAX_SIDE ||
    height > SHOT_IMAGE_MAX_SIDE ||
    width * height > SHOT_IMAGE_MAX_PIXELS
  ) {
    return 'Image is too large to edit.'
  }
  return ''
}

// The editor always exports PNG, so uploaded JPG/WebP names get a matching extension.
export function pngFilename(name: string, fallback = 'image'): string {
  const leaf = name.split(/[\\/]/).pop() ?? ''
  const base = leaf
    .replace(/\.[^.]*$/, '')
    .replace(/[<>:"|?*\u0000-\u001f]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim()
  return `${base || fallback}.png`
}

export function imageTypeLabel(dataUrl: string): string {
  const subtype = /^data:image\/([a-z0-9.+-]+)/i.exec(dataUrl)?.[1]?.toLowerCase()
  if (subtype === 'jpeg' || subtype === 'jpg') return 'JPEG'
  if (subtype === 'svg+xml') return 'SVG'
  return subtype ? subtype.toUpperCase() : 'PNG'
}
