import type { Box, Point } from './annotate'

export type StepLike = { tool: string }

export function stepNumber(marks: readonly StepLike[], mark: StepLike): number {
  const index = marks.indexOf(mark)
  if (index === -1 || mark.tool !== 'step') return 0
  let count = 0
  for (let i = 0; i <= index; i++) {
    if (marks[i]!.tool === 'step') count++
  }
  return count
}

export function contrastInk(hex: string): string {
  const raw = hex.trim().replace(/^#/, '')
  let r: number
  let g: number
  let b: number
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    r = parseInt(raw[0]! + raw[0]!, 16)
    g = parseInt(raw[1]! + raw[1]!, 16)
    b = parseInt(raw[2]! + raw[2]!, 16)
  } else if (/^[0-9a-f]{6}$/i.test(raw)) {
    r = parseInt(raw.slice(0, 2), 16)
    g = parseInt(raw.slice(2, 4), 16)
    b = parseInt(raw.slice(4, 6), 16)
  } else {
    return '#ffffff'
  }
  const luminance = (r * 299 + g * 587 + b * 114) / 1000
  return luminance >= 150 ? '#0b0f18' : '#ffffff'
}

export function clampPointInBox(x: number, y: number, box: Box): Point {
  return {
    x: Math.min(Math.max(x, box.x), box.x + box.width),
    y: Math.min(Math.max(y, box.y), box.y + box.height),
  }
}

export function intersectBox(a: Box, b: Box): Box {
  const x1 = Math.max(a.x, b.x)
  const y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.width, b.x + b.width)
  const y2 = Math.min(a.y + a.height, b.y + b.height)
  const width = x2 - x1
  const height = y2 - y1
  if (width <= 0 || height <= 0) return { x: x1, y: y1, width: 0, height: 0 }
  return { x: x1, y: y1, width, height }
}

export function clampShift(extent: Box, dx: number, dy: number, bounds: Box): Point {
  const clampAxis = (pos: number, size: number, delta: number, min: number, max: number): number => {
    if (size > max - min) return min + (max - min) / 2 - (pos + size / 2)
    return Math.min(Math.max(delta, min - pos), max - (pos + size))
  }
  return {
    x: clampAxis(extent.x, extent.width, dx, bounds.x, bounds.x + bounds.width),
    y: clampAxis(extent.y, extent.height, dy, bounds.y, bounds.y + bounds.height),
  }
}

export const ZOOM_STEPS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]
export const MIN_ZOOM = 0.05
export const MAX_ZOOM = 8

export function fitZoom(
  view: { width: number; height: number },
  stageWidth: number,
  stageHeight: number,
  padding = 36,
): number {
  if (!Number.isFinite(view.width) || !Number.isFinite(view.height) || view.width <= 0 || view.height <= 0) {
    return 1
  }
  const availW = Math.max(1, stageWidth - padding * 2)
  const availH = Math.max(1, stageHeight - padding * 2)
  return Math.min(1, availW / view.width, availH / view.height)
}

export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return 1
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale))
}

export function nextZoom(current: number, direction: 'in' | 'out', fitScale: number): number {
  void fitScale
  const eps = 1e-6
  const value = Number.isFinite(current) && current > 0 ? current : 1
  if (direction === 'in') {
    const next = ZOOM_STEPS.find((step) => step > value + eps)
    return clampZoom(next ?? value * 1.25)
  }
  for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) {
    const step = ZOOM_STEPS[i]!
    if (step < value - eps) return clampZoom(step)
  }
  return clampZoom(value / 1.25)
}

export type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se'

// Uniformly scales `start` around the corner opposite `corner` so the dragged
// corner follows the pointer delta projected onto the original diagonal.
export function scaleBoxFromCorner(
  start: Box,
  corner: ResizeCorner,
  dx: number,
  dy: number,
  bounds: Box,
  minScale = 0.05,
): { box: Box; scale: number } {
  if (
    !Number.isFinite(start.width) ||
    !Number.isFinite(start.height) ||
    start.width <= 0 ||
    start.height <= 0
  ) {
    return { box: { ...start }, scale: 1 }
  }
  const xSign = corner === 'ne' || corner === 'se' ? 1 : -1
  const ySign = corner === 'sw' || corner === 'se' ? 1 : -1
  const anchorX = xSign === 1 ? start.x : start.x + start.width
  const anchorY = ySign === 1 ? start.y : start.y + start.height

  const rawScale =
    1 +
    (xSign * start.width * dx + ySign * start.height * dy) /
      (start.width * start.width + start.height * start.height)
  const safeMin = Number.isFinite(minScale) ? minScale : 0.05
  const availableWidth =
    xSign === 1 ? bounds.x + bounds.width - anchorX : anchorX - bounds.x
  const availableHeight =
    ySign === 1 ? bounds.y + bounds.height - anchorY : anchorY - bounds.y
  const maxScale = Math.max(
    1,
    safeMin,
    Math.min(availableWidth / start.width, availableHeight / start.height),
  )
  const scale = Math.min(Math.max(rawScale, safeMin), maxScale)
  if (scale === 1) return { box: { ...start }, scale: 1 }

  const width = start.width * scale
  const height = start.height * scale
  return {
    box: {
      x: xSign === 1 ? anchorX : anchorX - width,
      y: ySign === 1 ? anchorY : anchorY - height,
      width,
      height,
    },
    scale,
  }
}
