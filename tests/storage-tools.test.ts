import assert from 'node:assert/strict'
import {
  DEFAULT_PREVIEW_CHARS,
  JSON_KEY_PALETTE_SIZE,
  cacheEntryMethods,
  compareKeys,
  filterCaches,
  filterStorageEntries,
  formatBytes,
  isRestrictedPageUrl,
  jsonStorageExpandable,
  jsonStorageView,
  needsExpansion,
  originOfUrl,
  pluralize,
  previewValue,
  serializeValue,
  storageEntriesFromPage,
  storageEntriesFromRecord,
  storageEntry,
  storageValueKind,
  summarizeCaches,
  summarizeEntries,
  truncateText,
  utf8ByteLength,
} from '../entrypoints/sidepanel/cache-tools.ts'

// Byte formatting: binary units, trimmed decimals, clamp invalid input.
assert.equal(formatBytes(0), '0 B')
assert.equal(formatBytes(-5), '0 B')
assert.equal(formatBytes(Number.NaN), '0 B')
assert.equal(formatBytes(Number.POSITIVE_INFINITY), '0 B')
assert.equal(formatBytes(1), '1 B')
assert.equal(formatBytes(512), '512 B')
assert.equal(formatBytes(1023), '1023 B')
assert.equal(formatBytes(1024), '1 KB')
assert.equal(formatBytes(1536), '1.5 KB')
assert.equal(formatBytes(10 * 1024), '10 KB')
assert.equal(formatBytes(10.5 * 1024), '10.5 KB')
assert.equal(formatBytes(12.34 * 1024), '12.3 KB')
assert.equal(formatBytes(999 * 1024), '999 KB')
assert.equal(formatBytes(1024 * 1024 - 1), '1 MB')
assert.equal(formatBytes(1024 * 1024), '1 MB')
assert.equal(formatBytes(1.5 * 1024 * 1024), '1.5 MB')
assert.equal(formatBytes(1024 ** 3), '1 GB')
assert.equal(formatBytes(1024 ** 4), '1 TB')

// UTF-8 sizes.
assert.equal(utf8ByteLength(''), 0)
assert.equal(utf8ByteLength('abc'), 3)
assert.equal(utf8ByteLength('é'), 2)
assert.equal(utf8ByteLength('😀'), 4)
assert.equal(utf8ByteLength('aé😀'), 7)

// Safe value serialization.
function sampleFn(): void {}
assert.equal(serializeValue('hello'), 'hello')
assert.equal(serializeValue(''), '')
assert.equal(serializeValue(42), '42')
assert.equal(serializeValue(Number.NaN), 'NaN')
assert.equal(serializeValue(true), 'true')
assert.equal(serializeValue(null), 'null')
assert.equal(serializeValue(undefined), 'undefined')
assert.equal(serializeValue(12n), '12n')
assert.equal(serializeValue(Symbol('x')), 'Symbol(x)')
assert.equal(serializeValue(sampleFn), '[Function sampleFn]')
assert.equal(serializeValue({ a: 1, b: [true, null] }), '{"a":1,"b":[true,null]}')
assert.equal(serializeValue({ a: 10n, n: Number.POSITIVE_INFINITY }), '{"a":"10n","n":"Infinity"}')
const circular: Record<string, unknown> = { name: 'x' }
circular.self = circular
assert.equal(serializeValue(circular), '{"name":"x","self":"[Circular]"}')
assert.equal(
  serializeValue({
    toJSON() {
      throw new Error('nope')
    },
  }),
  '[object Object]',
)

// Storage entry helpers.
assert.deepEqual(storageEntry('k', 'v'), { key: 'k', text: 'v', size: 1 })
assert.deepEqual(storageEntry('n', 123), { key: 'n', text: '123', size: 3 })
assert.deepEqual(storageEntry('o', { a: 'é' }), {
  key: 'o',
  text: '{"a":"é"}',
  size: utf8ByteLength('{"a":"é"}'),
})
assert.equal(compareKeys('a', 'b'), -1)
assert.equal(compareKeys('b', 'a'), 1)
assert.equal(compareKeys('a', 'a'), 0)
const fromRecord = storageEntriesFromRecord({ b: 2, a: 'x', '': true })
assert.deepEqual(
  fromRecord.map((entry) => entry.key),
  ['', 'a', 'b'],
)
assert.deepEqual(fromRecord[0], { key: '', text: 'true', size: 4 })
assert.deepEqual(fromRecord[1], { key: 'a', text: 'x', size: 1 })
assert.deepEqual(fromRecord[2], { key: 'b', text: '2', size: 1 })
assert.deepEqual(storageEntriesFromPage([{ key: 'p', value: 'é', truncated: false }]), [
  { key: 'p', text: 'é', size: 2 },
])

