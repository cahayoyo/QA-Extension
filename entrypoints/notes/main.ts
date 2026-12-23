import { browser } from 'wxt/browser'
import {
  NOTES_IMPORT_MAX_BYTES,
  NOTES_IMPORT_MAX_MB,
  NOTES_STORAGE_KEY,
  NOTE_TITLE_MAX,
  createNote,
  exportNoteHtml,
  exportNotesJson,
  filterNotes,
  noteHtmlToText,
  makeNoteExportImage,
  mergeNotesStores,
  normalizeNotesStore,
  noteImageIds,
  notePreview,
  parseNotesImport,
  planNoteImageImport,
  remapNoteImageIds,
  sanitizeNoteHtml,
  truncateText,
  wordCount,
  type Note,
  type NoteImageInput,
  type NotesStore,
} from '../../utils/notes'
import { deleteNoteImages, getNoteImage, putNoteImage } from '../../utils/note-images'
import { imageFileError } from '../../utils/shot-edit'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element #${id}`)
  return node as T
}

const ui = {
  shell: el<HTMLDivElement>('shell'),
  importNotes: el<HTMLButtonElement>('import-notes'),
  exportNotes: el<HTMLButtonElement>('export-notes'),
  importFile: el<HTMLInputElement>('import-file'),
  ioStatus: el<HTMLSpanElement>('io-status'),
  search: el<HTMLInputElement>('search'),
  searchClear: el<HTMLButtonElement>('search-clear'),
  newNote: el<HTMLButtonElement>('new-note'),
  noteList: el<HTMLDivElement>('note-list'),
  listEmpty: el<HTMLDivElement>('list-empty'),
  emptyClearSearch: el<HTMLButtonElement>('empty-clear-search'),
  noteCount: el<HTMLSpanElement>('note-count'),
  title: el<HTMLInputElement>('note-title'),
  toolbar: el<HTMLDivElement>('toolbar'),
  editor: el<HTMLDivElement>('editor'),
  saveStatus: el<HTMLSpanElement>('save-status'),
  wordCount: el<HTMLSpanElement>('word-count'),
  copy: el<HTMLButtonElement>('copy-note'),
  copyLabel: el<HTMLSpanElement>('copy-label'),
  copyStatus: el<HTMLSpanElement>('copy-status'),
  editorNotice: el<HTMLSpanElement>('editor-notice'),
}

const TRASH_ICON =
  '<svg class="note-delete-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>'

let store: NotesStore = normalizeNotesStore(undefined)
let ready = false
let loadFailed = false
let importing = false
let exporting = false
let query = ''
let changeRev = 0
let savedRev = 0
let errorRev = 0
let queued: { rev: number; payload: NotesStore } | null = null
const inFlightRevs = new Set<number>()
const selfWrites: string[] = []
let lastRange: Range | null = null
let copyResetTimer: number | null = null
let noticeTimer: number | null = null
const noteImageUrls = new Map<string, string>()

function activeNote(): Note | null {
  if (store.activeId) {
    const active = store.notes.find((note) => note.id === store.activeId)
    if (active) return active
  }
  return store.notes[0] ?? null
}

function displayTitle(note: Note): string {
  const title = note.title.trim()
  return title || 'Untitled note'
}

function formatUpdatedAt(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return ''
  const date = new Date(timestamp)
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (sameDay) return `Today, ${time}`
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  if (date.getFullYear() !== now.getFullYear()) options.year = 'numeric'
  return `${date.toLocaleDateString('en-GB', options)}, ${time}`
}

function setSaveStatus(state: 'saved' | 'saving' | 'error', label: string): void {
  ui.saveStatus.dataset.state = state
  if (ui.saveStatus.textContent !== label) ui.saveStatus.textContent = label
}

function showEditorNotice(message: string): void {
  if (noticeTimer !== null) window.clearTimeout(noticeTimer)
  ui.editorNotice.textContent = message
  noticeTimer = window.setTimeout(() => {
    noticeTimer = null
    ui.editorNotice.textContent = ''
  }, 4000)
}

function setTransferStatus(message: string, state: 'idle' | 'ok' | 'error'): void {
  ui.ioStatus.dataset.state = state
  if (ui.ioStatus.textContent !== message) ui.ioStatus.textContent = message
}

function updateTransferControls(): void {
  const noNotes = store.notes.length === 0
  const busy = importing || exporting
  ui.exportNotes.disabled = busy || noNotes
  ui.importNotes.disabled = busy
  const exportLabel = exporting
    ? 'Exporting notes…'
    : noNotes
      ? 'No notes to export'
      : 'Export all notes as JSON'
  if (ui.exportNotes.title !== exportLabel) ui.exportNotes.title = exportLabel
  if (ui.exportNotes.getAttribute('aria-label') !== exportLabel) {
    ui.exportNotes.setAttribute('aria-label', exportLabel)
  }
}

async function hydrateNoteImages(root: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img[data-note-image]'))
  for (const img of images) {
    const id = img.getAttribute('data-note-image')
    if (!id) continue
    const cached = noteImageUrls.get(id)
    if (cached) {
      img.src = cached
      img.alt = 'Image'
      img.removeAttribute('data-missing')
      continue
    }
    let blob: Blob | null = null
    try {
      blob = await getNoteImage(id)
    } catch {
      blob = null
    }
    if (!img.isConnected || img.getAttribute('data-note-image') !== id) continue
    if (!blob) {
      img.removeAttribute('src')
      img.alt = 'Image unavailable'
      img.setAttribute('data-missing', 'true')
      continue
    }
    let url = noteImageUrls.get(id)
    if (!url) {
      url = URL.createObjectURL(blob)
      noteImageUrls.set(id, url)
    }
    img.src = url
    img.alt = 'Image'
    img.removeAttribute('data-missing')
  }
}

