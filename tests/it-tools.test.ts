import assert from 'node:assert/strict'
import {
  RANDOM_STRING_MAX,
  formatJson,
  generateRandomString,
  minifyJson,
  textStats,
} from '../entrypoints/sidepanel/it-tools.ts'

assert.deepEqual(textStats(''), { characters: 0, charactersNoSpaces: 0, words: 0, lines: 0 })
assert.deepEqual(textStats('hello world'), { characters: 11, charactersNoSpaces: 10, words: 2, lines: 1 })
assert.deepEqual(textStats('one\ntwo\r\nthree'), { characters: 14, charactersNoSpaces: 11, words: 3, lines: 3 })
assert.deepEqual(textStats('  a  b  '), { characters: 8, charactersNoSpaces: 2, words: 2, lines: 1 })
assert.deepEqual(textStats('😀 a'), { characters: 3, charactersNoSpaces: 2, words: 2, lines: 1 })

const numeric = generateRandomString({
  length: 32,
  lowercase: false,
  uppercase: false,
  numbers: true,
  symbols: false,
})
assert.equal(numeric.length, 32)
assert.match(numeric, /^[0-9]+$/)

const mixed = generateRandomString({
  length: 100,
  lowercase: true,
  uppercase: true,
  numbers: true,
  symbols: true,
})
assert.equal(mixed.length, 100)
assert.match(mixed, /^[A-Za-z0-9!@#$%^&*()\-_=+\[\]{};:,.<>?]+$/)

assert.equal(
  generateRandomString({ length: 10, lowercase: false, uppercase: false, numbers: false, symbols: false }),
  '',
)
assert.equal(
  generateRandomString({ length: 0, lowercase: true, uppercase: false, numbers: false, symbols: false }),
  '',
)
assert.equal(
  generateRandomString({ length: 500, lowercase: true, uppercase: false, numbers: false, symbols: false }).length,
  RANDOM_STRING_MAX,
)

assert.equal(
  formatJson('{"a":1,"b":[true,null]}'),
  '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ]\n}',
)
assert.equal(formatJson('null'), 'null')
assert.equal(formatJson('{bad'), null)
assert.equal(formatJson(''), null)

assert.equal(minifyJson('{\n  "a": 1,\n  "b": [true, null]\n}'), '{"a":1,"b":[true,null]}')
assert.equal(minifyJson('[1, 2]'), '[1,2]')
assert.equal(minifyJson('{bad'), null)
assert.equal(minifyJson(''), null)

// Double-encoded JSON (escaped JSON string) is unwrapped before formatting.
const doubleEncoded = JSON.stringify(
  JSON.stringify({ value: { toggles: [{ name: 'flag', payload: '{"x":"y\\nz"}' }] }, n: 1 }),
)
assert.equal(
  formatJson(doubleEncoded),
  '{\n  "value": {\n    "toggles": [\n      {\n        "name": "flag",\n        "payload": "{\\"x\\":\\"y\\\\nz\\"}"\n      }\n    ]\n  },\n  "n": 1\n}',
)
assert.equal(minifyJson(doubleEncoded), JSON.stringify(JSON.parse(JSON.parse(doubleEncoded))))
assert.equal(formatJson('"plain string"'), '"plain string"')
assert.equal(formatJson('"123"'), '"123"')
assert.equal(formatJson('"{\\"a\\":1}"'), '{\n  "a": 1\n}')

console.log('it-tools.test: ok')
