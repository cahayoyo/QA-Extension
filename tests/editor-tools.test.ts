import assert from 'node:assert/strict'
import {
  clampPointInBox,
  clampShift,
  clampZoom,
  contrastInk,
  fitZoom,
  intersectBox,
  MAX_ZOOM,
  MIN_ZOOM,
  nextZoom,
  scaleBoxFromCorner,
  stepNumber,
  ZOOM_STEPS,
  type ResizeCorner,
} from '../utils/editor-tools.ts'

const marks = [
  { tool: 'box', id: 1 },
  { tool: 'step', id: 2 },
  { tool: 'arrow', id: 3 },
  { tool: 'step', id: 4 },
  { tool: 'step', id: 5 },
]
assert.equal(stepNumber(marks, marks[1]!), 1)
assert.equal(stepNumber(marks, marks[0]!), 0)
assert.equal(stepNumber(marks, marks[2]!), 0)
assert.equal(stepNumber(marks, { tool: 'step' }), 0)
marks.splice(1, 1)
assert.equal(stepNumber(marks, marks[1]!), 0)
assert.equal(stepNumber(marks, marks[2]!), 1)
assert.equal(stepNumber(marks, marks[3]!), 2)

assert.equal(contrastInk('#ffffff'), '#0b0f18')
assert.equal(contrastInk('#fff'), '#0b0f18')
assert.equal(contrastInk('fff'), '#0b0f18')
assert.equal(contrastInk('#000000'), '#ffffff')
assert.equal(contrastInk('#0b0f18'), '#ffffff')
assert.equal(contrastInk('#777'), '#ffffff')
assert.equal(contrastInk('#ffff00'), '#0b0f18')
assert.equal(contrastInk('not-a-color'), '#ffffff')
assert.equal(contrastInk(''), '#ffffff')
assert.equal(contrastInk('#12345'), '#ffffff')

const box = { x: 10, y: 20, width: 100, height: 50 }
assert.deepEqual(clampPointInBox(5, 25, box), { x: 10, y: 25 })
assert.deepEqual(clampPointInBox(60, 30, box), { x: 60, y: 30 })
assert.deepEqual(clampPointInBox(200, 300, box), { x: 110, y: 70 })

assert.deepEqual(
  intersectBox({ x: 0, y: 0, width: 50, height: 50 }, { x: 25, y: 10, width: 50, height: 20 }),
  { x: 25, y: 10, width: 25, height: 20 },
)
assert.deepEqual(
  intersectBox({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 20, width: 5, height: 5 }),
  { x: 20, y: 20, width: 0, height: 0 },
)
assert.deepEqual(
  intersectBox({ x: 30, y: 0, width: 10, height: 10 }, { x: 0, y: 0, width: 10, height: 10 }),
  { x: 30, y: 0, width: 0, height: 0 },
)

const bounds = { x: 0, y: 0, width: 100, height: 100 }
const extent = { x: 10, y: 10, width: 20, height: 20 }
assert.deepEqual(clampShift(extent, 5, 5, bounds), { x: 5, y: 5 })
assert.deepEqual(clampShift(extent, -50, -50, bounds), { x: -10, y: -10 })
assert.deepEqual(clampShift(extent, 500, 500, bounds), { x: 70, y: 70 })
assert.deepEqual(
  clampShift({ x: 10, y: 10, width: 200, height: 20 }, 5, 0, bounds),
  { x: -60, y: 0 },
)
assert.deepEqual(
  clampShift({ x: 0, y: 0, width: 20, height: 200 }, 0, 7, bounds),
  { x: 0, y: -50 },
)

assert.equal(fitZoom({ width: 800, height: 600 }, 2000, 2000), 1)
assert.equal(fitZoom({ width: 800, height: 600 }, 436, 436, 18), 0.5)
assert.equal(fitZoom({ width: 800, height: 600 }, 836, 636), 0.94)
assert.ok(Math.abs(fitZoom({ width: 2000, height: 1000 }, 436, 836, 18) - 0.2) < 1e-9)
assert.equal(fitZoom({ width: 0, height: 100 }, 500, 500), 1)
assert.equal(fitZoom({ width: 100, height: -5 }, 500, 500), 1)
assert.equal(fitZoom({ width: 100, height: 100 }, 1, 1), 0.01)

