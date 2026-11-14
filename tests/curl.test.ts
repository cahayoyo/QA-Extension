import assert from 'node:assert/strict'
import { toCurl, toCurlBundle } from '../utils/curl.ts'
import type { NetworkEntry } from '../utils/types.ts'

const base: NetworkEntry = { at: 1, method: 'GET', url: 'https://linkreator.id/api/user/1', status: 200, durationMs: 5 }

assert.equal(toCurl(base), "curl 'https://linkreator.id/api/user/1'")

assert.equal(
  toCurl({
    ...base,
    method: 'POST',
    requestHeaders: [
      ['Host', 'linkreator.id'],
      ['Content-Length', '7'],
      ['Accept-Encoding', 'br'],
      ['Request-From', 'user'],
    ],
    requestBody: '{"a":1}',
  }),
  [
    "curl 'https://linkreator.id/api/user/1'",
    "  -H 'Accept-Encoding: br'",
    "  -H 'Request-From: user'",
    '  --compressed',
    '  -X POST',
    "  --data-raw '{\"a\":1}'",
  ].join(' \\\n'),
)

// single quotes in a value must survive the shell round trip
assert.match(toCurl({ ...base, requestHeaders: [['X-Name', "it's"]] }), /-H 'X-Name: it'\\''s'/)

const bundleEntry: NetworkEntry = {
  ...base,
  method: 'POST',
  requestBody: '{"a":1}',
  responseBody: '{"status":200}',
}
assert.equal(
  toCurlBundle(bundleEntry),
  [`cURL : ${toCurl(bundleEntry)}`, 'Payload : {"a":1}', 'Response : {"status":200}'].join('\n'),
)

console.log('curl.test: ok')
