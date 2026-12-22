import assert from 'node:assert/strict'
import {
  MAIL_HTML_LIMIT,
  MAIL_IMAGE_LIMIT,
  buildMailHtmlDocument,
  decodeHtmlEntities,
  extractMailImages,
  formatMailTimestamp,
  htmlToText,
  mailBodyText,
  mimeToText,
  sanitizeMailCss,
  sanitizeMailHtml,
} from '../utils/mail-format.ts'

// decodeHtmlEntities
assert.equal(decodeHtmlEntities('&amp; &lt; &gt; &quot; &apos;'), '& < > " \'')
assert.equal(decodeHtmlEntities('&nbsp;'), ' ')
assert.equal(decodeHtmlEntities('&ndash;&mdash;&hellip;&copy;'), '–—…©')
assert.equal(decodeHtmlEntities('&AMP;&LT;'), '&<')
assert.equal(decodeHtmlEntities('&#65;&#66;&#67;'), 'ABC')
assert.equal(decodeHtmlEntities('&#x41;&#X42;&#x1F600;'), 'AB😀')
assert.equal(
  decodeHtmlEntities('&#0;&#x0;&#x110000;&#999999999999;'),
  '&#0;&#x0;&#x110000;&#999999999999;',
)
assert.equal(decodeHtmlEntities('&bogus; &unknown; &amp &; &#xZZ;'), '&bogus; &unknown; &amp &; &#xZZ;')
assert.equal(decodeHtmlEntities('plain text'), 'plain text')
assert.equal(decodeHtmlEntities(''), '')

// htmlToText
assert.equal(htmlToText(''), '')
assert.equal(htmlToText('   '), '')
assert.equal(
  htmlToText(
    '<html><head><title>Subject</title><style>.x{color:red}</style></head><body><!-- secret comment --><script>alert("hi")</script><p>Hello <b>world</b></p></body></html>',
  ),
  'Hello world',
)
assert.equal(htmlToText('Line 1<br>Line 2<br/>Line 3'), 'Line 1\nLine 2\nLine 3')
assert.equal(htmlToText('<p>First</p><p>Second</p>'), 'First\nSecond')
assert.equal(htmlToText('<div>One</div><div>Two</div>'), 'One\nTwo')
assert.equal(htmlToText('<ul><li>One</li><li>Two</li></ul>'), '• One\n• Two')
assert.equal(
  htmlToText('<table><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></table>'),
  'A B\nC D',
)
assert.equal(
  htmlToText('<table><tr><th>H1</th><th>H2</th></tr><tr><td>V1</td><td>V2</td></tr></table>'),
  'H1 H2\nV1 V2',
)
assert.equal(htmlToText('<p>Tom &amp; Jerry &nbsp; &#8212; &#x41;</p>'), 'Tom & Jerry — A')
assert.equal(htmlToText('<p>Hello    world</p>\n\n\n<p>Next</p>'), 'Hello world\n\nNext')
assert.equal(htmlToText('  <p> A </p>  '), 'A')
assert.equal(htmlToText('&lt;b&gt;bold&lt;/b&gt;'), '<b>bold</b>')

// mailBodyText
assert.equal(mailBodyText(''), '')
assert.equal(mailBodyText('Hello\nWorld'), 'Hello\nWorld')
assert.equal(mailBodyText('Tom &amp; Jerry&nbsp;here'), 'Tom & Jerry here')
assert.equal(mailBodyText('Line 1\r\nLine 2\r\n\r\n\r\nLine 3'), 'Line 1\nLine 2\n\nLine 3')
assert.equal(mailBodyText('A\u00a0B'), 'A B')
assert.equal(mailBodyText('<p>Hello <b>world</b></p>'), 'Hello world')
assert.equal(mailBodyText('<br>'), '')

// mimeToText: plain text MIME
assert.equal(
  mimeToText(
    'Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 7bit\r\n\r\nHello\r\nWorld\r\n',
  ),
  'Hello\nWorld',
)