assert.deepEqual([...ZOOM_STEPS], [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4])
assert.equal(MIN_ZOOM, 0.05)
assert.equal(MAX_ZOOM, 8)
assert.equal(clampZoom(0), 0.05)
assert.equal(clampZoom(100), 8)
assert.equal(clampZoom(1.5), 1.5)
assert.equal(clampZoom(Number.NaN), 1)
assert.equal(clampZoom(Infinity), 1)
assert.equal(clampZoom(-Infinity), 1)

assert.equal(nextZoom(1, 'in', 0.5), 1.25)
assert.equal(nextZoom(1, 'out', 0.5), 0.75)
assert.equal(nextZoom(0.1, 'in', 0.5), 0.25)
assert.equal(nextZoom(0.25, 'out', 0.5), 0.2)
assert.ok(Math.abs(nextZoom(4, 'in', 1) - 5) < 1e-9)
assert.equal(nextZoom(100, 'in', 1), 8)
assert.equal(nextZoom(0.01, 'out', 1), 0.05)
assert.equal(nextZoom(1.25, 'in', 1), 1.5)
assert.equal(nextZoom(1.25, 'out', 1), 1)
assert.ok(Math.abs(nextZoom(0.05, 'out', 0.5) - 0.05) < 1e-9)

const closeTo = (actual: number, expected: number, eps = 1e-9): void => {
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} !== ${expected}`)
}

const resizeCorners: readonly ResizeCorner[] = ['nw', 'ne', 'sw', 'se']
const resizeStart = { x: 20, y: 30, width: 40, height: 20 }
const resizeBounds = { x: 0, y: 0, width: 500, height: 500 }

for (const corner of resizeCorners) {
  const result = scaleBoxFromCorner(resizeStart, corner, 0, 0, resizeBounds)
  assert.equal(result.scale, 1)
  assert.deepEqual(result.box, resizeStart)
}

const fractionalStart = { x: 0.1, y: 0.2, width: 0.3, height: 0.1 }
for (const corner of resizeCorners) {
  const result = scaleBoxFromCorner(fractionalStart, corner, 0, 0, resizeBounds)
  assert.equal(result.scale, 1)
  assert.deepEqual(result.box, fractionalStart)
}

for (const corner of resizeCorners) {
  const xSign = corner === 'ne' || corner === 'se' ? 1 : -1
  const ySign = corner === 'sw' || corner === 'se' ? 1 : -1
  const anchor = {
    x: xSign === 1 ? resizeStart.x : resizeStart.x + resizeStart.width,
    y: ySign === 1 ? resizeStart.y : resizeStart.y + resizeStart.height,
  }
  for (const targetScale of [1.5, 0.5]) {
    const dx = xSign * resizeStart.width * (targetScale - 1)
    const dy = ySign * resizeStart.height * (targetScale - 1)
    const result = scaleBoxFromCorner(resizeStart, corner, dx, dy, resizeBounds)
    closeTo(result.scale, targetScale)
    closeTo(result.box.width, resizeStart.width * targetScale)
    closeTo(result.box.height, resizeStart.height * targetScale)
    closeTo(result.box.width / result.box.height, resizeStart.width / resizeStart.height)
    const fixedX = xSign === 1 ? result.box.x : result.box.x + result.box.width
    const fixedY = ySign === 1 ? result.box.y : result.box.y + result.box.height
    closeTo(fixedX, anchor.x)
    closeTo(fixedY, anchor.y)
  }
}

const projectedX = scaleBoxFromCorner(resizeStart, 'se', 40, 0, resizeBounds)
closeTo(projectedX.scale, 1.8)
closeTo(projectedX.box.x, 20)
closeTo(projectedX.box.y, 30)
closeTo(projectedX.box.width, 72)
closeTo(projectedX.box.height, 36)

const projectedY = scaleBoxFromCorner(resizeStart, 'nw', 0, -20, resizeBounds)
closeTo(projectedY.scale, 1.2)
closeTo(projectedY.box.width, 48)
closeTo(projectedY.box.height, 24)
closeTo(projectedY.box.x + projectedY.box.width, 60)
closeTo(projectedY.box.y + projectedY.box.height, 50)

const originBounds = { x: 10, y: 10, width: 100, height: 100 }

const clampedSE = scaleBoxFromCorner(resizeStart, 'se', 5000, 5000, originBounds)
closeTo(clampedSE.scale, 2.25)
closeTo(clampedSE.box.x, 20)
closeTo(clampedSE.box.y, 30)
closeTo(clampedSE.box.width, 90)
closeTo(clampedSE.box.height, 45)
assert.ok(clampedSE.box.x + clampedSE.box.width <= originBounds.x + originBounds.width)
assert.ok(clampedSE.box.y + clampedSE.box.height <= originBounds.y + originBounds.height)

const clampedNE = scaleBoxFromCorner(resizeStart, 'ne', 5000, -5000, originBounds)
closeTo(clampedNE.scale, 2)
closeTo(clampedNE.box.x, 20)
closeTo(clampedNE.box.y, 10)
closeTo(clampedNE.box.width, 80)
closeTo(clampedNE.box.height, 40)

const clampedSW = scaleBoxFromCorner(resizeStart, 'sw', -5000, 5000, originBounds)
closeTo(clampedSW.scale, 1.25)
closeTo(clampedSW.box.x, 10)
closeTo(clampedSW.box.y, 30)
closeTo(clampedSW.box.width, 50)
closeTo(clampedSW.box.height, 25)

const clampedNW = scaleBoxFromCorner(resizeStart, 'nw', -5000, -5000, originBounds)
closeTo(clampedNW.scale, 1.25)
closeTo(clampedNW.box.x, 10)
closeTo(clampedNW.box.y, 25)
closeTo(clampedNW.box.width, 50)
closeTo(clampedNW.box.height, 25)

const clampedMin = scaleBoxFromCorner(resizeStart, 'nw', 5000, 5000, resizeBounds, 0.5)
assert.equal(clampedMin.scale, 0.5)
closeTo(clampedMin.box.width, 20)
closeTo(clampedMin.box.height, 10)
closeTo(clampedMin.box.x + clampedMin.box.width, 60)
closeTo(clampedMin.box.y + clampedMin.box.height, 50)

assert.equal(scaleBoxFromCorner(resizeStart, 'se', -5000, -5000, resizeBounds).scale, 0.05)
assert.equal(
  scaleBoxFromCorner(resizeStart, 'se', -5000, -5000, resizeBounds, Number.NaN).scale,
  0.05,
)
assert.equal(
  scaleBoxFromCorner(resizeStart, 'se', -5000, -5000, resizeBounds, Infinity).scale,
  0.05,
)

const tightBounds = { x: 0, y: 0, width: 100, height: 100 }
const overflowing = { x: 80, y: 80, width: 40, height: 20 }
const overflowingZero = scaleBoxFromCorner(overflowing, 'se', 0, 0, tightBounds)
assert.equal(overflowingZero.scale, 1)
assert.deepEqual(overflowingZero.box, overflowing)
const overflowingShrink = scaleBoxFromCorner(overflowing, 'se', -40, 0, tightBounds)
closeTo(overflowingShrink.scale, 0.2)
closeTo(overflowingShrink.box.width, 8)
closeTo(overflowingShrink.box.height, 4)

const invalidStarts = [
  { x: 5, y: 6, width: 0, height: 10 },
  { x: 5, y: 6, width: 10, height: 0 },
  { x: 5, y: 6, width: -10, height: 10 },
  { x: 5, y: 6, width: 10, height: -10 },
  { x: 5, y: 6, width: Number.NaN, height: 10 },
  { x: 5, y: 6, width: 10, height: Number.POSITIVE_INFINITY },
]
for (const invalid of invalidStarts) {
  for (const corner of resizeCorners) {
    const result = scaleBoxFromCorner(invalid, corner, 25, -15, resizeBounds)
    assert.equal(result.scale, 1)
    assert.deepEqual(result.box, invalid)
  }
}

const minAboveOne = scaleBoxFromCorner(resizeStart, 'se', 0, 0, resizeBounds, 2)
assert.equal(minAboveOne.scale, 2)
closeTo(minAboveOne.box.x, 20)
closeTo(minAboveOne.box.y, 30)
closeTo(minAboveOne.box.width, 80)
closeTo(minAboveOne.box.height, 40)

const tightMinAboveOne = scaleBoxFromCorner(
  resizeStart,
  'se',
  0,
  0,
  { x: 0, y: 0, width: 50, height: 50 },
  2,
)
assert.equal(tightMinAboveOne.scale, 2)

console.log('editor-tools.test: ok')