function snapshotStore(): NotesStore {
  return {
    version: 1,
    activeId: store.activeId,
    notes: store.notes.map((note) => ({
      id: note.id,
      title: note.title,
      html: sanitizeNoteHtml(note.html),
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    })),
  }
}

function rememberSelfWrite(payload: NotesStore): void {
  selfWrites.push(JSON.stringify(payload))
  if (selfWrites.length > 5) selfWrites.shift()
}

function hasUnsavedLocal(): boolean {
  return changeRev > savedRev
}

function updateSaveStatus(): void {
  if (!ready) return
  if (loadFailed && changeRev === 0 && savedRev === 0) return
  if (errorRev > savedRev && queued === null && inFlightRevs.size === 0) {
    setSaveStatus('error', 'Save failed')
    return
  }
  if (savedRev >= changeRev && queued === null && inFlightRevs.size === 0) {
    setSaveStatus('saved', 'Saved')
    return
  }
  setSaveStatus('saving', 'Saving…')
}

// One write in flight; newer edits coalesce into the latest queued snapshot.
// flushSave() can force-dispatch the queued snapshot so the latest edit goes out
// before the tab closes.
function pump(force: boolean): void {
  if (!ready) return
  if (!queued) {
    updateSaveStatus()
    return
  }
  if (inFlightRevs.size > 0 && !force) {
    updateSaveStatus()
    return
  }
  const job = queued
  queued = null
  inFlightRevs.add(job.rev)
  rememberSelfWrite(job.payload)
  setSaveStatus('saving', 'Saving…')
  let write: Promise<void>
  try {
    write = Promise.resolve(browser.storage.local.set({ [NOTES_STORAGE_KEY]: job.payload }))
  } catch (error) {
    write = Promise.reject(error)
  }
  void write.then(
    () => {
      inFlightRevs.delete(job.rev)
      if (job.rev > savedRev) savedRev = job.rev
      pump(false)
    },
    () => {
      inFlightRevs.delete(job.rev)
      if (job.rev > errorRev) errorRev = job.rev
      pump(false)
    },
  )
}

function queueSave(): void {
  if (!ready) return
  changeRev++
  queued = { rev: changeRev, payload: snapshotStore() }
  pump(false)
}

function settlePendingEdits(): void {
  syncActiveFromEditor()
}

function flushSave(): void {
  if (!ready) return
  if (syncActiveFromEditor()) {
    queueSave()
  } else if (savedRev < changeRev && !queued && !inFlightRevs.has(changeRev)) {
    queued = { rev: changeRev, payload: snapshotStore() }
  }
  if (queued) pump(true)
  else updateSaveStatus()
}

function isEditorEmpty(): boolean {
  return !noteHtmlToText(ui.editor.innerHTML) && !ui.editor.querySelector('hr')
}

function syncEditorEmpty(): void {
  ui.editor.dataset.empty = isEditorEmpty() ? 'true' : 'false'
}

function syncActiveFromEditor(): boolean {
  const note = activeNote()
  if (!note) return false
  const empty = isEditorEmpty()
  const html = empty ? '' : sanitizeNoteHtml(ui.editor.innerHTML)
  ui.editor.dataset.empty = empty ? 'true' : 'false'
  const title = truncateText(
    ui.title.value.replace(/[\u0000-\u001f\u007f]/g, ' '),
    NOTE_TITLE_MAX,
  )
  let changed = false
  if (note.html !== html) {
    note.html = html
    changed = true
  }
  if (note.title !== title) {
    note.title = title
    changed = true
  }
  if (changed) note.updatedAt = Date.now()
  return changed
}

function updateFooter(): void {
  const words = wordCount(activeNote()?.html ?? '')
  const label = `${words} ${words === 1 ? 'word' : 'words'}`
  if (ui.wordCount.textContent !== label) ui.wordCount.textContent = label
}

function renderSidebar(): void {
  updateTransferControls()
  const filtered = filterNotes(store.notes, query)
  const hasQuery = query.trim().length > 0
  const noteLabel = `${store.notes.length} ${store.notes.length === 1 ? 'note' : 'notes'}`
  const countLabel = hasQuery
    ? `${filtered.length} of ${store.notes.length} ${store.notes.length === 1 ? 'note' : 'notes'}`
    : noteLabel
  if (ui.noteCount.textContent !== countLabel) ui.noteCount.textContent = countLabel

  const scrollTop = ui.noteList.scrollTop
  ui.noteList.replaceChildren()

  if (filtered.length === 0) {
    ui.noteList.hidden = true
    ui.listEmpty.hidden = false
    return
  }

  ui.listEmpty.hidden = true
  ui.noteList.hidden = false

  for (const note of filtered) {
    const isActive = note.id === store.activeId
    const item = document.createElement('div')
    item.className = `note-item${isActive ? ' is-active' : ''}`
    item.setAttribute('role', 'listitem')
    item.dataset.noteId = note.id

    const open = document.createElement('button')
    open.type = 'button'
    open.className = 'note-open'
    if (isActive) open.setAttribute('aria-current', 'true')
    open.addEventListener('click', () => selectNote(note.id))

    const title = document.createElement('span')
    title.className = 'note-title'
    title.textContent = displayTitle(note)

    const previewText = notePreview(note.html)
    const preview = document.createElement('span')
    preview.className = `note-preview${previewText ? '' : ' is-empty'}`
    preview.textContent = previewText || 'No additional text'

    const meta = document.createElement('span')
    meta.className = 'note-meta'
    meta.textContent = formatUpdatedAt(note.updatedAt)
    meta.title = new Date(note.updatedAt).toLocaleString()

    open.append(title, preview, meta)

    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'note-delete'
    remove.title = 'Delete note'
    remove.setAttribute('aria-label', `Delete note: ${displayTitle(note)}`)
    remove.innerHTML = TRASH_ICON
    remove.addEventListener('click', (event) => {
      event.stopPropagation()
      deleteNote(note.id)
    })

    item.append(open, remove)
    ui.noteList.append(item)
  }

  ui.noteList.scrollTop = scrollTop
}