// mimeToText: quoted-printable
assert.equal(
  mimeToText(
    'Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: quoted-printable\n\nKode=20OTP=3A=20482913',
  ),
  'Kode OTP: 482913',
)
assert.equal(
  mimeToText(
    'Content-Type: text/plain\nContent-Transfer-Encoding: quoted-printable\n\nHalo =\nDunia',
  ),
  'Halo Dunia',
)
assert.equal(
  mimeToText(
    'Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: quoted-printable\n\nHalo =C3=A9',
  ),
  'Halo é',
)

// mimeToText: base64
const base64Text = 'Kode OTP: 482913 — é'
const base64Body = Buffer.from(base64Text, 'utf8').toString('base64')
assert.equal(
  mimeToText(
    `Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: base64\n\n${base64Body}`,
  ),
  base64Text,
)
assert.equal(
  mimeToText(
    `Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: base64\n\n${base64Body.slice(0, 8)}\n${base64Body.slice(8)}`,
  ),
  base64Text,
)
assert.equal(
  mimeToText(
    'Content-Type: text/plain\nContent-Transfer-Encoding: base64\n\n!!!not-base64!!!',
  ),
  '!!!not-base64!!!',
)
const binaryBody = Buffer.from([0xff, 0xfe, 0x41]).toString('base64')
const binaryText = mimeToText(
  `Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: base64\n\n${binaryBody}`,
)
assert.equal(typeof binaryText, 'string')
assert.equal(binaryText.includes('A'), true)
assert.equal(binaryText.includes('\ufffd'), true)

// mimeToText: multipart/alternative prefers text/plain
const multipartAlt = [
  'Content-Type: multipart/alternative; boundary="alt"',
  '',
  '--alt',
  'Content-Type: text/plain; charset=utf-8',
  'Content-Transfer-Encoding: 7bit',
  '',
  'Plain version',
  '--alt',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<p>HTML <b>version</b></p>',
  '--alt--',
  '',
].join('\r\n')
assert.equal(mimeToText(multipartAlt), 'Plain version')

// mimeToText: multipart with only text/html converts HTML
const multipartHtml = [
  'Content-Type: multipart/alternative; boundary=htmlonly',
  '',
  '--htmlonly',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<div>HTML <b>only</b></div>',
  '--htmlonly--',
].join('\n')
assert.equal(mimeToText(multipartHtml), 'HTML only')

// mimeToText: nested multipart and attachment skipped
const nestedMultipart = [
  'Content-Type: multipart/mixed; boundary="outer"',
  '',
  '--outer',
  'Content-Type: multipart/alternative; boundary="inner"',
  '',
  '--inner',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Inner plain',
  '--inner',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<p>Inner html</p>',
  '--inner--',
  '--outer',
  'Content-Type: application/pdf; name="x.pdf"',
  'Content-Disposition: attachment; filename="x.pdf"',
  'Content-Transfer-Encoding: base64',
  '',
  'JVBERi0=',
  '--outer',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'After attachment',
  '--outer--',
  '',
].join('\r\n')
assert.equal(mimeToText(nestedMultipart), 'Inner plain\n\nAfter attachment')

// mimeToText: malformed and headerless input
assert.equal(mimeToText('just some text with no headers'), 'just some text with no headers')
assert.equal(mimeToText('Header without colon\n\nstill readable'), 'still readable')
assert.equal(mimeToText('<p>Hello <b>world</b></p>'), 'Hello world')
assert.equal(mimeToText(''), '')
assert.equal(mimeToText('   '), '')

