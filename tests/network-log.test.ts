import assert from 'node:assert/strict'
import { mergeEntry } from '../utils/network-log.ts'
import type { NetworkLogEntry } from '../utils/types.ts'

const stored: NetworkLogEntry = {
  id: 7,
  rev: 10,
  at: 1000,
  method: 'POST',
  url: 'https://linkreator.id/api/order',
  status: 200,
  durationMs: 120,
  type: 'xhr',
}

// The page hook repeats the same hit with its bodies; the stored row keeps its
// identity and gains what the webRequest side could not see.
const merged = mergeEntry(stored, {
  at: 900,
  method: 'POST',
  url: stored.url,
  status: 0,
  durationMs: 0,
  responseBody: '{"ok":true}',
})
assert.equal(merged.id, 7)
assert.equal(merged.rev, 10)
assert.equal(merged.at, 900)
assert.equal(merged.status, 200)
assert.equal(merged.durationMs, 120)
assert.equal(merged.responseBody, '{"ok":true}')
assert.equal(stored.at, 1000, 'merge must not mutate the stored row')

// A later webRequest result wins when it actually carries a status/duration.
const updated = mergeEntry(stored, {
  at: 1100,
  method: 'POST',
  url: stored.url,
  status: 500,
  durationMs: 40,
})
assert.equal(updated.status, 500)
assert.equal(updated.durationMs, 40)
assert.equal(updated.at, 1000)

console.log('network-log.test: ok')
