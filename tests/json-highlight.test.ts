import assert from 'node:assert/strict'
import { jsonTokens, tokenizeJson } from '../utils/json-highlight.ts'

const raw = '{"user_id":141259,"name":"QA \\"Satu\\"","ok":true,"none":null,"ratio":0.5}'
const tokens = jsonTokens(raw)
const of = (cls: string): string[] => tokens.filter((token) => token.cls === cls).map((token) => token.text)

assert.deepEqual(of('k'), ['"user_id"', '"name"', '"ok"', '"none"', '"ratio"'])
assert.deepEqual(of('s'), ['"QA \\"Satu\\""'])
assert.deepEqual(of('n'), ['141259', 'true', 'null', '0.5'])
assert.equal(tokens.map((token) => token.text).join(''), JSON.stringify(JSON.parse(raw), null, 2))
assert.deepEqual(jsonTokens('a=1&b=2'), [{ text: 'a=1&b=2', cls: '' }])

// tokenizeJson keeps the given text as-is (e.g. minified output) and still tags tokens.
const minified = '{"a":1,"b":true}'
assert.equal(tokenizeJson(minified).map((token) => token.text).join(''), minified)
assert.deepEqual(
  tokenizeJson(minified).filter((token) => token.cls === 'k').map((token) => token.text),
  ['"a"', '"b"'],
)

console.log('json-highlight.test: ok')
