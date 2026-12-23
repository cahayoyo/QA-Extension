import assert from 'node:assert/strict'
import {
  HTML_VIEWER_DOC_MESSAGE,
  HTML_VIEWER_PAGE_KEY,
  HTML_VIEWER_READY_MESSAGE,
  HTML_VIEWER_SHORTCUT_MESSAGE,
  escapeHtml,
  formatHtml,
  highlightDocument,
  highlightHtml,
  htmlSample,
  htmlStats,
  htmlViewerPageDoc,
} from '../utils/html-viewer.ts'

assert.equal(HTML_VIEWER_PAGE_KEY, 'qa:html-viewer-page')
assert.equal(HTML_VIEWER_DOC_MESSAGE, 'html-viewer-doc')
assert.equal(HTML_VIEWER_READY_MESSAGE, 'html-viewer-ready')
assert.equal(HTML_VIEWER_SHORTCUT_MESSAGE, 'html-viewer-shortcut')

// escapeHtml
assert.equal(
  escapeHtml(`<a href="x&y">it's</a>`),
  '&lt;a href=&quot;x&amp;y&quot;&gt;it&#39;s&lt;/a&gt;',
)
assert.equal(escapeHtml(''), '')

// sample
assert.match(htmlSample, /<!doctype html>/i)
assert.match(htmlSample, /<h1>Hello, HTML Viewer!<\/h1>/)
assert.match(htmlSample, /<script>/)
assert.equal(formatHtml(htmlSample), formatHtml(formatHtml(htmlSample)))

// formatHtml: 4-space indent for block structure, inline runs stay intact
assert.equal(
  formatHtml('<div><p class="a>b">Hi <b>there</b></p><br><img src=x /></div>'),
  [
    '<div>',
    '    <p class="a>b">Hi <b>there</b></p>',
    '    <br><img src=x />',
    '</div>',
  ].join('\n'),
)
assert.equal(formatHtml('   '), '')
assert.equal(formatHtml('<div>one</div>'), '<div>one</div>')
assert.equal(formatHtml('</div><span>x</span>'), '</div>\n<span>x</span>')

// formatHtml: inline adjacency, punctuation, spans and text flow are render-neutral
const inlineHtml = [
  '<table>',
  '  <tr>',
  '    <td>',
  '      <b>Kode verifikasi berlaku 5 menit</b>. Jaga kerahasiaan kode ini dan',
  '      <b>jangan berikan kepada siapa pun</b>, termasuk',
  '      <b>pihak yang mengaku sebagai Linkreator</b>.',
  '    </td>',
  '    <td>',
  '      <span>|</span><span>2026</span>',
  '    </td>',
  '  </tr>',
  '</table>',
].join('\n')
const formattedInline = formatHtml(inlineHtml)
assert.ok(formattedInline.includes('<b>Kode verifikasi berlaku 5 menit</b>. Jaga kerahasiaan kode ini dan <b>jangan berikan kepada siapa pun</b>, termasuk <b>pihak yang mengaku sebagai Linkreator</b>.'))
assert.ok(formattedInline.includes('<td><span>|</span><span>2026</span></td>'))
assert.equal(formattedInline.includes('</b> .'), false)

function htmlText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t\n\r\f\v]+/g, ' ')
    .trim()
}
assert.equal(htmlText(formattedInline), htmlText(inlineHtml))
assert.equal(htmlText(formattedInline).includes('|2026'), true)

// formatHtml: inline white-space: pre* elements and raw text stay byte-identical
const styleHtml = '<div><style>\n  .a > .b { white-space: nowrap; }\n</style><p>x</p></div>'
assert.ok(formatHtml(styleHtml).includes('<style>\n  .a > .b { white-space: nowrap; }\n</style>'))
const wrapped = '<div style="white-space: pre-wrap">  a   b\n c  </div>'
assert.equal(formatHtml(wrapped), wrapped)

// formatHtml: comments, doctype and raw elements keep their content
const rawHtml = [
  '<!doctype html>',
  '<!-- note -->',
  '<div>',
  '<script>if (a < b) { x() }</script>',
  '<pre>  keep',
  '  spaces</pre>',
  '<textarea>a < b</textarea>',
  '</div>',
].join('\n')
assert.equal(
  formatHtml(rawHtml),
  [
    '<!doctype html>',
    '<!-- note -->',
    '<div>',
    '    <script>if (a < b) { x() }</script>',
    '    <pre>  keep',
    '  spaces</pre>',
    '    <textarea>a < b</textarea>',
    '</div>',
  ].join('\n'),
)

// formatHtml: idempotent across block, inline, raw and mixed samples
for (const html of [htmlSample, rawHtml, inlineHtml, styleHtml, '<div> <span>a</span> <span>b</span> </div>', '<div><p>a</p>text<span>b</span></div>']) {
  const once = formatHtml(html)
  assert.equal(formatHtml(once), once)
}

// highlightHtml escapes source and tags token classes
const highlighted = highlightHtml(`<!doctype html><!-- hi --><div class="x" data-y='z'>A & B</div>`)
assert.equal(highlighted.includes('<div'), false)
assert.equal(highlighted.includes('<!--'), false)
assert.match(highlighted, /<span class="h-doctype">&lt;!doctype html&gt;<\/span>/)
assert.match(highlighted, /<span class="h-com">&lt;!-- hi --&gt;<\/span>/)
assert.match(highlighted, /<span class="h-punct">&lt;<\/span><span class="h-tag">div<\/span>/)
assert.match(highlighted, /<span class="h-attr">class<\/span>/)
assert.match(highlighted, /<span class="h-str">&quot;x&quot;<\/span>/)
assert.match(highlighted, /<span class="h-attr">data-y<\/span>/)
assert.match(highlighted, /<span class="h-str">&#39;z&#39;<\/span>/)
assert.match(highlighted, /A &amp; B/)
assert.match(highlighted, /<span class="h-punct">&lt;\/<\/span><span class="h-tag">div<\/span><span class="h-punct">&gt;<\/span>/)

const scriptSource = '<script>const tag = "<img src=x onerror=alert(1)>"</script>'
const highlightedScript = highlightHtml(scriptSource)
assert.equal(highlightedScript.includes('<script'), false)
assert.equal(highlightedScript.includes('<img'), false)
assert.match(highlightedScript, /<span class="h-tag">script<\/span>/)
assert.match(highlightHtml('a < b'), /a &lt; b/)
assert.match(highlightHtml('<div'), /&lt;<\/span><span class="h-tag">div<\/span>/)

// highlightDocument and page payload
const highlightPage = highlightDocument('<p class="x">Hi & bye</p>')
assert.match(highlightPage, /<title>HTML Highlight - MEA Toolkit<\/title>/)
assert.match(highlightPage, /<span class="h-tag">p<\/span>/)
assert.equal(highlightPage.includes('<p class="x">'), false)
assert.equal(htmlViewerPageDoc('preview', '<p>x</p>'), '<p>x</p>')
assert.equal(htmlViewerPageDoc('highlight', '<p>x</p>'), highlightDocument('<p>x</p>'))

// htmlStats
assert.deepEqual(htmlStats(''), { lines: 1, chars: 0 })
assert.deepEqual(htmlStats('a\nb\n'), { lines: 3, chars: 4 })

console.log('html-viewer.test: ok')