// formatMailTimestamp
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
function localStamp(date: Date): { time: string; date: string } {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return {
    time: `${hours}:${minutes}`,
    date: `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`,
  }
}
const sampleDate = new Date(2026, 8, 21, 9, 5, 0)
const sampleStamp = localStamp(sampleDate)
const sampleSeconds = Math.floor(sampleDate.getTime() / 1000)
assert.deepEqual(formatMailTimestamp(sampleDate.toISOString()), sampleStamp)
assert.deepEqual(formatMailTimestamp(sampleDate.getTime()), sampleStamp)
assert.deepEqual(formatMailTimestamp(sampleSeconds), sampleStamp)
assert.deepEqual(formatMailTimestamp(String(sampleDate.getTime())), sampleStamp)
assert.deepEqual(formatMailTimestamp(String(sampleSeconds)), sampleStamp)
assert.deepEqual(formatMailTimestamp('2026-09-21T16:25:00'), {
  time: '16:25',
  date: '21 September 2026',
})
assert.deepEqual(formatMailTimestamp(new Date(2026, 0, 5, 7, 4, 0).getTime()), {
  time: '07:04',
  date: '5 January 2026',
})
for (const bad of [0, -1, NaN, null, undefined, '', '   ', '0', '-1', 'not a date', {}, []]) {
  assert.deepEqual(formatMailTimestamp(bad), { time: '', date: '' })
}

// extractMailImages
assert.deepEqual(
  extractMailImages(
    '<img src="https://cdn.example.com/logo.png?x=1&amp;y=2" alt="Logo" width="500"><img src="https://cdn.example.com/social.png" alt="">',
  ),
  [
    { url: 'https://cdn.example.com/logo.png?x=1&y=2', alt: 'Logo' },
    { url: 'https://cdn.example.com/social.png' },
  ],
)
assert.deepEqual(
  extractMailImages(
    '<img src="https://x.test/a.png"><img src="https://x.test/a.png" alt="dup"><img data-src="/rel.png" alt="Rel">',
    'https://mail.example.com/inbox/',
  ),
  [
    { url: 'https://x.test/a.png' },
    { url: 'https://mail.example.com/rel.png', alt: 'Rel' },
  ],
)
// Trackers, 1x1/hidden pixels, and unsafe schemes are dropped.
assert.deepEqual(
  extractMailImages(
    [
      '<img src="https://ghecedc.r.bh.d.sendibt3.com/tr/op/abc">',
      '<img src="https://pixel.monitor1.returnpath.net/pixel.gif?x=1">',
      '<img src="https://link.info.bwin.com/wf/open?x=1">',
      '<img src="https://cdn.test/px.png" width="1" height="1">',
      '<img src="https://cdn.test/hidden.png" style="display: none">',
      '<img src="https://cdn.test/one.png" width="1">',
      '<img src="javascript:alert(1)">',
      '<img src="cid:inline-1">',
      '<img src="https://cdn.test/hero.png" width="100%" alt="Hero">',
    ].join(''),
  ),
  [{ url: 'https://cdn.test/hero.png', alt: 'Hero' }],
)
// srcset, backgrounds, data images allowed; hidden preheader dropped.
assert.deepEqual(
  extractMailImages(
    '<img srcset="https://cdn.test/a.webp 1x, https://cdn.test/b.webp 2x" alt="A"><div><img style="background-image:url(\'https://cdn.test/bg.jpg\')"></div><img src="data:image/png;base64,AAAA"><img data-src="https://cdn.test/star.svg">',
  ),
  [
    { url: 'https://cdn.test/a.webp', alt: 'A' },
    { url: 'https://cdn.test/bg.jpg' },
    { url: 'data:image/png;base64,AAAA' },
  ],
)
// Cap, malformed input.
assert.deepEqual(extractMailImages(''), [])
assert.deepEqual(extractMailImages('no images here'), [])
const manyImages = Array.from({ length: 40 }, (_, i) => `<img src="https://cdn.test/${i}.png">`).join('')
assert.equal(extractMailImages(manyImages).length, MAIL_IMAGE_LIMIT)

