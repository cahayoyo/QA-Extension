import assert from 'node:assert/strict'
import { arrowHead, boxBetween, clampPoint } from '../utils/annotate.ts'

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

console.log('annotate.test: ok')
