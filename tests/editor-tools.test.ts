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
  stepNumber,
  ZOOM_STEPS,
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

console.log('editor-tools.test: ok')