// sanitizeMailHtml: allow-list, dangerous content, attributes
assert.equal(MAIL_HTML_LIMIT, 120_000)
assert.equal(sanitizeMailHtml('', true), '')
assert.equal(
  sanitizeMailHtml(
    '<p>Keep <b>this</b></p><script>alert(1)</script><style>.x{color:red}</style><iframe src="https://evil.test">fallback</iframe><noscript>no</noscript>',
    true,
  ),
  '<p>Keep <b>this</b></p>',
)
assert.equal(
  sanitizeMailHtml(
    '<p onclick="steal()" style="color:red" class="x">Hi</p><div onmouseover="x()" style="background:url(https://x.test/a.png)">A</div>',
    true,
  ),
  '<p>Hi</p><div>A</div>',
)
assert.equal(sanitizeMailHtml('<section><custom-tag data-x="1">Hello</custom-tag></section>', true), 'Hello')
assert.equal(
  sanitizeMailHtml(
    '<p>a</p><svg><script>x</script><circle/></svg><form action="/x"><input value="1"><button>Send</button></form><template><p>tpl</p></template><p>b</p>',
    true,
  ),
  '<p>a</p><p>b</p>',
)
assert.equal(sanitizeMailHtml('<p>a<input value="x">b</p>', true), '<p>ab</p>')
assert.equal(sanitizeMailHtml('<!-- secret --><p>Hi<!-- inline --> there</p>', true), '<p>Hi there</p>')
assert.equal(
  sanitizeMailHtml('<!DOCTYPE html><p>x</p><![CDATA[ignored]]><?xml version="1.0"?>', true),
  '<p>x</p>',
)
assert.equal(sanitizeMailHtml('<p>1 < 2 and <3 ok</p>', true), '<p>1 &lt; 2 and &lt;3 ok</p>')
assert.equal(sanitizeMailHtml('a <b>bold</b>', true), 'a <b>bold</b>')
assert.equal(sanitizeMailHtml('<p>unclosed', true), '<p>unclosed')
assert.equal(sanitizeMailHtml('<p>a<br>b</br>c</p><hr/>', true), '<p>a<br>bc</p><hr>')

// sanitizeMailHtml: links and table cells
assert.equal(
  sanitizeMailHtml('<a href="javascript:alert(1)" onclick="x()">Click</a>', true),
  '<a>Click</a>',
)
assert.equal(sanitizeMailHtml('<a href="JaVaScRiPt:alert(1)">Click</a>', true), '<a>Click</a>')
assert.equal(
  sanitizeMailHtml('<a href="https://example.com/a?x=1&amp;y=2" style="color:red">Go</a>', true),
  '<a href="https://example.com/a?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">Go</a>',
)
assert.equal(
  sanitizeMailHtml('<a href="mailto:qa@example.com">Mail</a>', true),
  '<a href="mailto:qa@example.com" target="_blank" rel="noopener noreferrer">Mail</a>',
)
assert.equal(
  sanitizeMailHtml('<a href="https://x.test/?q=&quot; onmouseover=&quot;x">L</a>', true),
  '<a href="https://x.test/?q=&quot; onmouseover=&quot;x" target="_blank" rel="noopener noreferrer">L</a>',
)
assert.equal(
  sanitizeMailHtml(
    '<table border="1" style="width:100%"><tr><td colspan="2" rowspan="3" onclick="x()" style="color:red">A</td><th colspan="x" rowspan="12">B</th><td colspan="1234">C</td></tr></table>',
    true,
  ),
  '<table><tr><td colspan="2" rowspan="3">A</td><th rowspan="12">B</th><td>C</td></tr></table>',
)

