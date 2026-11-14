import assert from 'node:assert/strict'
import { formatIdr, parseIdr } from '../utils/idr.ts'

assert.equal(formatIdr('50000'), '50.000')
assert.equal(formatIdr('Rp 1.250.000'), '1.250.000')
assert.equal(formatIdr('0'), '0')
assert.equal(formatIdr(''), '')

assert.equal(parseIdr('50.000'), 50000)
assert.equal(parseIdr('Rp 1.250.000'), 1250000)
assert.equal(parseIdr('0'), 0)
assert.equal(parseIdr(''), 0)

console.log('idr.test: ok')