// Text preview and expansion.
assert.equal(truncateText('hello', 10), 'hello')
assert.equal(truncateText('hello', 5), 'hello')
assert.equal(truncateText('hello', 3), 'hel…')
assert.equal(truncateText('hello', 2.9), 'he…')
assert.equal(truncateText('hello', 0), '…')
assert.equal(truncateText('hello', -2), '…')
assert.equal(truncateText('', 0), '')
assert.equal(truncateText('hello', Number.NaN), '…')
assert.equal(DEFAULT_PREVIEW_CHARS, 160)

assert.equal(previewValue(''), '(empty)')
assert.equal(previewValue('   '), '(whitespace only)')
assert.equal(previewValue('\n\t '), '(whitespace only)')
assert.equal(previewValue('  hello\n  world  '), 'hello world')
assert.equal(previewValue('abcdef', 3), 'abc…')
assert.equal(previewValue('a'.repeat(200)), `${'a'.repeat(160)}…`)
assert.equal(previewValue('line1\nline2', 100), 'line1 line2')

assert.equal(needsExpansion(''), false)
assert.equal(needsExpansion('abc'), false)
assert.equal(needsExpansion('  abc '), true)
assert.equal(needsExpansion('a\nb'), true)
assert.equal(needsExpansion('a'.repeat(160)), false)
assert.equal(needsExpansion('a'.repeat(161)), true)
assert.equal(needsExpansion('a'.repeat(161), 200), false)
assert.equal(needsExpansion('hello', 3), true)
assert.equal(needsExpansion('hello', 5), false)

// JSON storage values: pretty-printed with the JSON Formatter page's token classes and depth palette.
assert.equal(jsonStorageView(''), null)
assert.equal(jsonStorageView('gege'), null)
assert.equal(jsonStorageView('42'), null)
assert.equal(jsonStorageView('true'), null)
assert.equal(jsonStorageView('"json-string"'), null)
assert.equal(jsonStorageView('{bad'), null)
assert.equal(jsonStorageView('[1,'), null)
const jsonObject = jsonStorageView('{"name":"QA","ok":true,"count":3}')
assert.ok(jsonObject)
assert.equal(jsonObject.pretty, JSON.stringify(JSON.parse('{"name":"QA","ok":true,"count":3}'), null, 2))
assert.equal(jsonObject.tokens.map((token) => token.text).join(''), jsonObject.pretty)
assert.equal(jsonObject.lines, 5)
const jsonByClass = (cls: string): string[] =>
  jsonObject.tokens.filter((token) => token.cls === cls).map((token) => token.text)
assert.deepEqual(jsonByClass('s'), ['"QA"'])
assert.deepEqual(jsonByClass('n'), ['true', '3'])
assert.deepEqual(jsonByClass('k key-0'), ['"name"', '"ok"', '"count"'])
assert.equal(jsonStorageExpandable(jsonObject), false)

const nestedJson = jsonStorageView('{"outer":{"inner":1},"list":[{"deep":2}]}')
assert.ok(nestedJson)
const nestedKeys = nestedJson.tokens.filter((token) => token.cls.startsWith('k '))
assert.deepEqual(
  nestedKeys.map((token) => [token.text, token.cls]),
  [
    ['"outer"', 'k key-0'],
    ['"inner"', 'k key-1'],
    ['"list"', 'k key-0'],
    ['"deep"', 'k key-1'],
  ],
)
// Keys wrap around the same 12-color palette per depth.
let deepJson = '1'
for (let level = 0; level < JSON_KEY_PALETTE_SIZE + 1; level++) deepJson = `{"k${level}":${deepJson}}`
const deepView = jsonStorageView(deepJson)
assert.ok(deepView)
const deepest = deepView.tokens.filter((token) => token.cls.startsWith('k ')).at(-1)
assert.equal(deepest?.cls, 'k key-0')
assert.equal(jsonStorageExpandable(jsonStorageView(`[${'1,'.repeat(200)}1]`)!), true)
const manyLines = jsonStorageView(`[${Array.from({ length: 6 }, (_, i) => i).join(',')}]`)
assert.ok(manyLines)
assert.equal(manyLines.lines, 8)
assert.equal(jsonStorageExpandable(manyLines), true)