// sanitizeMailHtml: images gated by showImages
assert.equal(
  sanitizeMailHtml('Before<p>Hi</p><img src="https://cdn.test/a.png" alt="A" onerror="x()"><p>After</p>', false),
  'Before<p>Hi</p><p>After</p>',
)
assert.equal(
  sanitizeMailHtml('<p>Before <img src="https://cdn.test/a.png"> after</p>', false),
  '<p>Before  after</p>',
)
assert.equal(
  sanitizeMailHtml(
    '<p>Before</p><img src="https://cdn.test/logo.png" alt="Logo" onerror="x()" style="border:0"><p>After</p>',
    true,
  ),
  '<p>Before</p><img src="https://cdn.test/logo.png" alt="Logo" loading="lazy" referrerpolicy="no-referrer"><p>After</p>',
)
assert.equal(
  sanitizeMailHtml('<img src="https://cdn.test/a.png" alt=\'A &amp; "B" <c>\'>', true),
  '<img src="https://cdn.test/a.png" alt="A &amp; &quot;B&quot; &lt;c&gt;" loading="lazy" referrerpolicy="no-referrer">',
)
assert.equal(
  sanitizeMailHtml(
    [
      '<img src="https://ghecedc.r.bh.d.sendibt3.com/tr/op/abc">',
      '<img src="https://pixel.monitor1.returnpath.net/pixel.gif?x=1">',
      '<img src="https://cdn.test/px.png" width="1" height="1">',
      '<img src="https://cdn.test/hidden.png" style="display: none">',
      '<img src="https://cdn.test/icon.svg">',
      '<img src="cid:inline-1">',
      '<img src="data:text/html;base64,PHNjcmlwdD4=">',
      '<img src="javascript:alert(1)">',
      '<img src="https://cdn.test/keep.png" alt="Keep">',
      '<img src="data:image/png;base64,AAAA">',
    ].join(''),
    true,
  ),
  '<img src="https://cdn.test/keep.png" alt="Keep" loading="lazy" referrerpolicy="no-referrer"><img src="data:image/png;base64,AAAA" loading="lazy" referrerpolicy="no-referrer">',
)
assert.equal(
  sanitizeMailHtml('<img src="/logo.png" alt="Rel">', true, 'https://mail.example.com/inbox/'),
  '<img src="https://mail.example.com/logo.png" alt="Rel" loading="lazy" referrerpolicy="no-referrer">',
)
const manySanitizedImages = Array.from(
  { length: 40 },
  (_, i) => `<img src="https://cdn.test/${i}.png">`,
).join('')
const cappedHtml = sanitizeMailHtml(manySanitizedImages, true)
assert.equal((cappedHtml.match(/<img /g) ?? []).length, MAIL_IMAGE_LIMIT)
assert.equal(cappedHtml.includes('https://cdn.test/23.png'), true)
assert.equal(cappedHtml.includes('https://cdn.test/24.png'), false)

// sanitizeMailCss
assert.equal(sanitizeMailCss(''), '')
assert.equal(sanitizeMailCss('   '), '')
const cleanCss = sanitizeMailCss(
  [
    '@charset "utf-8";',
    '@import url("https://evil.test/a.css");',
    '@import url("https://evil.test/b.css") { .nested { color: blue } }',
    '.card { color: red; background: url(https://cdn.test/bg.png); }',
    '@media (max-width: 600px) { .card { width: 100% } }',
  ].join('\n'),
)
assert.equal(cleanCss.includes('@import'), false)
assert.equal(cleanCss.includes('@charset'), false)
assert.equal(cleanCss.includes('evil.test'), false)
assert.equal(cleanCss.includes('nested'), false)
assert.equal(cleanCss.includes('.card { color: red; background: url(https://cdn.test/bg.png); }'), true)
assert.equal(cleanCss.includes('@media (max-width: 600px) { .card { width: 100% } }'), true)

const dangerousCss = sanitizeMailCss(
  [
    'a { width: expression(alert(1)); color: red; }',
    'b { background: url("javascript:alert(1)"); }',
    'c { behavior: url(x.htc); -moz-binding: url(y.xml); }',
    'd { ex/**/pression (alert(2)); color: green; }',
    'e { content: "</style><script>alert(1)</script>"; color: blue; }',
    '@im/**/port url(https://evil.test/c.css);',
  ].join('\n'),
)
assert.equal(/expression/i.test(dangerousCss), false)
assert.equal(/javascript\s*:/i.test(dangerousCss), false)
assert.equal(/behavior/i.test(dangerousCss), false)
assert.equal(/moz-binding/i.test(dangerousCss), false)
assert.equal(/@import/i.test(dangerousCss), false)
assert.equal(/<\/style/i.test(dangerousCss), false)
assert.equal(dangerousCss.includes('<\\/style'), true)
assert.equal(dangerousCss.includes('color: red'), true)
assert.equal(dangerousCss.includes('color: green'), true)
assert.equal(dangerousCss.includes('color: blue'), true)
assert.equal(/<\/style/i.test(sanitizeMailCss('</STYLE >')), false)
const longCss = '.a{color:red}' + 'x'.repeat(MAIL_HTML_LIMIT + 100)
assert.equal(sanitizeMailCss(longCss).length, MAIL_HTML_LIMIT)

