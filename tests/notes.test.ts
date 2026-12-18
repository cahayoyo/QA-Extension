import assert from 'node:assert/strict'
import {
  NOTES_STORAGE_KEY,
  NOTE_TITLE_MAX,
  createNote,
  exportNoteHtml,
  filterNotes,
  htmlToText,
  mergeNotesStores,
  normalizeNotesStore,
  noteImageIds,
  notePreview,
  sanitizeNoteHtml,
  truncateText,
  wordCount,
  type Note,
  type NotesStore,
} from '../utils/notes.ts'

assert.equal(NOTES_STORAGE_KEY, 'qa:notes')

// createNote
const fixed = createNote(1700000000000, 'n1')
assert.deepEqual(fixed, {
  id: 'n1',
  title: '',
  html: '',
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
})
assert.equal(createNote(0, '  ').id.startsWith('note-0-'), true)
assert.equal(createNote(0, '  ').createdAt, 0)
const auto = createNote(1234)
assert.equal(auto.id.length > 0, true)
assert.equal(auto.title, '')
assert.equal(auto.html, '')
assert.notEqual(createNote(1234).id, auto.id)

// sanitizeNoteHtml: allow-list and attributes
assert.equal(
  sanitizeNoteHtml('<p class="x" style="color:red" onclick="alert(1)"><b>Bold</b> <i>Italic</i></p><hr>'),
  '<p><b>Bold</b> <i>Italic</i></p><hr>',
)
assert.equal(sanitizeNoteHtml('<STRONG>Hi</STRONG>'), '<strong>Hi</strong>')
assert.equal(
  sanitizeNoteHtml('<div><u>u</u><s>s</s><em>em</em><code>code</code><br><h2>H2</h2><h3>H3</h3><ul><li>a</li></ul><ol><li>b</li></ol><blockquote>q</blockquote></div>'),
  '<div><u>u</u><s>s</s><em>em</em><code>code</code><br><h2>H2</h2><h3>H3</h3><ul><li>a</li></ul><ol><li>b</li></ol><blockquote>q</blockquote></div>',
)
assert.equal(sanitizeNoteHtml('<p onclick="x">ok</b>'), '<p>ok</b>')
assert.equal(sanitizeNoteHtml('<b onmouseover="alert(1)">safe</b>'), '<b>safe</b>')
assert.equal(sanitizeNoteHtml('<div data-x="1" title="a>b">ok</div>'), '<div>ok</div>')

// sanitizeNoteHtml: XSS payloads
assert.equal(sanitizeNoteHtml('<img src=x onerror=alert(1)>'), '')
assert.equal(
  sanitizeNoteHtml('<p>before<img src=x onerror=alert(1)>after</p>'),
  '<p>beforeafter</p>',
)
assert.equal(sanitizeNoteHtml('<script>alert(1)</script>'), '')
assert.equal(
  sanitizeNoteHtml('<p>a</p><script>alert(1)</script><p>b</p>'),
  '<p>a</p><p>b</p>',
)
assert.equal(sanitizeNoteHtml('<p>a</p><script>alert(1)'), '<p>a</p>')
assert.equal(
  sanitizeNoteHtml('<style>body{display:none}</style><iframe src="x">bad</iframe><object data=x>bad</object>'),
  '',
)
assert.equal(sanitizeNoteHtml('<p>a<!-- <b>hidden</b> -->b</p>'), '<p>ab</p>')
assert.equal(sanitizeNoteHtml('<p>a</p><!-- unclosed'), '<p>a</p>')
assert.equal(sanitizeNoteHtml('<a href="javascript:alert(1)">link</a>'), 'link')
assert.equal(sanitizeNoteHtml('<svg onload=alert(1)><circle /></svg>'), '')
assert.equal(sanitizeNoteHtml('<!DOCTYPE html><?xml version="1.0"?><p>ok</p>'), '<p>ok</p>')
assert.equal(sanitizeNoteHtml('<p>a<scr<script>alert(1)</script>ipt>b</p>'), '<p>a&lt;script>b</p>')
assert.equal(sanitizeNoteHtml('1 < 2 & 3 > 2'), '1 &lt; 2 & 3 > 2')
assert.equal(sanitizeNoteHtml('<b>unclosed'), '<b>unclosed')
assert.equal(sanitizeNoteHtml('</br></hr>'), '')
assert.equal(sanitizeNoteHtml('<p>a &amp; b &lt;c&gt;</p>'), '<p>a &amp; b &lt;c&gt;</p>')
assert.equal(sanitizeNoteHtml('<p>a</p><script/>alert(1)</script><p>b</p>'), '<p>a</p><p>b</p>')
assert.equal(sanitizeNoteHtml(null as unknown as string), '')