// Summaries ignore invalid/negative sizes and count truncated caches correctly.
assert.deepEqual(summarizeEntries([]), { count: 0, totalBytes: 0 })
assert.deepEqual(summarizeEntries([{ size: 10 }, { size: 20 }]), { count: 2, totalBytes: 30 })
assert.deepEqual(summarizeEntries([{ size: 10 }, { size: -5 }, { size: Number.NaN }, { size: 0 }]), {
  count: 4,
  totalBytes: 10,
})
assert.deepEqual(
  summarizeCaches([
    {
      name: 'a',
      count: 3,
      truncated: true,
      entries: [
        { method: 'GET', url: 'https://x.test/1', size: 100 },
        { method: 'POST', url: 'https://x.test/2', size: 50 },
      ],
    },
    {
      name: 'b',
      count: 1,
      truncated: false,
      entries: [{ method: 'GET', url: 'https://x.test/3', size: 0 }],
    },
  ]),
  { cacheCount: 2, entryCount: 4, totalBytes: 150 },
)
assert.deepEqual(summarizeCaches([]), { cacheCount: 0, entryCount: 0, totalBytes: 0 })
assert.deepEqual(
  summarizeCaches([
    {
      name: 'bad',
      count: Number.NaN,
      truncated: false,
      entries: [
        { method: 'GET', url: 'u1', size: 1 },
        { method: 'GET', url: 'u2', size: 2 },
      ],
    },
  ]),
  { cacheCount: 1, entryCount: 2, totalBytes: 3 },
)

assert.equal(pluralize(0, 'cache'), '0 caches')
assert.equal(pluralize(1, 'cache'), '1 cache')
assert.equal(pluralize(2, 'cache'), '2 caches')
assert.equal(pluralize(1, 'entry', 'entries'), '1 entry')
assert.equal(pluralize(2, 'entry', 'entries'), '2 entries')
assert.equal(pluralize(0, 'entry', 'entries'), '0 entries')

// Origin and restricted-page detection.
assert.equal(originOfUrl('https://staging.linkreator.id/path?x=1#h'), 'https://staging.linkreator.id')
assert.equal(originOfUrl('http://localhost:3000/a'), 'http://localhost:3000')
assert.equal(originOfUrl('https://user:pass@example.com/x'), 'https://example.com')
assert.equal(originOfUrl('chrome://extensions/'), 'chrome://extensions')
assert.equal(originOfUrl('about:blank'), 'about:')
assert.equal(originOfUrl(''), '')
assert.equal(originOfUrl(undefined), '')
assert.equal(originOfUrl(null), '')
assert.equal(originOfUrl('not a url'), '')

assert.equal(isRestrictedPageUrl('https://linkreator.id'), false)
assert.equal(isRestrictedPageUrl('http://localhost:3000'), false)
assert.equal(isRestrictedPageUrl('  https://linkreator.id  '), false)
assert.equal(isRestrictedPageUrl('file:///C:/page.html'), false)
assert.equal(isRestrictedPageUrl('chrome://extensions'), true)
assert.equal(isRestrictedPageUrl('chrome-extension://abc/sidepanel.html'), true)
assert.equal(isRestrictedPageUrl('about:blank'), true)
assert.equal(isRestrictedPageUrl('edge://settings'), true)
assert.equal(isRestrictedPageUrl('brave://settings'), true)
assert.equal(isRestrictedPageUrl('devtools://devtools/bundled/inspector.html'), true)
assert.equal(isRestrictedPageUrl('view-source:https://example.com'), true)
assert.equal(isRestrictedPageUrl('data:text/html,hi'), true)
assert.equal(isRestrictedPageUrl('blob:https://example.com/abc'), true)
assert.equal(isRestrictedPageUrl('https://chrome.google.com/webstore/category/extensions'), true)
assert.equal(isRestrictedPageUrl('https://chromewebstore.google.com/detail/x'), true)
assert.equal(isRestrictedPageUrl(''), true)
assert.equal(isRestrictedPageUrl(undefined), true)
assert.equal(isRestrictedPageUrl(null), true)