// buildMailHtmlDocument: empty input and document shell
assert.equal(buildMailHtmlDocument('', true), '')
assert.equal(buildMailHtmlDocument('   \n\t ', true), '')
const plainDoc = buildMailHtmlDocument('<p>Hello</p>', false)
assert.equal(plainDoc.startsWith('<!doctype html><html><head><meta charset="utf-8">'), true)
assert.equal(plainDoc.includes('http-equiv="Content-Security-Policy"'), true)
assert.equal(plainDoc.includes('default-src \'none\'; script-src \'none\';'), true)
assert.equal(plainDoc.includes("img-src 'none';"), true)
assert.equal(plainDoc.includes('img-src https: http: data:;'), false)
assert.equal(plainDoc.includes("style-src 'unsafe-inline';"), true)
assert.equal(plainDoc.includes("font-src 'none';"), true)
assert.equal(plainDoc.includes("media-src 'none';"), true)
assert.equal(plainDoc.includes('<meta name="referrer" content="no-referrer">'), true)
assert.equal(plainDoc.includes('<style>'), true)
assert.equal(plainDoc.includes('#wm-body-wrap'), true)
assert.equal(plainDoc.includes('<body><div id="wm-body-wrap"><p>Hello</p></div></body></html>'), true)
const imageAllowedDoc = buildMailHtmlDocument('<p>Hello</p>', true)
assert.equal(imageAllowedDoc.includes('img-src https: http: data:;'), true)
assert.equal(imageAllowedDoc.includes("img-src 'none'"), false)

// buildMailHtmlDocument: style extraction, ordering, and cleanup
const styledDoc = buildMailHtmlDocument(
  [
    '<html><head>',
    '<style>@import url(https://evil.test/x.css); .card { background: #f5f5ff; } @media (max-width: 600px) { .card { width: 100% } }</style>',
    '<style>.badge { color: red; width: expression(alert(1)) }</style>',
    '</head><body>',
    '<div class="card"><span class="badge" style="font-weight:bold">Hi</span></div>',
    '</body></html>',
  ].join(''),
  false,
)
const headEnd = styledDoc.indexOf('</head>')
const cardStylePos = styledDoc.indexOf('<style>.card')
const badgeStylePos = styledDoc.indexOf('<style>.badge')
assert.equal(cardStylePos > 0 && cardStylePos < headEnd, true)
assert.equal(badgeStylePos > cardStylePos && badgeStylePos < headEnd, true)
assert.equal(
  styledDoc.includes(
    '<style>.card { background: #f5f5ff; } @media (max-width: 600px) { .card { width: 100% } }</style>',
  ),
  true,
)
assert.equal(styledDoc.includes('@import'), false)
assert.equal(styledDoc.includes('evil.test'), false)
assert.equal(/expression/i.test(styledDoc), false)
assert.equal(styledDoc.includes('class="card"'), true)
assert.equal(styledDoc.includes('class="badge"'), true)
assert.equal(styledDoc.includes('style="font-weight:bold"'), true)

