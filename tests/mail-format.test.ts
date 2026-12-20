import assert from 'node:assert/strict'
import {
  MAIL_IMAGE_LIMIT,
  decodeHtmlEntities,
  extractMailImages,
  formatMailTimestamp,
  htmlToText,
  mailBodyText,
  mimeToText,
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

console.log('mail-format.test: ok')
