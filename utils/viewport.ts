export type Rect = { left: number; top: number; width: number; height: number }

export type ViewportDisplay = {
  bounds: Rect
  workArea: Rect
}

export type ViewportSnapshot = Rect & { windowId: number; state: string }

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function intersects(a: Rect, b: Rect): boolean {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  )
}

// Chrome refuses window bounds that are less than 50% inside the visible
// displays ("Invalid value for bounds..."). Saved bounds go stale when the
// window was snapped or maximized and the snapshot keeps the old position, so
// clamp the restored rectangle into the work area of the display it belongs to
// (or the first display when that monitor is gone).
export function fitWindowBounds(bounds: Rect, displays: ViewportDisplay[]): Rect {
  const area = (displays.find((display) => intersects(bounds, display.bounds)) ?? displays[0])
    ?.workArea
  if (!area) return bounds

  const width = clamp(bounds.width, 1, area.width)
  const height = clamp(bounds.height, 1, area.height)
  return {
    left: clamp(bounds.left, area.left, area.left + area.width - width),
    top: clamp(bounds.top, area.top, area.top + area.height - height),
    width,
    height,
  }
}