// buildMailHtmlDocument: styled attributes and presentational attrs
const styledAttrsDoc = buildMailHtmlDocument(
  [
    '<table width="100%" align="center" bgcolor="#ffffff" cellpadding="0" cellspacing="4" border="1" style="width:100%" onclick="x()">',
    '<tr><td colspan="2" rowspan="1" valign="top" id="cell-1" class="cell ok" style="color: red" onmouseover="x()">A</td>',
    '<td colspan="1234" bgcolor="javascript:alert(1)">C</td></tr></table>',
    '<div class="good class" id="main-box" title="Tip" dir="rtl" lang="en-US" role="note" style="color:red; background:url(https://cdn.test/bg.png)" background="https://evil.test/x.png" srcset="https://evil.test/a.png 1x" data-x="1">B</div>',
    '<span class="bad<script>" id="bad id!" style="expression(alert(1))">S</span>',
  ].join(''),
  false,
)
assert.equal(styledAttrsDoc.includes('onclick'), false)
assert.equal(styledAttrsDoc.includes('onmouseover'), false)
assert.equal(styledAttrsDoc.includes('expression'), false)
assert.equal(styledAttrsDoc.includes('javascript:'), false)
assert.equal(styledAttrsDoc.includes('srcset'), false)
assert.equal(styledAttrsDoc.includes('background="'), false)
assert.equal(styledAttrsDoc.includes('data-x'), false)
assert.equal(styledAttrsDoc.includes('bad id!'), false)
assert.equal(styledAttrsDoc.includes('bad&lt;script&gt;'), false)
assert.equal(styledAttrsDoc.includes('bad<script>'), false)
assert.equal(styledAttrsDoc.includes('evil.test'), false)
assert.equal(styledAttrsDoc.includes('width="100%"'), true)
assert.equal(styledAttrsDoc.includes('height="'), false)
assert.equal(styledAttrsDoc.includes('align="center"'), true)
assert.equal(styledAttrsDoc.includes('valign="top"'), true)
assert.equal(styledAttrsDoc.includes('bgcolor="#ffffff"'), true)
assert.equal(styledAttrsDoc.includes('cellpadding="0"'), true)
assert.equal(styledAttrsDoc.includes('cellspacing="4"'), true)
assert.equal(styledAttrsDoc.includes('border="1"'), true)
assert.equal(styledAttrsDoc.includes('colspan="2"'), true)
assert.equal(styledAttrsDoc.includes('rowspan="1"'), true)
assert.equal(styledAttrsDoc.includes('colspan="1234"'), false)
assert.equal(styledAttrsDoc.includes('id="cell-1"'), true)
assert.equal(styledAttrsDoc.includes('class="cell ok"'), true)
assert.equal(styledAttrsDoc.includes('id="main-box"'), true)
assert.equal(styledAttrsDoc.includes('class="good class"'), true)
assert.equal(styledAttrsDoc.includes('title="Tip"'), true)
assert.equal(styledAttrsDoc.includes('dir="rtl"'), true)
assert.equal(styledAttrsDoc.includes('lang="en-US"'), true)
assert.equal(styledAttrsDoc.includes('role="note"'), true)
assert.equal(styledAttrsDoc.includes('style="color: red"'), true)
assert.equal(
  styledAttrsDoc.includes('style="color:red; background:url(https://cdn.test/bg.png)"'),
  true,
)
// Span with expression-only style loses the style attribute entirely.
assert.equal(styledAttrsDoc.includes('<span>S</span>'), true)

// buildMailHtmlDocument: links and dangerous elements
const linkDoc = buildMailHtmlDocument(
  [
    '<a href="https://example.com/a?x=1&amp;y=2" class="btn" style="color:red" target="_self" onclick="x()">Go</a>',
    '<a href="javascript:alert(1)">Bad</a>',
    '<script>alert(1)</script>',
    '<iframe src="https://evil.test">fallback</iframe>',
    '<form action="/x"><input value="1"><button>Send</button></form>',
    '<p onclick="x()">Keep</p>',
  ].join(''),
  false,
)
assert.equal(
  linkDoc.includes(
    '<a href="https://example.com/a?x=1&amp;y=2" target="_blank" rel="noopener noreferrer" class="btn" style="color:red">Go</a>',
  ),
  true,
)
assert.equal(linkDoc.includes('<a>Bad</a>'), true)
assert.equal(linkDoc.includes('<p>Keep</p>'), true)
assert.equal(linkDoc.includes('<script'), false)
assert.equal(linkDoc.includes('javascript:'), false)
assert.equal(linkDoc.includes('<iframe'), false)
assert.equal(linkDoc.includes('fallback'), false)
assert.equal(linkDoc.includes('<form'), false)
assert.equal(linkDoc.includes('Send'), false)
assert.equal(linkDoc.includes('onclick'), false)