function focusActiveListItem(): void {
  ui.noteList
    .querySelector<HTMLButtonElement>('.note-item.is-active .note-open')
    ?.focus({ preventScroll: true })
}

function loadEditor(note: Note): void {
  ui.title.value = note.title
  ui.editor.innerHTML = sanitizeNoteHtml(note.html)
  void hydrateNoteImages(ui.editor).catch(() => {})
  syncEditorEmpty()
  lastRange = null
  updateFooter()
  syncToolbar()
}

function selectNote(id: string): void {
  if (!ready) return
  if (id === store.activeId) return
  const next = store.notes.find((note) => note.id === id)
  if (!next) return
  settlePendingEdits()
  store.activeId = next.id
  loadEditor(next)
  renderSidebar()
  queueSave()
  focusActiveListItem()
}

function newNote(): void {
  if (!ready) return
  settlePendingEdits()
  const existing = new Set(store.notes.map((note) => note.id))
  let note = createNote(Date.now())
  while (existing.has(note.id)) note = createNote(Date.now())
  store.notes.unshift(note)
  store.activeId = note.id
  query = ''
  ui.search.value = ''
  syncSearchClear()
  loadEditor(note)
  renderSidebar()
  queueSave()
  ui.title.focus()
}

function deleteNote(id: string): void {
  if (!ready) return
  const note = store.notes.find((item) => item.id === id)
  if (!note) return
  if (!window.confirm(`Delete "${displayTitle(note)}"? This cannot be undone.`)) return

  settlePendingEdits()
  const index = store.notes.findIndex((item) => item.id === id)
  if (index === -1) return
  const wasActive = store.activeId === id
  store.notes.splice(index, 1)

  if (store.notes.length === 0) {
    const fresh = createNote(Date.now())
    store.notes.push(fresh)
    store.activeId = fresh.id
    query = ''
    ui.search.value = ''
    syncSearchClear()
    loadEditor(fresh)
    renderSidebar()
    queueSave()
    ui.title.focus()
    return
  }

  if (wasActive) {
    const next = store.notes[Math.min(index, store.notes.length - 1)]
    if (next) {
      store.activeId = next.id
      loadEditor(next)
    }
  }

  renderSidebar()
  queueSave()
  focusActiveListItem()
}

function syncSearchClear(): void {
  ui.searchClear.hidden = ui.search.value.length === 0
}

function clearSearch(): void {
  if (!ready) return
  query = ''
  ui.search.value = ''
  syncSearchClear()
  renderSidebar()
}

function handleEditorChange(): void {
  if (!ready) return
  const changed = syncActiveFromEditor()
  updateFooter()
  syncToolbar()
  if (changed) {
    renderSidebar()
    queueSave()
  }
}

// Toolbar state

function selectionBlockTag(): string {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return ''
  let node: Node | null = selection.focusNode
  while (node && node !== ui.editor) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = (node as Element).tagName
      if (tag === 'H2' || tag === 'H3' || tag === 'P' || tag === 'DIV' || tag === 'LI' || tag === 'BLOCKQUOTE') {
        return tag
      }
    }
    node = node.parentNode
  }
  return ''
}

function isHeadingActive(): boolean {
  try {
    const value = document.queryCommandValue('formatBlock')
    if (value.toLowerCase().replace(/[<>]/g, '') === 'h2') return true
  } catch {
    // queryCommandValue can throw when the editable selection is unavailable
  }
  return selectionBlockTag() === 'H2'
}

function syncToolbar(): void {
  const buttons = ui.toolbar.querySelectorAll<HTMLButtonElement>('button[data-cmd][aria-pressed]')
  for (const button of buttons) {
    const command = button.dataset.cmd
    if (!command) continue
    let pressed = false
    if (command === 'h2') {
      pressed = isHeadingActive()
    } else {
      try {
        pressed = document.queryCommandState(command)
      } catch {
        pressed = false
      }
    }
    button.setAttribute('aria-pressed', pressed ? 'true' : 'false')
  }
}

function ensureEditorSelection(): void {
  if (document.activeElement !== ui.editor) ui.editor.focus({ preventScroll: true })
  const selection = window.getSelection()
  if (!selection) return
  if (selection.rangeCount === 0 || !ui.editor.contains(selection.anchorNode)) {
    if (lastRange && ui.editor.contains(lastRange.commonAncestorContainer)) {
      selection.removeAllRanges()
      selection.addRange(lastRange)
    } else {
      const range = document.createRange()
      range.selectNodeContents(ui.editor)
      range.collapse(false)
      selection.removeAllRanges()
      selection.addRange(range)
    }
  }
}

