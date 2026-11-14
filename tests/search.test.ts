import assert from 'node:assert/strict'
import {
  consoleMatches,
  hasFilters,
  networkMatches,
  networkPasses,
  NO_FILTERS,
} from '../utils/search.ts'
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

assert.equal(hasFilters(NO_FILTERS), false)
assert.equal(hasFilters({ ...NO_FILTERS, method: 'POST' }), true)
assert.equal(networkPasses(request, NO_FILTERS), true)
assert.equal(networkPasses(request, { ...NO_FILTERS, method: 'POST' }), true)
assert.equal(networkPasses(request, { ...NO_FILTERS, method: 'GET' }), false)
assert.equal(networkPasses(request, { ...NO_FILTERS, status: '4xx' }), true)
assert.equal(networkPasses(read, { ...NO_FILTERS, status: '4xx' }), false)
assert.equal(networkPasses({ ...request, type: 'fetch' }, { ...NO_FILTERS, type: 'fetch' }), true)
assert.equal(networkPasses({ ...read, type: 'xhr' }, { ...NO_FILTERS, type: 'fetch' }), false)
assert.equal(networkPasses(request, { ...NO_FILTERS, url: '/transaction/' }), true)
assert.equal(networkPasses(request, { ...NO_FILTERS, url: 'catalog' }), false)
assert.equal(networkPasses({ ...read, durationMs: 199 }, { ...NO_FILTERS, duration: 'fast' }), true)
assert.equal(networkPasses({ ...read, durationMs: 200 }, { ...NO_FILTERS, duration: 'fast' }), false)
assert.equal(networkPasses({ ...read, durationMs: 200 }, { ...NO_FILTERS, duration: 'mid' }), true)
assert.equal(networkPasses({ ...read, durationMs: 1000 }, { ...NO_FILTERS, duration: 'mid' }), true)
assert.equal(networkPasses({ ...read, durationMs: 1001 }, { ...NO_FILTERS, duration: 'slow' }), true)
assert.equal(networkPasses({ ...read, durationMs: 1000 }, { ...NO_FILTERS, duration: 'slow' }), false)
assert.equal(networkPasses({ ...read, status: 500 }, { ...NO_FILTERS, failed: true }), true)
assert.equal(networkPasses({ ...read, status: 0 }, { ...NO_FILTERS, failed: true }), true)
assert.equal(networkPasses(read, { ...NO_FILTERS, failed: true }), false)
assert.equal(
  networkPasses(request, {
    ...NO_FILTERS,
    method: 'POST',
    status: '4xx',
    url: 'withdrawal',
    duration: 'fast',
  }),
  true,
)

console.log('search.test: ok')