// buildMailHtmlDocument: images gated by showImages
const noImagesDoc = buildMailHtmlDocument(
  '<p>Before</p><img src="https://cdn.test/a.png" alt="A"><p>After</p>',
  false,
)
assert.equal(noImagesDoc.includes('<img'), false)
assert.equal(noImagesDoc.includes('<p>Before</p>'), true)
assert.equal(noImagesDoc.includes('<p>After</p>'), true)

const withImagesDoc = buildMailHtmlDocument(
  [
    '<p>Before</p>',
    '<img src="https://cdn.test/logo.png" alt="Logo" width="120" height="40px" style="border:0" class="hero" align="center" border="0" onerror="x()" srcset="https://evil.test/x.png 1x" background="https://evil.test/bg.png">',
    '<img src="https://ghecedc.r.bh.d.sendibt3.com/tr/op/abc">',
    '<img src="https://cdn.test/px.png" width="1" height="1">',
    '<img src="https://cdn.test/hidden.png" style="display:none">',
    '<img src="cid:inline-1">',
    '<img src="javascript:alert(1)">',
    '<p>After</p>',
  ].join(''),
  true,
)
assert.equal(
  withImagesDoc.includes(
    '<img src="https://cdn.test/logo.png" alt="Logo" width="120" height="40px" align="center" border="0" class="hero" style="border:0" loading="lazy" referrerpolicy="no-referrer">',
  ),
  true,
)
assert.equal(withImagesDoc.includes('<p>After</p>'), true)
assert.equal(withImagesDoc.includes('onerror'), false)
assert.equal(withImagesDoc.includes('srcset'), false)
assert.equal(withImagesDoc.includes('background="'), false)
assert.equal(withImagesDoc.includes('evil.test'), false)
assert.equal(withImagesDoc.includes('ghecedc'), false)
assert.equal(withImagesDoc.includes('px.png'), false)
assert.equal(withImagesDoc.includes('hidden.png'), false)
assert.equal(withImagesDoc.includes('cid:'), false)
assert.equal(withImagesDoc.includes('javascript:'), false)

// buildMailHtmlDocument: baseUrl and unsafe baseUrl
const baseDoc = buildMailHtmlDocument('<img src="/logo.png" alt="Rel">', true, 'https://mail.tm/')
assert.equal(baseDoc.includes('<base href="https://mail.tm/">'), true)
assert.equal(baseDoc.includes('<img src="https://mail.tm/logo.png" alt="Rel"'), true)
for (const badBase of ['javascript:alert(1)', 'data:text/html,x', 'ftp://mail.tm/', 'not a url']) {
  const badDoc = buildMailHtmlDocument('<p>x</p>', false, badBase)
  assert.equal(badDoc.includes('<base'), false)
}

// buildMailHtmlDocument: attack sample stays inert
const attackDoc = buildMailHtmlDocument(
  [
    '<style>@import url(https://evil.test/x.css); body { background: expression(alert(1)) }</style>',
    '<script>alert(1)</script>',
    '<img src="x" onerror="alert(1)">',
    '<a href="javascript:alert(1)">x</a>',
    '<iframe src="javascript:alert(1)"></iframe>',
    '<div style="width: expression(alert(1))" onclick="alert(1)">safe</div>',
  ].join(''),
  true,
)
assert.equal(attackDoc.includes('<script'), false)
assert.equal(attackDoc.toLowerCase().includes('javascript:'), false)
assert.equal(attackDoc.includes('onerror='), false)
assert.equal(attackDoc.includes('onclick='), false)
assert.equal(attackDoc.includes('@import'), false)
assert.equal(/expression/i.test(attackDoc), false)
assert.equal(attackDoc.includes('safe'), true)

console.log('mail-format.test: ok')