// Value kind mirrors the card renderer: objects/arrays are JSON, everything else is text.
assert.equal(storageValueKind('{"a":1}'), 'json')
assert.equal(storageValueKind('  [1,2,3] '), 'json')
assert.equal(storageValueKind('hello'), 'text')
assert.equal(storageValueKind('"quoted"'), 'text')
assert.equal(storageValueKind('{bad'), 'text')
assert.equal(storageValueKind(''), 'text')

// Storage search: case-insensitive key/value match, optional JSON/text kind filter.
const storageRows = storageEntriesFromRecord({
  token: 'abc-123',
  profile: '{"id":1,"name":"A"}',
  note: 'hello Token here',
  empty: '',
})
assert.deepEqual(filterStorageEntries(storageRows, 'TOKEN', 'all').map((e) => e.key), ['note', 'token'])
assert.deepEqual(filterStorageEntries(storageRows, '', 'json').map((e) => e.key), ['profile'])
assert.deepEqual(filterStorageEntries(storageRows, '', 'text').map((e) => e.key), ['empty', 'note', 'token'])
assert.deepEqual(filterStorageEntries(storageRows, 'TOKEN', 'text').map((e) => e.key), ['note', 'token'])
assert.deepEqual(filterStorageEntries(storageRows, '', 'json').map((e) => e.key), ['profile'])
assert.deepEqual(filterStorageEntries(storageRows, 'zzz', 'all'), [])
// Kind filter never confuses a plain value containing JSON-ish braces with real JSON.
const trickyRows = storageEntriesFromRecord({ a: '{not json}', b: '[1,2]' })
assert.deepEqual(filterStorageEntries(trickyRows, '', 'json').map((e) => e.key), ['b'])
assert.deepEqual(filterStorageEntries(trickyRows, '', 'text').map((e) => e.key), ['a'])

// Cache filtering: URL/method query, method filter, cache-name hits keep every entry.
const cacheRows = [
  {
    name: 'api-cache',
    count: 3,
    truncated: false,
    entries: [
      { method: 'GET', url: 'https://staging.linkreator.id/api/users', size: 10 },
      { method: 'POST', url: 'https://staging.linkreator.id/api/login', size: 20 },
      { method: 'GET', url: 'https://staging.linkreator.id/api/items', size: 30 },
    ],
  },
  {
    name: 'static-assets',
    count: 1,
    truncated: false,
    entries: [{ method: 'GET', url: 'https://staging.linkreator.id/app.js', size: 40 }],
  },
]
assert.deepEqual(cacheEntryMethods(cacheRows), ['GET', 'POST'])
const allCaches = filterCaches(cacheRows, '', 'all')
assert.equal(allCaches.active, false)
assert.equal(allCaches.totalEntries, 4)
assert.equal(allCaches.matchedEntries, 4)
assert.equal(allCaches.caches.length, 2)

const usersOnly = filterCaches(cacheRows, 'USERS', 'all')
assert.equal(usersOnly.active, true)
assert.equal(usersOnly.matchedEntries, 1)
assert.equal(usersOnly.totalEntries, 4)
assert.deepEqual(usersOnly.caches.map((c) => c.name), ['api-cache'])
assert.deepEqual(usersOnly.caches[0]?.entries.map((e) => e.url), ['https://staging.linkreator.id/api/users'])

const postOnly = filterCaches(cacheRows, '', 'POST')
assert.equal(postOnly.matchedEntries, 1)
assert.deepEqual(postOnly.caches.map((c) => c.name), ['api-cache'])
assert.deepEqual(postOnly.caches[0]?.entries.map((e) => e.method), ['POST'])

const nameHit = filterCaches(cacheRows, 'static', 'all')
assert.equal(nameHit.matchedEntries, 1)
assert.deepEqual(nameHit.caches.map((c) => c.name), ['static-assets'])
assert.equal(nameHit.caches[0]?.entries.length, 1)

const methodAndQuery = filterCaches(cacheRows, '/api/', 'GET')
assert.equal(methodAndQuery.matchedEntries, 2)
assert.deepEqual(methodAndQuery.caches[0]?.entries.map((e) => e.url), [
  'https://staging.linkreator.id/api/users',
  'https://staging.linkreator.id/api/items',
])

const noMatch = filterCaches(cacheRows, 'zzz', 'all')
assert.deepEqual(noMatch.caches, [])
assert.equal(noMatch.matchedEntries, 0)
assert.equal(noMatch.totalEntries, 4)
assert.equal(filterCaches([], '', 'all').active, false)

console.log('storage-tools.test: ok')
