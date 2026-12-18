import assert from 'node:assert/strict'
import {
  arrowHead,
  boxBetween,
  clampPoint,
  distanceToSegment,
  pointNearBoxEdge,
  translatePoints,
} from '../utils/annotate.ts'

const box = boxBetween(30, 40, 10, 20)
assert.deepEqual(box, { x: 10, y: 20, width: 20, height: 20 })

const flat = boxBetween(5, 5, 15, 5)
assert.deepEqual(flat, { x: 5, y: 5, width: 10, height: 0 })

const head = arrowHead(0, 0, 100, 0, 10)
assert.deepEqual(head[0]!, [100, 0])
assert.ok(Math.abs(head[1]![0] - 91.34) < 0.01)
assert.ok(Math.abs(head[1]![1] - 5) < 0.01)
assert.ok(Math.abs(head[2]![0] - 91.34) < 0.01)
assert.ok(Math.abs(head[2]![1] + 5) < 0.01)

assert.deepEqual(clampPoint(-4, 30, 100, 50), { x: 0, y: 30 })
assert.deepEqual(clampPoint(120, 60, 100, 50), { x: 100, y: 50 })

const blurPoints = [{ x: 1, y: 2 }, { x: 3, y: 4 }]
assert.deepEqual(translatePoints(blurPoints, 5, -1), [{ x: 6, y: 1 }, { x: 8, y: 3 }])
assert.deepEqual(blurPoints, [{ x: 1, y: 2 }, { x: 3, y: 4 }])

assert.equal(distanceToSegment(5, 5, 0, 0, 10, 0), 5)
assert.equal(distanceToSegment(-5, 0, 0, 0, 10, 0), 5)
assert.ok(Math.abs(distanceToSegment(5, 3, 0, 0, 0, 0) - Math.hypot(5, 3)) < 1e-9)
assert.ok(distanceToSegment(5, 5, 0, 0, 10, 10) < 1e-9)

const rect = { x: 10, y: 20, width: 100, height: 60 }
assert.equal(pointNearBoxEdge(rect, { x: 10, y: 50 }, 5), true)
assert.equal(pointNearBoxEdge(rect, { x: 110, y: 80 }, 5), true)
assert.equal(pointNearBoxEdge(rect, { x: 5, y: 50 }, 5), true)
assert.equal(pointNearBoxEdge(rect, { x: 4, y: 50 }, 5), false)
assert.equal(pointNearBoxEdge(rect, { x: 60, y: 50 }, 5), false)
assert.equal(pointNearBoxEdge({ x: 0, y: 0, width: 4, height: 4 }, { x: 2, y: 2 }, 5), true)

console.log('annotate.test: ok')
