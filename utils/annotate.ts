export type Box = {
  x: number
  y: number
  width: number
  height: number
}

export type Point = { x: number; y: number }

// Drag can start in any corner, so the box is normalised from the two points.
export function boxBetween(x1: number, y1: number, x2: number, y2: number): Box {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  }
}

// Two barbs at 30 degrees from the shaft, the same size as the given head.
export function arrowHead(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  size: number,
): [number, number][] {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const spread = Math.PI / 6
  return [
    [x2, y2],
    [x2 - size * Math.cos(angle - spread), y2 - size * Math.sin(angle - spread)],
    [x2 - size * Math.cos(angle + spread), y2 - size * Math.sin(angle + spread)],
  ]
}

export function clampPoint(x: number, y: number, width: number, height: number): Point {
  return {
    x: Math.min(Math.max(x, 0), width),
    y: Math.min(Math.max(y, 0), height),
  }
}

export function translatePoints(points: Point[], dx: number, dy: number): Point[] {
  return points.map((point) => ({ x: point.x + dx, y: point.y + dy }))
}

export function pointNearBoxEdge(box: Box, point: Point, tolerance: number): boolean {
  if (
    point.x < box.x - tolerance ||
    point.x > box.x + box.width + tolerance ||
    point.y < box.y - tolerance ||
    point.y > box.y + box.height + tolerance
  ) {
    return false
  }
  const innerWidth = box.width - tolerance * 2
  const innerHeight = box.height - tolerance * 2
  if (innerWidth <= 0 || innerHeight <= 0) return true
  const insideInner =
    point.x > box.x + tolerance &&
    point.x < box.x + box.width - tolerance &&
    point.y > box.y + tolerance &&
    point.y < box.y + box.height - tolerance
  return !insideInner
}

export function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lengthSq = dx * dx + dy * dy
  if (lengthSq === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.min(1, Math.max(0, ((px - x1) * dx + (py - y1) * dy) / lengthSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}
