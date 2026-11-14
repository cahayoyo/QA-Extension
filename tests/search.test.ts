import assert from 'node:assert/strict'
import { consoleMatches, networkMatches } from '../utils/search.ts'
import type { ConsoleEntry, NetworkEntry } from '../utils/types.ts'

const request: NetworkEntry = {
  at: 1,
  method: 'POST',
  url: 'https://linkreator.id/api/transaction/withdrawal',
  status: 400,
  durationMs: 12,
  requestBody: '{"amount":10000}',
  responseBody: '{"message":"Withdrawal rejected"}',
  requestHeaders: [['Authorization', 'Bearer abc']],
  responseHeaders: [['Content-Type', 'application/json']],
}

const read: NetworkEntry = { at: 2, method: 'GET', url: '/api/product-catalog', status: 200, durationMs: 3 }

assert.equal(networkMatches(request, 'all', 'withdrawal'), true)
assert.equal(networkMatches(request, 'requests', 'withdrawal'), true)
assert.equal(networkMatches(request, 'requests', '10000'), true)
assert.equal(networkMatches(request, 'response', 'rejected'), true)
assert.equal(networkMatches(request, 'response', 'content-type'), false)
assert.equal(networkMatches(request, 'headers', 'content-type'), true)
assert.equal(networkMatches(request, 'headers', 'bearer'), true)
assert.equal(networkMatches(request, 'headers', 'withdrawal'), false)
assert.equal(networkMatches(read, 'response', 'catalog'), false)
assert.equal(networkMatches(read, 'requests', 'catalog'), true)
assert.equal(networkMatches(read, 'console', 'catalog'), false)

const warn: ConsoleEntry = { at: 3, level: 'warn', message: 'Withdrawal process initialized' }
assert.equal(consoleMatches(warn, 'all', 'withdrawal'), true)
assert.equal(consoleMatches(warn, 'console', 'withdrawal'), true)
assert.equal(consoleMatches(warn, 'requests', 'withdrawal'), false)

console.log('search.test: ok')
