import assert from 'node:assert/strict'
import {
  NOTES_EXPORT_APP,
  NOTES_EXPORT_VERSION,
  NOTES_IMPORT_MAX_BYTES,
  NOTES_IMPORT_MAX_IMAGES,
  NOTES_IMPORT_MAX_MB,
  NOTES_IMPORT_MAX_NOTES,
  NOTES_STORAGE_KEY,
  NOTE_IMAGE_MAX_BYTES,
  NOTE_TITLE_MAX,
  createNote,
  exportNoteHtml,
  exportNotesJson,
  filterNotes,
  noteHtmlToText,
  isValidNoteImageBase64,
  makeNoteExportImage,
  mergeNotesStores,
  normalizeNoteImageType,
  normalizeNotesStore,
  noteImageBase64Bytes,
  noteImageIds,
  notePreview,
  parseNotesImport,
  planNoteImageImport,
  remapNoteImageIds,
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

// noteHtmlToText
assert.equal(noteHtmlToText('<p>Hello <b>world</b></p>'), 'Hello world')
assert.equal(
  noteHtmlToText('<h2>Title</h2><p>Line one<br>Line two</p><ul><li>One</li><li>Two</li></ul>'),
  'Title\nLine one\nLine two\nOne\nTwo',
)
assert.equal(noteHtmlToText('<p>a</p><hr><p>b</p>'), 'a\nb')
assert.equal(noteHtmlToText('<hr>'), '')
assert.equal(noteHtmlToText('&amp; &lt; &gt; &quot; &nbsp; &#65; &#x42;'), '& < > " A B')
assert.equal(noteHtmlToText('<p>a</p><script>evil()</script><style>x{}</style>'), 'a')
assert.equal(noteHtmlToText('<p>a<!-- hidden -->b</p>'), 'ab')
assert.equal(noteHtmlToText('<div>a <em>b</em></div>'), 'a b')
assert.equal(noteHtmlToText('caf&eacute; &ntilde;'), 'café ñ')
assert.equal(noteHtmlToText('&#xD800;'), '\uFFFD')
assert.equal(noteHtmlToText('&#x1F600;'), '😀')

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
assert.equal(noteHtmlToText('<p><img data-note-image="img-1"></p>'), '[Image]')
assert.equal(
  noteHtmlToText('<p>Hi <img data-note-image="img-1" src="blob:x"> there</p>'),
  'Hi\n[Image]\nthere',
)
assert.equal(
  noteHtmlToText('<img data-note-image="img-1"><p>caption after image</p>'),
  '[Image]\ncaption after image',
)
assert.equal(
  wordCount('<img data-note-image="img-1"><p>caption after image</p>'),
  4,
)
assert.equal(noteHtmlToText('<p><img src=x onerror=alert(1)></p>'), '')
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

function okImport(result: ReturnType<typeof parseNotesImport>) {
  if (!result.ok) assert.fail(result.error)
  return result
}

// Notes export shape and sanitization
const exportSource: Note[] = [
  makeStampedNote(
    'exp-1',
    'First',
    '<p>Hello <b>world</b></p><script>alert(1)</script>',
    1000,
    2000,
  ),
  makeStampedNote('exp-2', 'Second', '<p>Second</p>', 3000, 3000),
]
const exportedAt = 1700000000000
const exportedJson = exportNotesJson(exportSource, exportedAt)
const exportedPayload = JSON.parse(exportedJson) as {
  app: string
  version: number
  exportedAt: string
  notes: Note[]
}
assert.equal(exportedPayload.app, NOTES_EXPORT_APP)
assert.equal(exportedPayload.app, 'mea-toolkit-notes')
assert.equal(exportedPayload.version, NOTES_EXPORT_VERSION)
assert.equal(exportedPayload.version, 1)
assert.equal(exportedPayload.exportedAt, new Date(exportedAt).toISOString())
assert.deepEqual(Object.keys(exportedPayload).sort(), ['app', 'exportedAt', 'notes', 'version'])
assert.equal(exportedPayload.notes.length, 2)
assert.deepEqual(Object.keys(exportedPayload.notes[0] ?? {}).sort(), [
  'createdAt',
  'html',
  'id',
  'title',
  'updatedAt',
])
assert.deepEqual(exportedPayload.notes[0], {
  id: 'exp-1',
  title: 'First',
  html: '<p>Hello <b>world</b></p>',
  createdAt: 1000,
  updatedAt: 2000,
})
assert.equal(exportedJson.includes('\n'), false)

// Export/import round trip
const roundTrip = okImport(parseNotesImport(exportedJson, [], exportedAt + 1))
assert.equal(roundTrip.imported, 2)
assert.equal(roundTrip.skipped, 0)
assert.deepEqual(roundTrip.notes, exportedPayload.notes)

// BOM-prefixed export files still parse
const bomImport = okImport(parseNotesImport(`\uFEFF${exportedJson}`, [], exportedAt + 2))
assert.equal(bomImport.imported, 2)
assert.deepEqual(bomImport.notes, exportedPayload.notes)

// Additive import keeps existing notes and appends imported ones
const existingThree: Note[] = [
  makeStampedNote('keep-1', 'Keep 1', '<p>one</p>', 10, 20),
  makeStampedNote('keep-2', 'Keep 2', '<p>two</p>', 30, 30),
  makeStampedNote('keep-3', 'Keep 3', '<p>three</p>', 40, 40),
]
const twoNoteJson = exportNotesJson(
  [
    makeStampedNote('add-1', 'Add 1', '<p>four</p>', 50, 50),
    makeStampedNote('add-2', 'Add 2', '<p>five</p>', 60, 60),
  ],
  5000,
)
const additive = okImport(parseNotesImport(twoNoteJson, existingThree, 6000))
assert.equal(additive.notes.length, 5)
assert.equal(additive.imported, 2)
assert.equal(additive.skipped, 0)
assert.deepEqual(additive.notes.slice(0, 3), existingThree)
assert.notEqual(additive.notes, existingThree)
assert.notEqual(additive.notes[0], existingThree[0])
assert.deepEqual(additive.notes.slice(3).map((note) => note.id), ['add-1', 'add-2'])
assert.equal(existingThree.length, 3)

// Repeated import of the same file is idempotent
const repeatAdditive = okImport(parseNotesImport(twoNoteJson, additive.notes, 6001))
assert.equal(repeatAdditive.imported, 0)
assert.equal(repeatAdditive.skipped, 2)
assert.equal(repeatAdditive.notes.length, 5)
assert.deepEqual(repeatAdditive.notes, additive.notes)

// Id collision gives imported note a fresh id; existing note stays untouched
const collisionExisting = [makeStampedNote('shared-id', 'Local title', '<p>local</p>', 100, 100)]
const collisionJson = exportNotesJson(
  [makeStampedNote('shared-id', 'Imported title', '<p>imported</p>', 200, 200)],
  900,
)
const collided = okImport(parseNotesImport(collisionJson, collisionExisting, 900))
assert.equal(collided.imported, 1)
assert.equal(collided.skipped, 0)
assert.equal(collided.notes.length, 2)
assert.deepEqual(collided.notes[0], collisionExisting[0])
assert.equal(collided.notes[1]?.title, 'Imported title')
assert.notEqual(collided.notes[1]?.id, 'shared-id')
assert.equal((collided.notes[1]?.id ?? '').length > 0, true)
assert.equal(new Set(collided.notes.map((note) => note.id)).size, 2)
assert.deepEqual(collisionExisting, [
  makeStampedNote('shared-id', 'Local title', '<p>local</p>', 100, 100),
])
const collidedAgain = okImport(parseNotesImport(collisionJson, collided.notes, 901))
assert.equal(collidedAgain.imported, 0)
assert.equal(collidedAgain.skipped, 1)
assert.deepEqual(collidedAgain.notes, collided.notes)

// Same id + content with older timestamps is treated as a duplicate
const sameExisting = [makeStampedNote('same', 'Same', '<p>body</p>', 100, 200)]
const sameJson = JSON.stringify({
  app: NOTES_EXPORT_APP,
  version: NOTES_EXPORT_VERSION,
  exportedAt: new Date(1000).toISOString(),
  notes: [{ id: 'same', title: 'Same', html: '<p>body</p>', createdAt: 999, updatedAt: 999 }],
})
const sameImport = okImport(parseNotesImport(sameJson, sameExisting, 1000))
assert.equal(sameImport.imported, 0)
assert.equal(sameImport.skipped, 1)
assert.deepEqual(sameImport.notes, sameExisting)

// Invalid payload shapes are rejected without throwing
const invalidPayloads = [
  '',
  '   ',
  '{not json',
  'null',
  '[]',
  JSON.stringify({ app: 'other-app', version: 1, notes: [] }),
  JSON.stringify({ app: NOTES_EXPORT_APP, version: 2, notes: [] }),
  JSON.stringify({ app: NOTES_EXPORT_APP, version: 1, notes: {} }),
  JSON.stringify({ app: NOTES_EXPORT_APP, version: 1 }),
]
for (const payload of invalidPayloads) {
  assert.equal(parseNotesImport(payload, [], 1000).ok, false)
}
assert.equal(parseNotesImport(null as unknown as string, [], 1000).ok, false)

// Empty notes list is valid and leaves existing notes intact
const emptyNotesImport = okImport(
  parseNotesImport(
    JSON.stringify({ app: NOTES_EXPORT_APP, version: NOTES_EXPORT_VERSION, notes: [] }),
    existingThree,
    1000,
  ),
)
assert.equal(emptyNotesImport.imported, 0)
assert.equal(emptyNotesImport.skipped, 0)
assert.deepEqual(emptyNotesImport.notes, existingThree)

// Invalid entries are skipped while valid entries still import
const mixedJson = JSON.stringify({
  app: NOTES_EXPORT_APP,
  version: NOTES_EXPORT_VERSION,
  notes: [
    null,
    'string',
    42,
    [],
    {},
    { id: 'bad-title', title: 7, html: '<p>no</p>' },
    { id: 'bad-html', title: 'No html', html: ['x'] },
    {
      id: 'valid',
      title: 'Valid',
      html: '<p onclick="x">ok<script>evil()</script></p>',
      createdAt: 10,
      updatedAt: 20,
    },
  ],
})
const mixed = okImport(parseNotesImport(mixedJson, existingThree, 1000))
assert.equal(mixed.imported, 1)
assert.equal(mixed.skipped, 7)
assert.equal(mixed.notes.length, 4)
assert.deepEqual(mixed.notes[3], {
  id: 'valid',
  title: 'Valid',
  html: '<p>ok</p>',
  createdAt: 10,
  updatedAt: 20,
})

// Huge strings are truncated (title/id) or rejected (file over size cap)
const longImport = okImport(
  parseNotesImport(
    JSON.stringify({
      app: NOTES_EXPORT_APP,
      version: NOTES_EXPORT_VERSION,
      notes: [
        {
          id: 'i'.repeat(300),
          title: 't'.repeat(NOTE_TITLE_MAX + 80),
          html: '<p>long</p>',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    }),
    [],
    1,
  ),
)
assert.equal(longImport.imported, 1)
assert.equal(longImport.notes[0]?.id.length, 120)
assert.equal(longImport.notes[0]?.title.length, NOTE_TITLE_MAX)
assert.equal(NOTES_IMPORT_MAX_MB, 64)
assert.equal(NOTES_IMPORT_MAX_BYTES, 64 * 1024 * 1024)
assert.equal(parseNotesImport(`{"notes":"${'x'.repeat(NOTES_IMPORT_MAX_BYTES)}"}`, [], 1000).ok, false)
const overLimit = parseNotesImport(`{"notes":"${'x'.repeat(NOTES_IMPORT_MAX_BYTES)}"}`, [], 1000)
assert.equal(
  overLimit.ok ? '' : overLimit.error,
  `The file is too large (max ${NOTES_IMPORT_MAX_MB} MB).`,
)

// Too many notes is rejected as a whole file
const manyNotes = Array.from({ length: NOTES_IMPORT_MAX_NOTES + 1 }, (_, index) => ({
  id: `n-${index}`,
  title: 'Note',
  html: '<p>x</p>',
  createdAt: 1,
  updatedAt: 1,
}))
const tooMany = parseNotesImport(
  JSON.stringify({ app: NOTES_EXPORT_APP, version: NOTES_EXPORT_VERSION, notes: manyNotes }),
  [],
  1000,
)
assert.equal(tooMany.ok, false)

// Timestamps keep valid values and fall back to now when missing/invalid
const stampJson = JSON.stringify({
  app: NOTES_EXPORT_APP,
  version: NOTES_EXPORT_VERSION,
  notes: [
    { id: 'missing-ts', title: 'Missing', html: '<p>m</p>' },
    { id: 'bad-ts', title: 'Bad', html: '<p>b</p>', createdAt: -5, updatedAt: 'later' },
    { id: 'valid-ts', title: 'Valid', html: '<p>v</p>', createdAt: 123, updatedAt: 456 },
    { id: 'clamp-ts', title: 'Clamp', html: '<p>c</p>', createdAt: 1000, updatedAt: 10 },
    { id: 'future-ts', title: 'Future', html: '<p>f</p>', createdAt: 1e20, updatedAt: 1e20 },
  ],
})
const stamps = okImport(parseNotesImport(stampJson, [], 777777))
assert.equal(stamps.imported, 5)
assert.deepEqual(
  stamps.notes.map((note) => [note.createdAt, note.updatedAt]),
  [
    [777777, 777777],
    [777777, 777777],
    [123, 456],
    [1000, 1000],
    [777777, 777777],
  ],
)

// Imported HTML is sanitized through the existing allow-list
const unsafeJson = JSON.stringify({
  app: NOTES_EXPORT_APP,
  version: NOTES_EXPORT_VERSION,
  notes: [
    {
      id: 'unsafe',
      title: 'Unsafe',
      html: '<p onclick="alert(1)">Hi<script>alert(2)</script><img src=x onerror=alert(3)></p><img data-note-image="pic-1" src="blob:x" onerror="alert(4)"><a href="javascript:alert(5)">link</a>',
      createdAt: 50,
      updatedAt: 60,
    },
  ],
})
const sanitizedImport = okImport(parseNotesImport(unsafeJson, [], 1000))
assert.equal(
  sanitizedImport.notes[0]?.html,
  '<p>Hi</p><img data-note-image="pic-1">link',
)
assert.deepEqual(sanitizedImport.images, [])

// Note image export/import helpers
assert.equal(NOTES_IMPORT_MAX_IMAGES, 500)
assert.equal(NOTE_IMAGE_MAX_BYTES, 10 * 1024 * 1024)

// Image type normalization and base64 validation
assert.equal(normalizeNoteImageType('image/png'), 'image/png')
assert.equal(normalizeNoteImageType('IMAGE/JPG'), 'image/jpeg')
assert.equal(normalizeNoteImageType(' image/jpeg '), 'image/jpeg')
assert.equal(normalizeNoteImageType('image/webp'), 'image/webp')
assert.equal(normalizeNoteImageType('image/gif'), 'image/gif')
assert.equal(normalizeNoteImageType('image/svg+xml'), null)
assert.equal(normalizeNoteImageType(null), null)
assert.equal(isValidNoteImageBase64('iVBORw0KGgo='), true)
assert.equal(isValidNoteImageBase64('AAAA'), true)
for (const bad of [
  '',
  'AAA',
  'AA=A',
  'A===',
  'data:image/png;base64,AAAA',
  'AA AA',
  'AA\nAA',
  '!!!!',
  null,
  42,
]) {
  assert.equal(isValidNoteImageBase64(bad), false)
}
assert.equal(noteImageBase64Bytes('iVBORw0KGgo='), 8)
assert.equal(noteImageBase64Bytes('AAAA'), 3)
assert.equal(noteImageBase64Bytes('AA=='), 1)
assert.equal(noteImageBase64Bytes('AAA='), 2)
assert.equal(noteImageBase64Bytes('bad'), 0)
assert.deepEqual(makeNoteExportImage('img-1', 'image/jpg', 'AAAA'), {
  id: 'img-1',
  type: 'image/jpeg',
  data: 'AAAA',
})
assert.equal(makeNoteExportImage('bad_id', 'image/png', 'AAAA'), null)
assert.equal(makeNoteExportImage('img-1', 'image/svg+xml', 'AAAA'), null)
assert.equal(makeNoteExportImage('img-1', 'image/png', 'bad'), null)
assert.equal(makeNoteExportImage('img-1', 'image/png', ''), null)

function base64ForBytes(size: number): string {
  const full = Math.floor(size / 3)
  const rem = size % 3
  if (rem === 0) return 'A'.repeat(full * 4)
  if (rem === 1) return `${'A'.repeat(full * 4)}AA==`
  return `${'A'.repeat(full * 4)}AAA=`
}

const maxImageBase64 = base64ForBytes(NOTE_IMAGE_MAX_BYTES)
const overImageBase64 = base64ForBytes(NOTE_IMAGE_MAX_BYTES + 1)
assert.equal(noteImageBase64Bytes(maxImageBase64), NOTE_IMAGE_MAX_BYTES)
assert.equal(noteImageBase64Bytes(overImageBase64), NOTE_IMAGE_MAX_BYTES + 1)
assert.equal(makeNoteExportImage('img-max', 'image/png', maxImageBase64)?.id, 'img-max')
assert.equal(makeNoteExportImage('img-over', 'image/png', overImageBase64), null)

// Export includes only referenced images, normalized type and base64-only data
const imgBase64 = 'iVBORw0KGgo='
const imageExportNotes: Note[] = [
  makeStampedNote(
    'img-note-1',
    'Pics',
    '<p>a</p><img data-note-image="img-one"><img data-note-image="img-two">',
    1000,
    2000,
  ),
  makeStampedNote(
    'img-note-2',
    'More',
    '<img data-note-image="img-one"><img src=x onerror=alert(1)>',
    3000,
    3000,
  ),
]
const imageSources = new Map<string, { type: string; data: string }>([
  ['img-unused', { type: 'image/png', data: imgBase64 }],
  ['img-one', { type: 'image/jpg', data: imgBase64 }],
  ['img-two', { type: 'image/gif', data: 'AAAA' }],
])
const imageExportJson = exportNotesJson(imageExportNotes, 5000, imageSources)
const imageExportPayload = JSON.parse(imageExportJson) as {
  app: string
  version: number
  notes: Note[]
  images?: Array<{ id: string; type: string; data: string }>
}
assert.deepEqual(Object.keys(imageExportPayload).sort(), [
  'app',
  'exportedAt',
  'images',
  'notes',
  'version',
])
assert.deepEqual(imageExportPayload.images, [
  { id: 'img-one', type: 'image/jpeg', data: imgBase64 },
  { id: 'img-two', type: 'image/gif', data: 'AAAA' },
])
assert.equal(imageExportJson.includes('img-unused'), false)
assert.equal(imageExportJson.includes('\n'), false)

// Record source also accepted; unreferenced and missing images omit the key
const recordExport = JSON.parse(
  exportNotesJson(imageExportNotes, 5000, {
    'img-one': { type: 'image/png', data: 'AAAA' },
  }),
) as { images?: unknown }
assert.deepEqual(recordExport.images, [{ id: 'img-one', type: 'image/png', data: 'AAAA' }])
const noImageRefs = JSON.parse(
  exportNotesJson([makeStampedNote('plain', 'Plain', '<p>x</p>', 1, 1)], 1, {
    'img-one': { type: 'image/png', data: 'AAAA' },
  }),
) as { images?: unknown }
assert.equal('images' in noImageRefs, false)
const missingImageExport = JSON.parse(
  exportNotesJson(
    [makeStampedNote('missing-img-note', 'Missing', '<img data-note-image="img-gone">', 1, 1)],
    1,
    { 'img-one': { type: 'image/png', data: 'AAAA' } },
  ),
) as { images?: unknown }
assert.equal('images' in missingImageExport, false)

// Export drops invalid mime, bad base64, and oversize images for referenced ids
const badImageNote = [makeStampedNote('bad-img', 'Bad', '<img data-note-image="img-bad">', 1, 1)]
for (const source of [
  { 'img-bad': { type: 'image/svg+xml', data: 'AAAA' } },
  { 'img-bad': { type: 'image/png', data: 'not-base64!' } },
  { 'img-bad': { type: 'image/png', data: 'data:image/png;base64,AAAA' } },
  { 'img-bad': { type: 'image/png', data: overImageBase64 } },
  { 'img-bad': 'not-an-object' },
]) {
  const dropped = JSON.parse(exportNotesJson(badImageNote, 1, source as never)) as {
    images?: unknown
  }
  assert.equal('images' in dropped, false)
}

// Export/import round trip preserves notes and images
const imageRoundTrip = okImport(parseNotesImport(imageExportJson, [], 6000))
assert.equal(imageRoundTrip.imported, 2)
assert.equal(imageRoundTrip.skipped, 0)
assert.deepEqual(imageRoundTrip.images, imageExportPayload.images)
assert.deepEqual(imageRoundTrip.notes, imageExportPayload.notes)

// Additive import into existing notes keeps existing notes and returns images
const existingWithImages: Note[] = [
  makeStampedNote('local-1', 'Local', '<p>local</p><img data-note-image="local-img">', 10, 20),
]
const imageAdditive = okImport(parseNotesImport(imageExportJson, existingWithImages, 6000))
assert.equal(imageAdditive.imported, 2)
assert.equal(imageAdditive.notes.length, 3)
assert.deepEqual(imageAdditive.notes.slice(0, 1), existingWithImages)
assert.deepEqual(imageAdditive.notes.slice(1), imageExportPayload.notes)
assert.deepEqual(imageAdditive.images, imageExportPayload.images)
assert.equal(existingWithImages.length, 1)

// Repeated import skips all notes and returns no images
const repeatImages = okImport(parseNotesImport(imageExportJson, imageAdditive.notes, 6001))
assert.equal(repeatImages.imported, 0)
assert.equal(repeatImages.skipped, 2)
assert.deepEqual(repeatImages.images, [])
assert.deepEqual(repeatImages.notes, imageAdditive.notes)

// Images referenced only by skipped duplicates are not returned
const duplicateWithImage = JSON.stringify({
  app: NOTES_EXPORT_APP,
  version: NOTES_EXPORT_VERSION,
  notes: [
    {
      id: 'dup-img-note',
      title: 'Dup',
      html: '<img data-note-image="img-dup">',
      createdAt: 1,
      updatedAt: 1,
    },
  ],
  images: [{ id: 'img-dup', type: 'image/png', data: 'AAAA' }],
})
const skippedImage = okImport(
  parseNotesImport(
    duplicateWithImage,
    [makeStampedNote('dup-img-note', 'Dup', '<img data-note-image="img-dup">', 1, 1)],
    1000,
  ),
)
assert.equal(skippedImage.imported, 0)
assert.equal(skippedImage.skipped, 1)
assert.deepEqual(skippedImage.images, [])

// Malformed entries, bad mime/base64, duplicates and unreferenced images are skipped
const malformedImagesJson = JSON.stringify({
  app: NOTES_EXPORT_APP,
  version: NOTES_EXPORT_VERSION,
  notes: [
    {
      id: 'img-valid',
      title: 'Valid img',
      html: '<p>a</p><img data-note-image="img-good">',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'img-missing',
      title: 'Missing img',
      html: '<img data-note-image="img-missing">',
      createdAt: 2,
      updatedAt: 2,
    },
  ],
  images: [
    null,
    'x',
    42,
    [],
    { id: 'img-good', type: 'image/svg+xml', data: 'AAAA' },
    { id: 'img-good', type: 'IMAGE/JPG', data: imgBase64 },
    { id: 'img-good', type: 'image/png', data: 'AAAA' },
    { id: 'img-unref', type: 'image/png', data: 'AAAA' },
    { id: 'bad_id', type: 'image/png', data: 'AAAA' },
    { id: 'img-missing', type: 'image/png', data: 'bad-base64!' },
  ],
})
const malformedImages = okImport(parseNotesImport(malformedImagesJson, [], 1000))
assert.equal(malformedImages.imported, 2)
assert.deepEqual(malformedImages.images, [{ id: 'img-good', type: 'image/jpeg', data: imgBase64 }])
assert.equal(malformedImages.notes[0]?.html, '<p>a</p><img data-note-image="img-good">')
assert.equal(malformedImages.notes[1]?.html, '<img data-note-image="img-missing">')

// Non-array images field and missing images are tolerated
for (const imagesValue of [{}, 'nope', null, 5]) {
  const tolerated = okImport(
    parseNotesImport(
      JSON.stringify({
        app: NOTES_EXPORT_APP,
        version: NOTES_EXPORT_VERSION,
        notes: [
          {
            id: 'tolerate',
            title: 'Tolerate',
            html: '<img data-note-image="img-x">',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
        images: imagesValue,
      }),
      [],
      1,
    ),
  )
  assert.equal(tolerated.imported, 1)
  assert.deepEqual(tolerated.images, [])
  assert.equal(tolerated.notes[0]?.html, '<img data-note-image="img-x">')
}

// Oversize imported image is skipped while the note still imports
const oversizeImageImport = okImport(
  parseNotesImport(
    JSON.stringify({
      app: NOTES_EXPORT_APP,
      version: NOTES_EXPORT_VERSION,
      notes: [
        {
          id: 'over-img',
          title: 'Over',
          html: '<img data-note-image="img-over">',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      images: [{ id: 'img-over', type: 'image/png', data: overImageBase64 }],
    }),
    [],
    1,
  ),
)
assert.equal(oversizeImageImport.imported, 1)
assert.deepEqual(oversizeImageImport.images, [])
assert.equal(oversizeImageImport.notes[0]?.html, '<img data-note-image="img-over">')

// Too many image entries rejects the file; exactly the cap is accepted
const tooManyImages = parseNotesImport(
  JSON.stringify({
    app: NOTES_EXPORT_APP,
    version: NOTES_EXPORT_VERSION,
    notes: [{ id: 'many-imgs', title: 'Many', html: '<p>x</p>', createdAt: 1, updatedAt: 1 }],
    images: Array.from({ length: NOTES_IMPORT_MAX_IMAGES + 1 }, (_, index) => ({
      id: `img-${index}`,
      type: 'image/png',
      data: 'AAAA',
    })),
  }),
  [],
  1,
)
assert.equal(tooManyImages.ok, false)
assert.equal(
  tooManyImages.ok ? '' : tooManyImages.error,
  `Too many images (max ${NOTES_IMPORT_MAX_IMAGES}).`,
)
const maxImagesAccepted = okImport(
  parseNotesImport(
    JSON.stringify({
      app: NOTES_EXPORT_APP,
      version: NOTES_EXPORT_VERSION,
      notes: [
        {
          id: 'many-imgs-ok',
          title: 'Many ok',
          html: '<img data-note-image="img-limit">',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      images: Array.from({ length: NOTES_IMPORT_MAX_IMAGES }, (_, index) =>
        index === 0
          ? { id: 'img-limit', type: 'image/png', data: 'AAAA' }
          : { id: `img-unused-${index}`, type: 'image/png', data: 'AAAA' },
      ),
    }),
    [],
    1,
  ),
)
assert.deepEqual(maxImagesAccepted.images, [{ id: 'img-limit', type: 'image/png', data: 'AAAA' }])

// remapNoteImageIds only rewrites valid canonical image tags
assert.equal(
  remapNoteImageIds('<p>a<img data-note-image="old" src="blob:x">b</p>', { old: 'new-1' }),
  '<p>a<img data-note-image="new-1">b</p>',
)
assert.equal(
  remapNoteImageIds(
    '<img data-note-image="old"><img data-note-image="keep">',
    new Map([['old', 'fresh']]),
  ),
  '<img data-note-image="fresh"><img data-note-image="keep">',
)
assert.equal(
  remapNoteImageIds('<img data-note-image="old">', { old: 'bad_id' }),
  '<img data-note-image="old">',
)
assert.equal(remapNoteImageIds('<img data-note-image="old">', {}), '<img data-note-image="old">')
assert.equal(
  remapNoteImageIds(
    '<script>alert(1)</script><img data-note-image="old" onerror="x"><p>data-note-image="old"</p>',
    { old: 'new' },
  ),
  '<img data-note-image="new"><p>data-note-image="old"</p>',
)
assert.equal(remapNoteImageIds('<img data-x="old"><img src="old">', { old: 'new' }), '')
assert.equal(remapNoteImageIds('plain old text', { old: 'new' }), 'plain old text')
assert.equal(
  remapNoteImageIds('<img data-note-image="old" data-note-image="old2">', {
    old: 'new',
    old2: 'new2',
  }),
  '<img data-note-image="new">',
)

// Image id collision plan: absent writes, identical reuses, different renames
const bytesA = new Uint8Array([1, 2, 3])
const bytesB = new Uint8Array([1, 2, 4])
assert.deepEqual(
  planNoteImageImport({ id: 'img-one', type: 'image/png', bytes: bytesA }, null, () => 'fresh-1'),
  { id: 'img-one', write: true, remapFrom: null },
)
assert.deepEqual(
  planNoteImageImport(
    { id: 'img-one', type: 'image/png', bytes: new Uint8Array([1, 2, 3]) },
    { type: 'image/png', bytes: bytesA },
    () => 'fresh-1',
  ),
  { id: 'img-one', write: false, remapFrom: null },
)
assert.deepEqual(
  planNoteImageImport(
    { id: 'img-one', type: 'image/jpeg', bytes: bytesA },
    { type: 'image/jpg', bytes: bytesA },
    () => 'fresh-1',
  ),
  { id: 'img-one', write: false, remapFrom: null },
)
assert.deepEqual(
  planNoteImageImport(
    { id: 'img-one', type: 'image/png', bytes: bytesB },
    { type: 'image/png', bytes: bytesA },
    () => 'fresh-1',
  ),
  { id: 'fresh-1', write: true, remapFrom: 'img-one' },
)
assert.deepEqual(
  planNoteImageImport(
    { id: 'img-one', type: 'image/gif', bytes: bytesA },
    { type: 'image/png', bytes: bytesA },
    () => 'fresh-2',
  ),
  { id: 'fresh-2', write: true, remapFrom: 'img-one' },
)
assert.deepEqual(
  planNoteImageImport(
    { id: 'img-one', type: 'image/png', bytes: new Uint8Array([1, 2]) },
    { type: 'image/png', bytes: bytesA },
    () => 'fresh-3',
  ),
  { id: 'fresh-3', write: true, remapFrom: 'img-one' },
)
const collisionPlan = planNoteImageImport(
  { id: 'shared-img', type: 'image/png', bytes: bytesB },
  { type: 'image/png', bytes: bytesA },
  () => 'img-fresh-uuid',
)
assert.equal(
  remapNoteImageIds('<p><img data-note-image="shared-img"></p>', {
    [collisionPlan.remapFrom ?? '']: collisionPlan.id,
  }),
  '<p><img data-note-image="img-fresh-uuid"></p>',
)

// Existing v1 exports without images still import with an empty image list
assert.deepEqual(okImport(parseNotesImport(exportedJson, [], exportedAt + 3)).images, [])

// Re-import after an image ID collision remap is idempotent
const remapExport = JSON.stringify({
  app: NOTES_EXPORT_APP,
  version: NOTES_EXPORT_VERSION,
  notes: [
    {
      id: 'remap-note',
      title: 'Remap note',
      html: '<p>Pic</p><img data-note-image="img-e2e-1">',
      createdAt: 100,
      updatedAt: 200,
    },
  ],
  images: [{ id: 'img-e2e-1', type: 'image/png', data: 'AAAA' }],
})
const localNoteNoCollision = [makeStampedNote('local-1', 'Local', '<p>local</p>', 10, 10)]
const firstRemapImport = okImport(parseNotesImport(remapExport, localNoteNoCollision, 5000))
assert.equal(firstRemapImport.imported, 1)
assert.deepEqual(firstRemapImport.images, [{ id: 'img-e2e-1', type: 'image/png', data: 'AAAA' }])
const remapPlan = planNoteImageImport(
  { id: 'img-e2e-1', type: 'image/png', bytes: new Uint8Array([0, 0, 0]) },
  { type: 'image/png', bytes: new Uint8Array([9, 9, 9]) },
  () => 'img-fresh-1',
)
assert.deepEqual(remapPlan, { id: 'img-fresh-1', write: true, remapFrom: 'img-e2e-1' })
const storedAfterRemap = firstRemapImport.notes.map((note) =>
  note.id === 'remap-note'
    ? { ...note, html: remapNoteImageIds(note.html, { 'img-e2e-1': 'img-fresh-1' }) }
    : note,
)
assert.equal(storedAfterRemap[1]?.html, '<p>Pic</p><img data-note-image="img-fresh-1">')
const reimportAfterRemap = okImport(parseNotesImport(remapExport, storedAfterRemap, 6000))
assert.equal(reimportAfterRemap.imported, 0)
assert.equal(reimportAfterRemap.skipped, 1)
assert.deepEqual(reimportAfterRemap.notes, storedAfterRemap)
assert.deepEqual(reimportAfterRemap.images, [])

// Same-image collision idempotency when the note ID itself also collides
const localCollidingNote = [makeStampedNote('remap-note', 'Local', '<p>local</p>', 1, 1)]
const firstNoteCollision = okImport(parseNotesImport(remapExport, localCollidingNote, 5000))
assert.equal(firstNoteCollision.imported, 1)
assert.notEqual(firstNoteCollision.notes[1]?.id, 'remap-note')
const storedFreshNote = firstNoteCollision.notes.map((note) =>
  note.id === firstNoteCollision.notes[1]?.id
    ? { ...note, html: remapNoteImageIds(note.html, { 'img-e2e-1': 'img-fresh-2' }) }
    : note,
)
const reimportFreshNote = okImport(parseNotesImport(remapExport, storedFreshNote, 6000))
assert.equal(reimportFreshNote.imported, 0)
assert.equal(reimportFreshNote.skipped, 1)
assert.deepEqual(reimportFreshNote.notes, storedFreshNote)
assert.deepEqual(reimportFreshNote.images, [])

// Distinct notes with same title/text but different timestamps still import
const distinctTimestamps = okImport(
  parseNotesImport(
    remapExport,
    [
      makeStampedNote(
        'other-note',
        'Remap note',
        '<p>Pic</p><img data-note-image="img-e2e-1">',
        100,
        201,
      ),
    ],
    6000,
  ),
)
assert.equal(distinctTimestamps.imported, 1)
assert.equal(distinctTimestamps.skipped, 0)

// Same note ID with genuinely different content still imports with a fresh ID
const differentContent = okImport(
  parseNotesImport(
    remapExport,
    [makeStampedNote('remap-note', 'Different title', '<p>other</p>', 100, 200)],
    6000,
  ),
)
assert.equal(differentContent.imported, 1)
assert.equal(differentContent.skipped, 0)
assert.notEqual(differentContent.notes[1]?.id, 'remap-note')

console.log('notes.test: ok')
