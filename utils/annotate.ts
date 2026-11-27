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
