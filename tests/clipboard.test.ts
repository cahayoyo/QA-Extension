import assert from 'node:assert/strict'
import { clipboardHtml, clipboardText } from '../utils/clipboard.ts'

assert.equal(clipboardHtml('One line'), '<div>One line</div>')
assert.equal(clipboardHtml('a & b <c>'), '<div>a &amp; b &lt;c&gt;</div>')
assert.equal(clipboardHtml('say "hi"'), '<div>say &quot;hi&quot;</div>')
assert.equal(clipboardHtml('one\ntwo\r\nthree'), '<div>one<br>two<br>three</div>')
assert.equal(
  clipboardHtml('</div><img src=x onerror=alert(1)>'),
  '<div>&lt;/div&gt;&lt;img src=x onerror=alert(1)&gt;</div>',
)

assert.equal(clipboardText('one\ntwo\r\nthree'), 'one\r\ntwo\r\nthree')
assert.equal(clipboardText('plain'), 'plain')

console.log('clipboard.test: ok')