// htmlToText
assert.equal(htmlToText('<p>Hello <b>world</b></p>'), 'Hello world')
assert.equal(
  htmlToText('<h2>Title</h2><p>Line one<br>Line two</p><ul><li>One</li><li>Two</li></ul>'),
  'Title\nLine one\nLine two\nOne\nTwo',
)
assert.equal(htmlToText('<p>a</p><hr><p>b</p>'), 'a\nb')
assert.equal(htmlToText('<hr>'), '')
assert.equal(htmlToText('&amp; &lt; &gt; &quot; &nbsp; &#65; &#x42;'), '& < > " A B')
assert.equal(htmlToText('<p>a</p><script>evil()</script><style>x{}</style>'), 'a')
assert.equal(htmlToText('<p>a<!-- hidden -->b</p>'), 'ab')
assert.equal(htmlToText('<div>a <em>b</em></div>'), 'a b')
assert.equal(htmlToText('caf&eacute; &ntilde;'), 'café ñ')
assert.equal(htmlToText('&#xD800;'), '\uFFFD')
assert.equal(htmlToText('&#x1F600;'), '😀')

// notePreview
assert.equal(notePreview('<p>Hello <b>world</b></p>'), 'Hello world')
assert.equal(notePreview('<p>a</p><p>b</p>'), 'a b')
assert.equal(notePreview('<p>Hello <b>world</b></p>', 8), 'Hello wo…')
assert.equal(notePreview('<p>Short</p>', 20), 'Short')
assert.equal(notePreview('<p>Hello</p>', 0), '')
assert.equal(notePreview('<img src=x onerror=alert(1)>'), '')
assert.equal(notePreview('<p>😀😀</p>', 3), '😀…')
assert.equal(notePreview('<p>😀</p>', 1), '…')

// truncateText
assert.equal(truncateText('hello', 3), 'hel')
assert.equal(truncateText('hello', 0), '')
assert.equal(truncateText('😀😀', 3), '😀')
assert.equal(truncateText('😀', 1), '')
assert.equal(truncateText('a😀b', 3), 'a😀')
assert.equal(truncateText('a👨‍👩‍👧‍👦b', 2), 'a')
assert.equal(truncateText('a\uD83Db', 10), 'a\uFFFDb')

// wordCount
assert.equal(wordCount('<p>Hello <b>world</b></p>'), 2)
assert.equal(wordCount('<p>One</p><p>two three</p>'), 3)
assert.equal(wordCount('<hr>'), 0)
assert.equal(wordCount('   '), 0)
assert.equal(wordCount('&nbsp;'), 0)
assert.equal(wordCount('<script>alert(1)</script>'), 0)
assert.equal(wordCount('<p>a&amp;b</p>'), 1)

// filterNotes
function makeNote(id: string, title: string, html: string): Note {
  return { id, title, html, createdAt: 1000, updatedAt: 1000 }
}
const notes = [
  makeNote('a', 'Login bug', '<p>Session <b>timeout</b> on checkout</p>'),
  makeNote('b', 'Checkout layout', '<div>Button overlaps total</div>'),
  makeNote('c', 'API notes', '<p>Retry after 500 from gateway</p>'),
]
assert.equal(filterNotes(notes, '').length, 3)
assert.equal(filterNotes(notes, '   ').length, 3)
assert.deepEqual(filterNotes(notes, 'LOGIN').map((n) => n.id), ['a'])
assert.deepEqual(filterNotes(notes, 'timeout').map((n) => n.id), ['a'])
assert.deepEqual(filterNotes(notes, 'login timeout').map((n) => n.id), ['a'])
assert.deepEqual(filterNotes(notes, 'checkout').map((n) => n.id), ['a', 'b'])
assert.deepEqual(filterNotes(notes, 'div').map((n) => n.id), [])
assert.deepEqual(filterNotes(notes, 'gateway 500').map((n) => n.id), ['c'])
const allCopy = filterNotes(notes, '')
assert.notEqual(allCopy, notes)