function insertDivider(): void {
  ensureEditorSelection()
  const token = `qa-hr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  let inserted = false
  try {
    inserted = document.execCommand('insertHTML', false, `<hr data-qa-divider="${token}"><p><br></p>`)
  } catch {
    inserted = false
  }
  let hr: HTMLHRElement | null = inserted
    ? ui.editor.querySelector<HTMLHRElement>(`hr[data-qa-divider="${token}"]`)
    : null

  if (!hr) {
    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      if (ui.editor.contains(range.commonAncestorContainer)) {
        range.deleteContents()
        const divider = document.createElement('hr')
        const paragraph = document.createElement('p')
        paragraph.appendChild(document.createElement('br'))
        const fragment = document.createDocumentFragment()
        fragment.append(divider, paragraph)
        range.insertNode(fragment)
        const caret = document.createRange()
        caret.selectNodeContents(paragraph)
        caret.collapse(true)
        selection.removeAllRanges()
        selection.addRange(caret)
      }
    }
  } else {
    hr.removeAttribute('data-qa-divider')
    let next = hr.nextElementSibling
    if (!(next instanceof HTMLParagraphElement) && !(next instanceof HTMLDivElement)) {
      const paragraph = document.createElement('p')
      paragraph.appendChild(document.createElement('br'))
      hr.after(paragraph)
      next = paragraph
    }
    const selection = window.getSelection()
    if (selection) {
      const paragraph = next
      const range = document.createRange()
      range.selectNodeContents(paragraph)
      range.collapse(true)
      selection.removeAllRanges()
      selection.addRange(range)
    }
  }
  handleEditorChange()
  syncToolbar()
}

type SavedCaret = {
  node: Node
  offset: number
  textOffset: number
}

function countTextBeforePosition(root: Node, target: Node, offset: number): number | null {
  let count = 0
  let found = false
  const visit = (node: Node): void => {
    if (found) return
    if (node === target) {
      if (node.nodeType === Node.TEXT_NODE) {
        const length = (node as Text).data.length
        count += Math.max(0, Math.min(offset, length))
        found = true
        return
      }
      const children = node.childNodes
      const limit = Math.max(0, Math.min(offset, children.length))
      for (let i = 0; i < limit && !found; i++) {
        const child = children.item(i)
        if (child) visit(child)
      }
      found = true
      return
    }
    if (node.nodeType === Node.TEXT_NODE) {
      count += (node as Text).data.length
      return
    }
    const children = node.childNodes
    for (let i = 0; i < children.length && !found; i++) {
      const child = children.item(i)
      if (child) visit(child)
    }
  }
  visit(root)
  return found ? count : null
}

function captureCollapsedCaret(): SavedCaret | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!range.collapsed || !ui.editor.contains(range.startContainer)) return null
  const textOffset = countTextBeforePosition(
    ui.editor,
    range.startContainer,
    range.startOffset,
  )
  if (textOffset === null) return null
  return {
    node: range.startContainer,
    offset: range.startOffset,
    textOffset,
  }
}

function applyCaretRange(range: Range): void {
  const selection = window.getSelection()
  if (!selection) return
  selection.removeAllRanges()
  selection.addRange(range)
  lastRange = range.cloneRange()
}

function restoreCollapsedCaret(saved: SavedCaret): void {
  const offsetValid =
    saved.node.nodeType === Node.TEXT_NODE
      ? saved.offset >= 0 && saved.offset <= (saved.node as Text).data.length
      : saved.node.nodeType === Node.ELEMENT_NODE
        ? saved.offset >= 0 && saved.offset <= saved.node.childNodes.length
        : false
  const originalValid =
    saved.node.isConnected && ui.editor.contains(saved.node) && offsetValid

  if (originalValid) {
    const originalOffset = countTextBeforePosition(
      ui.editor,
      saved.node,
      saved.offset,
    )
    if (originalOffset === saved.textOffset) {
      const range = document.createRange()
      range.setStart(saved.node, saved.offset)
      range.collapse(true)
      applyCaretRange(range)
      return
    }
  }

  // execCommand may replace the block nodes; fall back to the same character offset.
  const walker = document.createTreeWalker(ui.editor, NodeFilter.SHOW_TEXT)
  let remaining = saved.textOffset
  let text = walker.nextNode() as Text | null
  while (text) {
    const length = text.data.length
    if (remaining <= length) {
      const range = document.createRange()
      range.setStart(text, Math.max(0, remaining))
      range.collapse(true)
      applyCaretRange(range)
      return
    }
    remaining -= length
    text = walker.nextNode() as Text | null
  }
  // No matching text node: keep the browser's default caret placement.
}

function runToolbarCommand(command: string): void {
  ensureEditorSelection()
  try {
    // Keep commands on semantic tags (<b>, <i>, ...) instead of inline styles the sanitizer removes.
    document.execCommand('styleWithCSS', false, 'false')
  } catch {
    // ignore browsers without styleWithCSS
  }
  const savedCaret =
    command === 'insertUnorderedList' || command === 'insertOrderedList'
      ? captureCollapsedCaret()
      : null
  if (command === 'h2') {
    document.execCommand('formatBlock', false, isHeadingActive() ? 'p' : 'h2')
  } else if (command === 'divider') {
    insertDivider()
    return
  } else if (command === 'removeFormat') {
    document.execCommand('removeFormat', false)
    if (isHeadingActive()) document.execCommand('formatBlock', false, 'p')
  } else {
    document.execCommand(command, false)
  }
  if (savedCaret) restoreCollapsedCaret(savedCaret)
  handleEditorChange()
  syncToolbar()
}

function handleEditorKeydown(event: KeyboardEvent): void {
  if (!ready) return
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return
  const key = event.key.toLowerCase()
  if (!event.shiftKey) {
    if (key === 'b') {
      event.preventDefault()
      runToolbarCommand('bold')
    } else if (key === 'i') {
      event.preventDefault()
      runToolbarCommand('italic')
    } else if (key === 'u') {
      event.preventDefault()
      runToolbarCommand('underline')
    }
    return
  }
  if (event.code === 'Digit7') {
    event.preventDefault()
    runToolbarCommand('insertOrderedList')
  } else if (event.code === 'Digit8') {
    event.preventDefault()
    runToolbarCommand('insertUnorderedList')
  }
}

function insertPlainText(text: string): void {
  if (!text) return
  ensureEditorSelection()
  let inserted = false
  try {
    inserted = document.execCommand('insertText', false, text)
  } catch {
    inserted = false
  }
  if (!inserted) {
    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      if (ui.editor.contains(range.commonAncestorContainer)) {
        range.deleteContents()
        const fragment = document.createDocumentFragment()
        text.split(/\r\n?|\n/).forEach((line, index) => {
          if (index > 0) fragment.append(document.createElement('br'))
          if (line) fragment.append(document.createTextNode(line))
        })
        const last = fragment.lastChild
        range.insertNode(fragment)
        if (last) {
          const caret = document.createRange()
          caret.setStartAfter(last)
          caret.collapse(true)
          selection.removeAllRanges()
          selection.addRange(caret)
        }
      }
    }
  }
  handleEditorChange()
}

function clipboardPasteFiles(data: DataTransfer): { images: File[]; others: File[] } {
  const files: File[] = []
  if (data.items) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== 'file') continue
      const file = item.getAsFile()
      if (file) files.push(file)
    }
  }
  if (files.length === 0 && data.files) {
    for (const file of Array.from(data.files)) files.push(file)
  }
  const images: File[] = []
  const others: File[] = []
  for (const file of files) {
    if (file.type.toLowerCase().startsWith('image/')) images.push(file)
    else others.push(file)
  }
  return { images, others }
}

function captureEditorRange(): Range | null {
  const selection = window.getSelection()
  if (selection && selection.rangeCount > 0) {
    const range = selection.getRangeAt(0)
    if (ui.editor.contains(range.commonAncestorContainer)) return range.cloneRange()
  }
  if (lastRange && ui.editor.contains(lastRange.commonAncestorContainer)) {
    return lastRange.cloneRange()
  }
  return null
}

function restoreCapturedRange(range: Range | null): void {
  if (document.activeElement !== ui.editor) ui.editor.focus({ preventScroll: true })
  const selection = window.getSelection()
  if (!selection) return
  if (range && ui.editor.contains(range.commonAncestorContainer)) {
    try {
      selection.removeAllRanges()
      selection.addRange(range)
      return
    } catch {
      // Stale range after a note swap; fall back to the current editor selection.
    }
  }
  ensureEditorSelection()
}

const NOTE_IMAGE_BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'LI',
  'H2',
  'H3',
  'BLOCKQUOTE',
])

type InsertedNoteImage = {
  img: HTMLImageElement
  paragraph: HTMLElement | null
  paragraphCreated: boolean
}

function hasMeaningfulContent(root: Node): boolean {
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  )
  let node = walker.nextNode()
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if ((node as Text).data.trim()) return true
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = (node as Element).tagName
      if (tag === 'IMG' || tag === 'HR') return true
    }
    node = walker.nextNode()
  }
  return false
}

function hasMeaningfulContentAfter(node: Node, scope: Node): boolean {
  const after = document.createRange()
  after.setStartAfter(node)
  after.setEnd(scope, scope.childNodes.length)
  return hasMeaningfulContent(after.cloneContents())
}

function closestEditorBlock(node: Node): HTMLElement | null {
  let element = node.parentElement
  while (element && element !== ui.editor) {
    if (NOTE_IMAGE_BLOCK_TAGS.has(element.tagName)) return element
    element = element.parentElement
  }
  return null
}

function isEditableBlock(element: Element | null): element is HTMLElement {
  return element instanceof HTMLParagraphElement || element instanceof HTMLDivElement
}

function ensureEditableBlock(after: Element): { paragraph: HTMLElement; created: boolean } {
  const next = after.nextElementSibling
  if (next && isEditableBlock(next) && !hasMeaningfulContent(next)) {
    if (!next.firstChild) next.appendChild(document.createElement('br'))
    return { paragraph: next, created: false }
  }
  const paragraph = document.createElement('p')
  paragraph.appendChild(document.createElement('br'))
  after.after(paragraph)
  return { paragraph, created: true }
}

function insertNoteImage(
  id: string,
  url: string,
  range: Range | null,
): InsertedNoteImage | null {
  restoreCapturedRange(range)
  try {
    document.execCommand('insertHTML', false, `<img data-note-image="${id}">`)
  } catch {
    // Fall back to manual Range insertion below.
  }
  let img = ui.editor.querySelector<HTMLImageElement>(`img[data-note-image="${id}"]`)
  if (!img) {
    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const live = selection.getRangeAt(0)
      if (ui.editor.contains(live.commonAncestorContainer)) {
        live.deleteContents()
        const image = document.createElement('img')
        image.setAttribute('data-note-image', id)
        live.insertNode(image)
        img = image
      }
    }
  }
  if (!img) return null
  img.src = url
  img.alt = 'Image'
  img.removeAttribute('data-missing')

  const block = closestEditorBlock(img)
  if (block) {
    if (hasMeaningfulContentAfter(img, block)) {
      const caret = document.createRange()
      caret.setStartAfter(img)
      caret.collapse(true)
      applyCaretRange(caret)
      return { img, paragraph: null, paragraphCreated: false }
    }
    const { paragraph, created } = ensureEditableBlock(block)
    const caret = document.createRange()
    caret.selectNodeContents(paragraph)
    caret.collapse(true)
    applyCaretRange(caret)
    return { img, paragraph, paragraphCreated: created }
  }

  let anchor: Node = img
  let parent = img.parentElement
  while (parent && parent !== ui.editor) {
    anchor = parent
    parent = parent.parentElement
  }
  if (anchor instanceof Element) {
    const { paragraph, created } = ensureEditableBlock(anchor)
    const caret = document.createRange()
    caret.selectNodeContents(paragraph)
    caret.collapse(true)
    applyCaretRange(caret)
    return { img, paragraph, paragraphCreated: created }
  }
  return { img, paragraph: null, paragraphCreated: false }
}

type PendingPastedImage = {
  id: string
  url: string
  inserted: InsertedNoteImage
  put: Promise<string>
}

async function pasteNoteImages(files: File[], range: Range | null): Promise<void> {
  let captured = range
  let insertedAny = false
  const pending: PendingPastedImage[] = []
  const failedInserts: Array<{ id: string; put: Promise<string> }> = []

  for (const file of files) {
    const error = imageFileError(file.type, file.size)
    if (error) {
      showEditorNotice(error)
      continue
    }
    const id = `img-${crypto.randomUUID()}`
    const put = putNoteImage(file, id)
    const url = URL.createObjectURL(file)
    noteImageUrls.set(id, url)
    const inserted = insertNoteImage(id, url, captured)
    captured = null
    if (!inserted) {
      noteImageUrls.delete(id)
      URL.revokeObjectURL(url)
      showEditorNotice('Couldn’t insert the pasted image.')
      failedInserts.push({ id, put })
      continue
    }
    insertedAny = true
    pending.push({ id, url, inserted, put })
  }

  if (insertedAny) handleEditorChange()

  await Promise.all([
    ...failedInserts.map(async (job) => {
      try {
        await job.put
        await deleteNoteImages([job.id]).catch(() => {})
      } catch {
        // Insertion already failed; nothing to roll back in the DOM.
      }
    }),
    ...pending.map(async (job) => {
      try {
        await job.put
      } catch {
        const stillInDom =
          job.inserted.img.isConnected && ui.editor.contains(job.inserted.img)
        if (stillInDom) {
          job.inserted.img.remove()
          const paragraph = job.inserted.paragraph
          if (
            job.inserted.paragraphCreated &&
            paragraph &&
            paragraph.isConnected &&
            !hasMeaningfulContent(paragraph)
          ) {
            paragraph.remove()
          }
          handleEditorChange()
        }
        if (noteImageUrls.get(job.id) === job.url) noteImageUrls.delete(job.id)
        URL.revokeObjectURL(job.url)
        void deleteNoteImages([job.id]).catch(() => {})
        showEditorNotice('Couldn’t save the pasted image.')
      }
    }),
  ])
}

function clipboardPlainText(text: string): string {
  return text.replace(/\r?\n/g, '\r\n')
}

function flashCopy(label: string, statusText: string, kind: 'ok' | 'error' | 'idle'): void {
  if (copyResetTimer !== null) window.clearTimeout(copyResetTimer)
  ui.copyLabel.textContent = label
  ui.copyStatus.textContent = statusText
  ui.copy.classList.toggle('is-done', kind === 'ok')
  ui.copy.classList.toggle('is-error', kind === 'error')
  copyResetTimer = window.setTimeout(() => {
    copyResetTimer = null
    ui.copyLabel.textContent = 'Copy'
    ui.copyStatus.textContent = ''
    ui.copy.classList.remove('is-done', 'is-error')
  }, 1600)
}

function readBlobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image.'))
    reader.readAsDataURL(blob)
  })
}

async function readBlobBase64(blob: Blob): Promise<string> {
  const dataUrl = await readBlobDataUrl(blob)
  const marker = dataUrl.indexOf(';base64,')
  if (marker === -1) throw new Error('Could not read image.')
  return dataUrl.slice(marker + ';base64,'.length)
}

function decodeBase64Bytes(data: string): Uint8Array<ArrayBuffer> {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function clipboardHtmlBlob(html: string): Promise<Blob> {
  const dataUrls = new Map<string, string>()
  for (const id of noteImageIds(html)) {
    try {
      const blob = await getNoteImage(id)
      if (!blob) continue
      const dataUrl = await readBlobDataUrl(blob)
      if (dataUrl) dataUrls.set(id, dataUrl)
    } catch {
      // Missing or unreadable images are omitted from the rich copy.
    }
  }
  return new Blob([exportNoteHtml(html, dataUrls)], { type: 'text/html' })
}

async function copyActiveNote(): Promise<void> {
  if (!ready) return
  const html = isEditorEmpty() ? '' : sanitizeNoteHtml(ui.editor.innerHTML)
  if (!html) {
    flashCopy('Empty', 'Nothing to copy', 'idle')
    return
  }
  const plain = clipboardPlainText(noteHtmlToText(html))
  let richCopied = false
  try {
    if (typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function') {
      // Start the write inside the click gesture; Chrome keeps activation alive
      // while the image promises passed to ClipboardItem resolve.
      const htmlBlob = clipboardHtmlBlob(html)
      void htmlBlob.catch(() => {})
      const item = new ClipboardItem({
        'text/html': htmlBlob,
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      })
      await navigator.clipboard.write([item])
      richCopied = true
    }
  } catch {
    richCopied = false
  }
  if (!richCopied) {
    try {
      if (typeof navigator.clipboard?.writeText !== 'function') throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(plain)
    } catch {
      flashCopy('Copy failed', 'Copy failed', 'error')
      return
    }
  }
  flashCopy('Copied', 'Note copied to clipboard', 'ok')
}

function placeCaretAtPoint(x: number, y: number): boolean {
  let range: Range | null = null
  const withRange = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }
  if (typeof withRange.caretRangeFromPoint === 'function') {
    try {
      range = withRange.caretRangeFromPoint(x, y)
    } catch {
      range = null
    }
  }
  if (!range) {
    const withPosition = document as Document & {
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null
    }
    if (typeof withPosition.caretPositionFromPoint === 'function') {
      try {
        const position = withPosition.caretPositionFromPoint(x, y)
        if (position && ui.editor.contains(position.offsetNode)) {
          range = document.createRange()
          range.setStart(position.offsetNode, position.offset)
          range.collapse(true)
        }
      } catch {
        range = null
      }
    }
  }
  if (!range || !ui.editor.contains(range.startContainer)) return false
  const selection = window.getSelection()
  if (!selection) return false
  const caret = document.createRange()
  caret.setStart(range.startContainer, range.startOffset)
  caret.collapse(true)
  selection.removeAllRanges()
  selection.addRange(caret)
  lastRange = caret.cloneRange()
  return true
}

function notesSignature(notes: Note[]): string {
  return JSON.stringify(
    notes
      .map((note) => [note.id, note.title, note.html, note.createdAt, note.updatedAt])
      .sort((a, b) => {
        const left = String(a[0])
        const right = String(b[0])
        return left < right ? -1 : left > right ? 1 : 0
      }),
  )
}

function applyRemoteStore(remote: NotesStore): void {
  const clean = !hasUnsavedLocal()
  const prevActive = activeNote()
  const prevSnapshot = prevActive
    ? {
        id: prevActive.id,
        title: prevActive.title,
        html: prevActive.html,
        updatedAt: prevActive.updatedAt,
      }
    : null

  const merged = mergeNotesStores(store, remote, {
    protectedNote: clean ? null : prevActive,
  })
  const beforeSig = notesSignature(store.notes)
  const mergedSig = notesSignature(merged.notes)
  const changed =
    mergedSig !== beforeSig || merged.activeId !== store.activeId

  store = merged
  if (!changed) return

  const nextActive = activeNote()
  const activeChanged =
    (prevSnapshot === null) !== (nextActive === null) ||
    (prevSnapshot !== null &&
      nextActive !== null &&
      (nextActive.id !== prevSnapshot.id ||
        nextActive.title !== prevSnapshot.title ||
        nextActive.html !== prevSnapshot.html ||
        nextActive.updatedAt !== prevSnapshot.updatedAt))

  if (clean && activeChanged && nextActive) loadEditor(nextActive)
  updateFooter()
  syncToolbar()
  renderSidebar()

  // Keep local-only notes and protected edits in storage, but skip redundant writes
  // when this tab already agrees with the remote snapshot.
  if (mergedSig !== notesSignature(remote.notes)) queueSave()
}

browser.storage.onChanged.addListener((changes, areaName) => {
  if (!ready || areaName !== 'local') return
  const change = changes[NOTES_STORAGE_KEY]
  if (!change || change.newValue === undefined) return
  let signature: string
  try {
    signature = JSON.stringify(change.newValue)
  } catch {
    return
  }
  const ownIndex = selfWrites.indexOf(signature)
  if (ownIndex !== -1) {
    selfWrites.splice(ownIndex, 1)
    return
  }
  applyRemoteStore(normalizeNotesStore(change.newValue))
})

function notesExportFilename(now: Date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `mea-notes-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`
}

async function exportAllNotes(): Promise<void> {
  if (!ready || exporting || importing) return
  exporting = true
  updateTransferControls()
  let url: string | null = null
  try {
    if (syncActiveFromEditor()) {
      updateFooter()
      renderSidebar()
      queueSave()
    }
    const notes = snapshotStore().notes
    if (notes.length === 0) {
      setTransferStatus('No notes to export.', 'error')
      return
    }
    setTransferStatus('Exporting…', 'idle')
    const images = new Map<string, NoteImageInput>()
    const referenced = new Set<string>()
    for (const note of notes) {
      for (const id of noteImageIds(note.html)) referenced.add(id)
    }
    let skippedImages = 0
    for (const id of referenced) {
      let blob: Blob | null = null
      try {
        blob = await getNoteImage(id)
      } catch {
        blob = null
      }
      if (!blob) {
        skippedImages++
        continue
      }
      try {
        const data = await readBlobBase64(blob)
        const image = makeNoteExportImage(id, blob.type, data)
        if (!image) {
          skippedImages++
          continue
        }
        images.set(id, image)
      } catch {
        skippedImages++
      }
    }
    const json = exportNotesJson(notes, Date.now(), images)
    url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = notesExportFilename()
    link.style.display = 'none'
    document.body.append(link)
    link.click()
    link.remove()
    const count = notes.length
    const imageCount = images.size
    const imagePart =
      imageCount > 0 ? ` (${imageCount} ${imageCount === 1 ? 'image' : 'images'})` : ''
    const skippedPart =
      skippedImages > 0
        ? ` Skipped ${skippedImages} unavailable ${skippedImages === 1 ? 'image' : 'images'}.`
        : ''
    setTransferStatus(
      `Exported ${count} ${count === 1 ? 'note' : 'notes'}${imagePart}.${skippedPart}`,
      skippedImages > 0 ? 'error' : 'ok',
    )
  } catch {
    setTransferStatus('Export failed: could not create the file.', 'error')
  } finally {
    const objectUrl = url
    if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    exporting = false
    updateTransferControls()
  }
}

async function importNotesFromFile(file: File): Promise<void> {
  importing = true
  updateTransferControls()
  setTransferStatus('Importing…', 'idle')
  try {
    if (file.size > NOTES_IMPORT_MAX_BYTES) {
      setTransferStatus(
        `Import failed: file is too large (max ${NOTES_IMPORT_MAX_MB} MB).`,
        'error',
      )
      return
    }
    let raw: string
    try {
      raw = await file.text()
    } catch {
      setTransferStatus('Import failed: could not read the file.', 'error')
      return
    }
    if (syncActiveFromEditor()) {
      updateFooter()
      renderSidebar()
      queueSave()
    }
    const result = parseNotesImport(raw, store.notes, Date.now())
    if (!result.ok) {
      setTransferStatus(`Import failed: ${result.error}`, 'error')
      return
    }
    if (result.imported === 0) {
      setTransferStatus(
        result.skipped > 0
          ? `No new notes imported (${result.skipped} skipped).`
          : 'No notes found in that file.',
        'idle',
      )
      return
    }

    const remap = new Map<string, string>()
    const newlyWritten: string[] = []
    try {
      for (const image of result.images) {
        const bytes = decodeBase64Bytes(image.data)
        const existingBlob = await getNoteImage(image.id)
        const existing = existingBlob
          ? { type: existingBlob.type, bytes: new Uint8Array(await existingBlob.arrayBuffer()) }
          : null
        const plan = planNoteImageImport(
          { id: image.id, type: image.type, bytes },
          existing,
          () => `img-${crypto.randomUUID()}`,
        )
        if (plan.write) {
          await putNoteImage(new Blob([bytes], { type: image.type }), plan.id)
          newlyWritten.push(plan.id)
        }
        if (plan.remapFrom) remap.set(plan.remapFrom, plan.id)
      }
    } catch {
      if (newlyWritten.length > 0) {
        try {
          await deleteNoteImages(newlyWritten)
        } catch {
          // Best-effort cleanup; notes are left untouched either way.
        }
      }
      setTransferStatus('Import failed: could not save note images.', 'error')
      return
    }

    const firstImported = result.notes.length - result.imported
    if (remap.size > 0) {
      for (let i = firstImported; i < result.notes.length; i++) {
        const note = result.notes[i]
        if (note) note.html = remapNoteImageIds(note.html, remap)
      }
    }

    const activeId = result.notes.some((note) => note.id === store.activeId)
      ? store.activeId
      : (result.notes[0]?.id ?? null)
    store = { version: 1, activeId, notes: result.notes }
    renderSidebar()
    updateFooter()
    updateTransferControls()
    queueSave()
    const details: string[] = []
    if (result.skipped > 0) details.push(`${result.skipped} skipped`)
    if (result.images.length > 0) {
      const imageCount = result.images.length
      details.push(`${imageCount} ${imageCount === 1 ? 'image' : 'images'}`)
    }
    const detailPart = details.length > 0 ? ` (${details.join(', ')})` : ''
    setTransferStatus(
      `Imported ${result.imported} ${result.imported === 1 ? 'note' : 'notes'}${detailPart}.`,
      'ok',
    )
  } finally {
    importing = false
    updateTransferControls()
  }
}

// Events

ui.exportNotes.addEventListener('click', () => {
  void exportAllNotes()
})

ui.importNotes.addEventListener('click', () => {
  if (!ready || importing || exporting) return
  ui.importFile.value = ''
  ui.importFile.click()
})

ui.importFile.addEventListener('change', () => {
  const file = ui.importFile.files?.[0] ?? null
  ui.importFile.value = ''
  if (!file || !ready || importing || exporting) return
  void importNotesFromFile(file)
})

ui.search.addEventListener('input', () => {
  if (!ready) return
  query = ui.search.value
  syncSearchClear()
  renderSidebar()
})

ui.search.addEventListener('keydown', (event) => {
  if (!ready) return
  if (event.key === 'Escape' && ui.search.value) {
    event.preventDefault()
    clearSearch()
  }
})

ui.searchClear.addEventListener('click', () => {
  if (!ready) return
  clearSearch()
  ui.search.focus()
})

ui.emptyClearSearch.addEventListener('click', () => {
  if (!ready) return
  clearSearch()
  ui.search.focus()
})

ui.newNote.addEventListener('click', newNote)

ui.copy.addEventListener('click', () => {
  if (!ready) return
  void copyActiveNote()
})

ui.title.addEventListener('input', handleEditorChange)
ui.title.addEventListener('keydown', (event) => {
  if (!ready) return
  if (event.key === 'Enter') {
    event.preventDefault()
    ui.editor.focus()
  }
})

ui.editor.addEventListener('input', handleEditorChange)

ui.toolbar.addEventListener('mousedown', (event) => {
  if (!ready) return
  const target = event.target instanceof Element ? event.target.closest('button') : null
  if (target) event.preventDefault()
})

ui.toolbar.addEventListener('click', (event) => {
  if (!ready) return
  const button = event.target instanceof Element ? event.target.closest('button') : null
  if (!button) return
  const action = button.dataset.action
  if (action === 'divider') {
    runToolbarCommand('divider')
    return
  }
  const command = button.dataset.cmd
  if (command) runToolbarCommand(command)
})

ui.editor.addEventListener('keydown', handleEditorKeydown)

ui.editor.addEventListener('paste', (event) => {
  if (!ready) return
  const data = event.clipboardData
  if (!data) return
  const { images, others } = clipboardPasteFiles(data)
  if (images.length > 0 || others.length > 0) {
    const captured = captureEditorRange()
    event.preventDefault()
    for (const file of others) {
      const error = imageFileError(file.type, file.size)
      if (error) showEditorNotice(error)
    }
    if (images.length > 0) void pasteNoteImages(images, captured)
    return
  }
  let text = data.getData('text/plain')
  if (!text) {
    const html = data.getData('text/html')
    if (html) text = noteHtmlToText(html)
  }
  event.preventDefault()
  if (text) insertPlainText(text)
})

// Dropped markup would bypass the paste path, so drop inserts plain text too.
ui.editor.addEventListener('drop', (event) => {
  if (!ready) return
  const data = event.dataTransfer
  if (!data) return
  let text = data.getData('text/plain')
  if (!text) {
    const html = data.getData('text/html')
    if (html) text = noteHtmlToText(html)
  }
  event.preventDefault()
  if (!text) return
  placeCaretAtPoint(event.clientX, event.clientY)
  insertPlainText(text)
})

document.addEventListener('selectionchange', () => {
  if (!ready) return
  const selection = window.getSelection()
  if (selection && selection.rangeCount > 0) {
    const range = selection.getRangeAt(0)
    if (ui.editor.contains(range.commonAncestorContainer)) lastRange = range.cloneRange()
  }
  syncToolbar()
})

ui.editor.addEventListener('blur', flushSave)
ui.title.addEventListener('blur', flushSave)
window.addEventListener('blur', flushSave)
window.addEventListener('beforeunload', flushSave)
window.addEventListener('pagehide', flushSave)
window.addEventListener('pagehide', () => {
  for (const url of noteImageUrls.values()) URL.revokeObjectURL(url)
  noteImageUrls.clear()
})
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSave()
})

async function init(): Promise<void> {
  syncSearchClear()
  try {
    const stored = await browser.storage.local.get(NOTES_STORAGE_KEY)
    store = normalizeNotesStore(stored[NOTES_STORAGE_KEY])
  } catch {
    loadFailed = true
    store = normalizeNotesStore(undefined)
    const note = activeNote()
    if (note) loadEditor(note)
    renderSidebar()
    updateFooter()
    syncToolbar()
    setSaveStatus('error', 'Couldn’t load notes')
    ready = true
    ui.shell.removeAttribute('inert')
    return
  }

  const note = activeNote()
  if (note) loadEditor(note)
  renderSidebar()
  updateFooter()
  syncToolbar()
  ready = true
  ui.shell.removeAttribute('inert')
  setSaveStatus('saved', 'Saved')
}

void init()
