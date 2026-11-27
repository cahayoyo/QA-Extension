import assert from 'node:assert/strict'
import { appendQaValue } from '../utils/qa-insert.ts'

assert.equal(appendQaValue('', 'John'), 'John')
assert.equal(appendQaValue('John', 'José'), 'JohnJosé')
assert.equal(appendQaValue('Line one\n', 'Line two'), 'Line one\nLine two')

console.log('qa-insert.test: ok')