// normalizeNotesStore
const emptyStore = normalizeNotesStore(undefined, 1000)
assert.equal(emptyStore.version, 1)
assert.equal(emptyStore.notes.length, 1)
assert.equal(emptyStore.activeId, emptyStore.notes[0]?.id)
assert.deepEqual(emptyStore.notes[0], {
  id: emptyStore.notes[0]?.id,
  title: '',
  html: '',
  createdAt: 1000,
  updatedAt: 1000,
})
for (const garbage of [null, 'quick note text', 42, {}, { notes: 'nope' }, { notes: [null, 'x', 7] }]) {
  const recovered = normalizeNotesStore(garbage, 2000)
  assert.equal(recovered.version, 1)
  assert.equal(recovered.notes.length, 1)
  assert.equal(recovered.activeId, recovered.notes[0]?.id)
  assert.equal(recovered.notes[0]?.createdAt, 2000)
}

const corrupt = normalizeNotesStore(
  {
    version: 99,
    activeId: 'missing',
    notes: [
      null,
      'x',
      {
        id: 'a',
        title: '  Hi  ',
        html: '<p onclick="x">ok</p><script>bad()</script>',
        createdAt: 'bad',
        updatedAt: -5,
      },
    ],
  },
  1000,
)
assert.equal(corrupt.version, 1)
assert.equal(corrupt.activeId, 'a')
assert.equal(corrupt.notes.length, 1)
assert.deepEqual(corrupt.notes[0], {
  id: 'a',
  title: 'Hi',
  html: '<p>ok</p>',
  createdAt: 1000,
  updatedAt: 1000,
})

const validActive = normalizeNotesStore(
  {
    version: 1,
    activeId: 'b',
    notes: [
      { id: 'a', title: 'A', html: '<p>a</p>', createdAt: 10, updatedAt: 20 },
      { id: 'b', title: 'B', html: '<b>b</b>', createdAt: 30, updatedAt: 25 },
    ],
  },
  1000,
)
assert.equal(validActive.activeId, 'b')
assert.equal(validActive.notes.length, 2)
assert.equal(validActive.notes[1]?.updatedAt, 30)
assert.equal(validActive.notes[1]?.createdAt, 30)

const deduped = normalizeNotesStore(
  {
    version: 1,
    activeId: 'dup',
    notes: [
      { id: 'dup', title: 'First', html: '<p>one</p>', createdAt: 1, updatedAt: 1 },
      { id: 'dup', title: 'Second', html: '<p>two</p>', createdAt: 2, updatedAt: 2 },
      { id: '', title: 'Third', html: '<p>three</p>', createdAt: 3, updatedAt: 3 },
      { id: 'dup', title: 'Fourth', html: '<p>four</p>', createdAt: 4, updatedAt: 4 },
      { id: 'note-rs-1', title: 'Reserved', html: '<p>five</p>', createdAt: 5, updatedAt: 5 },
    ],
  },
  1000,
)
assert.equal(deduped.notes.length, 5)
assert.equal(deduped.notes[0]?.id, 'dup')
assert.equal(deduped.notes[0]?.title, 'First')
// Collision with reserved note-rs-1 (1000 base36 = rs) must fall back to a suffix.
assert.equal(deduped.notes[1]?.id, 'note-rs-1-2')
assert.equal(new Set(deduped.notes.map((n) => n.id)).size, 5)
assert.equal(deduped.notes.every((n) => n.id.length > 0), true)
assert.equal(deduped.activeId, 'dup')

const legacyArray = normalizeNotesStore([{ title: 'Legacy', html: '<b>old</b>' }], 5000)
assert.equal(legacyArray.notes.length, 1)
assert.equal(legacyArray.notes[0]?.title, 'Legacy')
assert.equal(legacyArray.notes[0]?.html, '<b>old</b>')
assert.equal(legacyArray.notes[0]?.createdAt, 5000)
assert.equal(legacyArray.notes[0]?.updatedAt, 5000)
assert.equal(legacyArray.activeId, legacyArray.notes[0]?.id)

const legacySingle = normalizeNotesStore(
  { title: 'Solo', body: '<p>legacy body</p><img src=x onerror=alert(1)>' },
  6000,
)
assert.equal(legacySingle.notes.length, 1)
assert.equal(legacySingle.notes[0]?.title, 'Solo')
assert.equal(legacySingle.notes[0]?.html, '<p>legacy body</p>')

const longTitle = normalizeNotesStore(
  { notes: [{ id: 't', title: 'x'.repeat(NOTE_TITLE_MAX + 20), html: '', createdAt: 1, updatedAt: 1 }] },
  1000,
)
assert.equal(longTitle.notes[0]?.title.length, NOTE_TITLE_MAX)

const emojiTitle = normalizeNotesStore(
  {
    notes: [
      {
        id: 'emoji',
        title: `${'a'.repeat(NOTE_TITLE_MAX - 1)}😀`,
        html: '',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  },
  1000,
)
assert.equal(emojiTitle.notes[0]?.title, 'a'.repeat(NOTE_TITLE_MAX - 1))

// Timestamp range: reject values outside JS Date range.
const hugeStamp = normalizeNotesStore(
  {
    notes: [
      { id: 'ts', title: 'TS', html: '', createdAt: 1e20, updatedAt: 1e20 },
    ],
  },
  1234,
)
assert.equal(hugeStamp.notes[0]?.createdAt, 1234)
assert.equal(hugeStamp.notes[0]?.updatedAt, 1234)
const boundaryStamp = normalizeNotesStore(
  {
    notes: [
      {
        id: 'ts',
        title: 'TS',
        html: '',
        createdAt: 8_640_000_000_000_000,
        updatedAt: 8_640_000_000_000_000,
      },
    ],
  },
  1234,
)
assert.equal(boundaryStamp.notes[0]?.createdAt, 8_640_000_000_000_000)

const alreadyFresh: NotesStore = {
  version: 1,
  activeId: 'x',
  notes: [makeNote('x', 'Keep', '<p>keep</p>')],
}
assert.deepEqual(normalizeNotesStore(alreadyFresh, 9000), alreadyFresh)

// mergeNotesStores
function makeStampedNote(
  id: string,
  title: string,
  html: string,
  createdAt: number,
  updatedAt: number,
): Note {
  return { id, title, html, createdAt, updatedAt }
}
const mergeLocal: NotesStore = {
  version: 1,
  activeId: 'a',
  notes: [
    makeStampedNote('a', 'Local A', '<p>local</p>', 1000, 2000),
    makeStampedNote('local-only', 'Local only', '<p>l</p>', 1500, 1500),
  ],
}
const mergeRemote: NotesStore = {
  version: 1,
  activeId: 'remote',
  notes: [
    makeStampedNote('a', 'Remote A', '<p>remote</p>', 1000, 3000),
    makeStampedNote('remote-only', 'Remote only', '<p>r</p>', 2500, 2500),
    makeStampedNote('remote', 'Remote active', '', 500, 500),
  ],
}
const merged = mergeNotesStores(mergeLocal, mergeRemote)
assert.equal(merged.activeId, 'a')
assert.equal(merged.notes.find((n) => n.id === 'a')?.title, 'Remote A')
assert.equal(merged.notes.find((n) => n.id === 'local-only')?.title, 'Local only')
assert.equal(merged.notes.find((n) => n.id === 'remote-only')?.title, 'Remote only')
assert.deepEqual(merged.notes.map((n) => n.id), ['remote-only', 'local-only', 'a', 'remote'])
// Active note stays per-tab: a valid local activeId is never hijacked by remote.
assert.equal(mergeNotesStores(mergeLocal, mergeRemote).activeId, 'a')
assert.equal(mergeNotesStores({ ...mergeLocal, activeId: 'missing' }, mergeRemote).activeId, 'remote')

// Fresh tab's sole pristine Untitled note is dropped once remote has notes.
const freshLocal = normalizeNotesStore(undefined, 1000)
const freshMerged = mergeNotesStores(freshLocal, mergeRemote)
assert.equal(freshMerged.notes.some((n) => n.id === freshLocal.notes[0]?.id), false)
assert.equal(freshMerged.notes.length, mergeRemote.notes.length)
assert.equal(freshMerged.activeId, 'remote')
// A pristine new note kept beside other local notes must survive.
const newNoteLocal: NotesStore = {
  version: 1,
  activeId: 'new',
  notes: [
    makeStampedNote('new', '', '', 4000, 4000),
    makeStampedNote('keep', 'Keep', '<p>keep</p>', 500, 500),
  ],
}
const newNoteMerged = mergeNotesStores(newNoteLocal, mergeRemote)
assert.equal(newNoteMerged.notes.some((n) => n.id === 'new'), true)
assert.equal(newNoteMerged.activeId, 'new')

const tieLocal: NotesStore = {
  version: 1,
  activeId: 'x',
  notes: [makeStampedNote('x', 'Alpha', '<p>1</p>', 10, 10)],
}
const tieRemote: NotesStore = {
  version: 1,
  activeId: 'x',
  notes: [makeStampedNote('x', 'Zulu', '<p>2</p>', 10, 10)],
}
assert.equal(mergeNotesStores(tieLocal, tieRemote).notes[0]?.title, 'Zulu')
assert.equal(mergeNotesStores(tieRemote, tieLocal).notes[0]?.title, 'Zulu')

const protectedLocal: NotesStore = {
  version: 1,
  activeId: 'mine',
  notes: [makeStampedNote('mine', 'Mine', '<p>draft</p>', 100, 100)],
}
const protectedRemote: NotesStore = {
  version: 1,
  activeId: 'other',
  notes: [
    makeStampedNote('mine', 'Remote overwrite', '<p>remote</p>', 100, 9999),
    makeStampedNote('other', 'Other', '', 200, 200),
  ],
}
const protectedMerge = mergeNotesStores(protectedLocal, protectedRemote, {
  protectedNote: protectedLocal.notes[0] ?? null,
})
assert.equal(protectedMerge.activeId, 'mine')
assert.equal(protectedMerge.notes.find((n) => n.id === 'mine')?.title, 'Mine')
assert.equal(protectedMerge.notes.some((n) => n.id === 'other'), true)

// Note images: sanitizer only keeps a valid data-note-image ref in canonical form.
assert.equal(sanitizeNoteHtml('<img data-note-image="img-1">'), '<img data-note-image="img-1">')
assert.equal(
  sanitizeNoteHtml(
    '<IMG DATA-NOTE-IMAGE="abc-123" src="blob:https://x" alt="Image" onerror="alert(1)" style="width:1px">',
  ),
  '<img data-note-image="abc-123">',
)
assert.equal(
  sanitizeNoteHtml("<p>a<img data-note-image='a1' src=x>b</p>"),
  '<p>a<img data-note-image="a1">b</p>',
)
assert.equal(sanitizeNoteHtml('<img data-note-image="abc" />'), '<img data-note-image="abc">')
assert.equal(
  sanitizeNoteHtml('<img data-note-image="abc" src="blob:chrome-extension://id/1" alt="Image" data-missing="true">'),
  '<img data-note-image="abc">',
)
assert.equal(sanitizeNoteHtml('<img data-note-image="first" data-note-image="second">'), '<img data-note-image="first">')
assert.equal(sanitizeNoteHtml('<img data-note-image="bad_id" data-note-image="good">'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="img-1"></img>'), '<img data-note-image="img-1">')
assert.equal(sanitizeNoteHtml('</img>'), '')

assert.equal(sanitizeNoteHtml('<img>'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="">'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="ABC">'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="-abc">'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="_abc">'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="../secret">'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="abc/def">'), '')
assert.equal(sanitizeNoteHtml('<img data-note-image="a b">'), '')
assert.equal(sanitizeNoteHtml(`<img data-note-image="${'a'.repeat(65)}">`), '')
assert.equal(
  sanitizeNoteHtml(`<img data-note-image="${'a'.repeat(64)}">`),
  `<img data-note-image="${'a'.repeat(64)}">`,
)
assert.equal(
  sanitizeNoteHtml('<img data-note-image="ok" onerror="alert(1)" src="javascript:alert(1)">'),
  '<img data-note-image="ok">',
)

// Note images: text helpers treat a valid ref as [Image].
assert.equal(htmlToText('<p><img data-note-image="img-1"></p>'), '[Image]')
assert.equal(
  htmlToText('<p>Hi <img data-note-image="img-1" src="blob:x"> there</p>'),
  'Hi\n[Image]\nthere',
)
assert.equal(
  htmlToText('<img data-note-image="img-1"><p>caption after image</p>'),
  '[Image]\ncaption after image',
)
assert.equal(
  wordCount('<img data-note-image="img-1"><p>caption after image</p>'),
  4,
)
assert.equal(htmlToText('<p><img src=x onerror=alert(1)></p>'), '')
assert.equal(notePreview('<p><img data-note-image="img-1"></p>'), '[Image]')
assert.equal(wordCount('<p><img data-note-image="img-1"></p>'), 1)
assert.deepEqual(
  filterNotes(
    [{ id: 'img', title: 'Screenshot', html: '<p><img data-note-image="img-1"></p>', createdAt: 1, updatedAt: 1 }],
    'image',
  ).map((n) => n.id),
  ['img'],
)

// Note images: normalize keeps refs and strips hydrated attributes / invalid imgs.
const imageStore = normalizeNotesStore(
  {
    version: 1,
    activeId: 'pic',
    notes: [
      {
        id: 'pic',
        title: 'Pic',
        html: '<p>a<img data-note-image="img-1" src="blob:x" alt="Image"></p><img src=x onerror=alert(1)>',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  },
  1000,
)
assert.equal(imageStore.notes[0]?.html, '<p>a<img data-note-image="img-1"></p>')

const imageMerge = mergeNotesStores(
  {
    version: 1,
    activeId: 'pic',
    notes: [makeNote('pic', 'Pic', '<p><img data-note-image="img-1"></p>')],
  },
  { version: 1, activeId: 'pic', notes: [] },
)
assert.equal(imageMerge.notes[0]?.html, '<p><img data-note-image="img-1"></p>')

// Note image ids
assert.deepEqual(
  noteImageIds('<p><img data-note-image="b"><img data-note-image="a"><img data-note-image="b"></p>'),
  ['b', 'a'],
)
assert.deepEqual(
  noteImageIds('<img src=x onerror=alert(1)><img data-note-image="Bad"><img data-note-image="ok">'),
  ['ok'],
)
assert.deepEqual(noteImageIds('<img data-note-image="img-1" src="blob:x" alt="Image">'), ['img-1'])
assert.deepEqual(noteImageIds(''), [])
assert.deepEqual(noteImageIds(null as unknown as string), [])

// Note image export for rich copy
const pngDataUrl = 'data:image/png;base64,iVBORw0KGgo='
assert.equal(
  exportNoteHtml(
    '<p>a<img data-note-image="img-1" src="blob:x">b</p>',
    new Map([['img-1', pngDataUrl]]),
  ),
  `<p>a<img src="${pngDataUrl}" alt="Image">b</p>`,
)
assert.equal(
  exportNoteHtml('<img data-note-image="img-1">', { 'img-1': pngDataUrl }),
  `<img src="${pngDataUrl}" alt="Image">`,
)
assert.equal(
  exportNoteHtml('<p>a<img data-note-image="missing">b</p>', {}),
  '<p>ab</p>',
)
for (const mime of ['jpeg', 'webp', 'gif']) {
  const url = `data:image/${mime};base64,AAAA`
  assert.equal(
    exportNoteHtml('<img data-note-image="m">', { m: url }),
    `<img src="${url}" alt="Image">`,
  )
}
for (const bad of [
  'javascript:alert(1)',
  'data:image/svg+xml;base64,AAAA',
  'data:text/html;base64,AAAA',
  'data:image/png,AAAA',
  'data:image/png;base64,',
  'data:image/png;base64,AA"AA',
]) {
  assert.equal(exportNoteHtml('<img data-note-image="x">', { x: bad }), '')
}
assert.equal(
  exportNoteHtml(
    '<img data-note-image="d"><img data-note-image="d">',
    { d: pngDataUrl },
  ),
  `<img src="${pngDataUrl}" alt="Image"><img src="${pngDataUrl}" alt="Image">`,
)
assert.equal(exportNoteHtml('<img src=x onerror=alert(1)>', {}), '')
assert.equal(exportNoteHtml('', { d: pngDataUrl }), '')

console.log('notes.test: ok')
