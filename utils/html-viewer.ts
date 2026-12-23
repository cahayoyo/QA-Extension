export const HTML_VIEWER_PAGE_KEY = 'qa:html-viewer-page'
export const HTML_VIEWER_DOC_MESSAGE = 'html-viewer-doc'
export const HTML_VIEWER_READY_MESSAGE = 'html-viewer-ready'
export const HTML_VIEWER_SHORTCUT_MESSAGE = 'html-viewer-shortcut'

export type HtmlViewerPageMode = 'preview' | 'highlight'
export type HtmlViewerPagePayload = { doc: string }

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

const RAW_TAGS = new Set(['script', 'style', 'pre', 'textarea'])

export const htmlSample = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Sample page</title>
  <style>
    body {
      margin: 0;
      padding: 32px;
      font-family: system-ui, sans-serif;
      background: #0f172a;
      color: #e2e8f0;
    }
    h1 { margin: 0 0 12px; color: #a78bfa; }
    button {
      padding: 8px 14px;
      border: 1px solid #7c5cf0;
      border-radius: 8px;
      background: #6847d9;
      color: #ffffff;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <h1>Hello, HTML Viewer!</h1>
  <p>Edit the HTML on the left to update this live preview.</p>
  <button id="click">Click me</button>
  <p id="out">Clicks: 0</p>
  <script>
    let count = 0
    document.getElementById('click').addEventListener('click', () => {
      count += 1
      document.getElementById('out').textContent = 'Clicks: ' + count
    })
  </script>
</body>
</html>`

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function findTagEnd(source: string, start: number): number {
  let quote = ''
  for (let i = start; i < source.length; i++) {
    const ch = source[i]
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

function readTagName(tagText: string, closing: boolean): string {
  const match = /^[a-zA-Z][^\s/>]*/.exec(tagText.slice(closing ? 2 : 1))
  return match ? match[0].toLowerCase() : ''
}

type HtmlToken = {
  kind: 'open' | 'close' | 'self' | 'raw' | 'comment' | 'doctype' | 'text'
  text: string
  tag: string
}

function tokenizeHtml(source: string): HtmlToken[] {
  const tokens: HtmlToken[] = []
  let i = 0
  let textStart = 0
  const flushText = (end: number): void => {
    if (end > textStart) tokens.push({ kind: 'text', text: source.slice(textStart, end), tag: '' })
  }
  while (i < source.length) {
    if (source[i] !== '<') {
      i += 1
      continue
    }
    const next = source[i + 1] ?? ''
    if (source.startsWith('<!--', i)) {
      const close = source.indexOf('-->', i + 4)
      const end = close === -1 ? source.length : close + 3
      flushText(i)
      tokens.push({ kind: 'comment', text: source.slice(i, end), tag: '' })
      i = end
      textStart = end
      continue
    }
    if (next === '!' || next === '?') {
      const close = findTagEnd(source, i + 2)
      const end = close === -1 ? source.length : close + 1
      flushText(i)
      tokens.push({ kind: 'doctype', text: source.slice(i, end), tag: '' })
      i = end
      textStart = end
      continue
    }
    if (next === '/' && /[a-zA-Z]/.test(source[i + 2] ?? '')) {
      const close = findTagEnd(source, i + 2)
      const end = close === -1 ? source.length : close + 1
      const text = source.slice(i, end)
      flushText(i)
      tokens.push({ kind: 'close', text, tag: readTagName(text, true) })
      i = end
      textStart = end
      continue
    }
    if (/[a-zA-Z]/.test(next)) {
      const close = findTagEnd(source, i + 1)
      const end = close === -1 ? source.length : close + 1
      const text = source.slice(i, end)
      const tag = readTagName(text, false)
      const selfClosing = /\/\s*>$/.test(text)
      flushText(i)
      if (!selfClosing && RAW_TAGS.has(tag)) {
        const closing = new RegExp(`</${tag}\\s*>`, 'ig')
        closing.lastIndex = end
        const match = closing.exec(source)
        const rawEnd = match ? match.index + match[0].length : source.length
        tokens.push({ kind: 'raw', text: source.slice(i, rawEnd), tag })
        i = rawEnd
      } else {
        tokens.push({
          kind: selfClosing || VOID_TAGS.has(tag) ? 'self' : 'open',
          text,
          tag,
        })
        i = end
      }
      textStart = i
      continue
    }
    i += 1
  }
  flushText(source.length)
  return tokens
}

// Block-level tags get their own lines; everything else (inline elements, custom
// elements, SVG) stays inline so formatting never injects rendered whitespace.
const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'base', 'blockquote', 'body', 'caption', 'center', 'col', 'colgroup',
  'datalist', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer',
  'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hr', 'html', 'legend', 'li', 'link',
  'main', 'menu', 'meta', 'nav', 'noscript', 'ol', 'optgroup', 'option', 'p', 'pre', 'search', 'section',
  'summary', 'table', 'tbody', 'td', 'template', 'tfoot', 'th', 'thead', 'title', 'tr', 'ul',
])

const WS_RUN = /[ \t\n\r\f\v]+/g
const WS_EDGE = /^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g
const PRESERVE_WS = /white-space\s*[:=]\s*["']?(?:pre|pre-wrap|pre-line|break-spaces)/i

type HtmlElementNode = { kind: 'element'; open: HtmlToken; close: HtmlToken | null; children: HtmlNode[] }
type HtmlNode =
  | { kind: 'text'; text: string }
  | { kind: 'token'; token: HtmlToken }
  | HtmlElementNode

function buildHtmlTree(tokens: HtmlToken[]): HtmlNode[] {
  const root: HtmlNode[] = []
  const stack: HtmlElementNode[] = []
  const append = (node: HtmlNode): void => {
    if (stack.length) stack[stack.length - 1]!.children.push(node)
    else root.push(node)
  }
  for (const token of tokens) {
    if (token.kind === 'open') {
      const node: HtmlElementNode = { kind: 'element', open: token, close: null, children: [] }
      append(node)
      stack.push(node)
    } else if (token.kind === 'close') {
      let match = -1
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i]!.open.tag === token.tag) {
          match = i
          break
        }
      }
      if (match === -1) {
        append({ kind: 'token', token })
        continue
      }
      stack[match]!.close = token
      stack.length = match
    } else if (token.kind === 'text') {
      append({ kind: 'text', text: token.text })
    } else {
      append({ kind: 'token', token })
    }
  }
  return root
}

function isWhitespaceText(node: HtmlNode): boolean {
  return node.kind === 'text' && !/[^ \t\n\r\f\v]/.test(node.text)
}

function isInlineFlowNode(node: HtmlNode): boolean {
  if (node.kind === 'text') return true
  if (node.kind === 'element') return isInlineElement(node)
  const kind = node.token.kind
  if (kind === 'comment') return true
  if (kind === 'self') return !BLOCK_TAGS.has(node.token.tag)
  if (kind === 'raw') return node.token.tag !== 'pre'
  return false
}

function isInlineElement(node: HtmlElementNode): boolean {
  return !BLOCK_TAGS.has(node.open.tag) && node.children.every(isInlineFlowNode)
}

function isVisibleFlowNode(node: HtmlNode): boolean {
  if (node.kind === 'text') return !isWhitespaceText(node)
  if (node.kind === 'element') return true
  if (node.token.kind === 'self') return !BLOCK_TAGS.has(node.token.tag)
  if (node.token.kind === 'raw') return node.token.tag === 'textarea'
  return false
}

function triggersFlow(nodes: HtmlNode[]): boolean {
  return nodes.some((node) => {
    if (node.kind === 'text') return !isWhitespaceText(node)
    if (node.kind === 'element') return isInlineElement(node)
    if (node.token.kind === 'self') return !BLOCK_TAGS.has(node.token.tag)
    if (node.token.kind === 'raw') return node.token.tag === 'textarea'
    return false
  })
}

function nodeSource(node: HtmlNode): string {
  if (node.kind === 'text') return node.text
  if (node.kind === 'token') return node.token.text
  return node.open.text + node.children.map(nodeSource).join('') + (node.close?.text ?? '')
}

function renderInlineNode(node: HtmlNode): string {
  if (node.kind === 'text') return node.text.replace(WS_RUN, ' ')
  if (node.kind === 'token') return node.token.text
  if (PRESERVE_WS.test(node.open.text)) return nodeSource(node)
  return node.open.text + node.children.map(renderInlineNode).join('') + (node.close?.text ?? '')
}

export function formatHtml(source: string): string {
  const lines: string[] = []
  let line: string | null = null

  const flush = (): void => {
    if (line === null) return
    const trimmed = line.replace(/[ \t]+$/, '')
    if (trimmed.trim()) lines.push(trimmed)
    line = null
  }
  const put = (text: string): void => {
    line = (line ?? '') + text
  }
  const begin = (depth: number, text: string): void => {
    flush()
    line = '    '.repeat(depth) + text
  }
  const ensure = (depth: number): void => {
    if (line === null) line = '    '.repeat(depth)
  }

  const writeBlockNode = (node: HtmlNode, depth: number): void => {
    if (node.kind === 'element') {
      writeBlockElement(node, depth)
    } else if (node.kind === 'text') {
      const text = node.text.replace(WS_RUN, ' ').trim()
      if (text) begin(depth, text)
    } else {
      begin(depth, node.token.text)
    }
  }

  const writeBlockNodes = (nodes: HtmlNode[], depth: number): void => {
    for (const node of nodes) {
      if (isWhitespaceText(node)) continue
      writeBlockNode(node, depth)
    }
  }

  const writeFlowChildren = (nodes: HtmlNode[], depth: number): boolean => {
    let hadBreak = false
    let i = 0
    while (i < nodes.length) {
      const node = nodes[i]!
      if (!isInlineFlowNode(node)) {
        writeBlockNode(node, depth)
        flush()
        hadBreak = true
        i += 1
        continue
      }
      const run: HtmlNode[] = []
      while (i < nodes.length && isInlineFlowNode(nodes[i]!)) {
        run.push(nodes[i]!)
        i += 1
      }
      while (run.length && isWhitespaceText(run[0]!)) run.shift()
      while (run.length && isWhitespaceText(run[run.length - 1]!)) run.pop()
      if (!run.length) continue
      const text = run.map(renderInlineNode).join('').replace(WS_EDGE, '')
      if (!text) continue
      // Comments and style/script carry no rendered content on their own; keep them
      // out of the surrounding inline run so block structure stays readable.
      if (!run.some(isVisibleFlowNode)) {
        begin(depth, text)
        hadBreak = true
        continue
      }
      ensure(depth)
      put(text)
    }
    return hadBreak
  }

  const writeFlowElement = (node: HtmlElementNode, depth: number): void => {
    begin(depth, node.open.text)
    const hadBreak = writeFlowChildren(node.children, depth + 1)
    if (!node.close) {
      flush()
    } else if (hadBreak) {
      begin(depth, node.close.text)
    } else {
      put(node.close.text)
      flush()
    }
  }

  const writeBlockElement = (node: HtmlElementNode, depth: number): void => {
    if (PRESERVE_WS.test(node.open.text)) {
      begin(depth, nodeSource(node))
    } else if (triggersFlow(node.children)) {
      writeFlowElement(node, depth)
    } else {
      begin(depth, node.open.text)
      writeBlockNodes(node.children, depth + 1)
      if (node.close) begin(depth, node.close.text)
    }
  }

  const root = buildHtmlTree(tokenizeHtml(source))
  if (triggersFlow(root)) writeFlowChildren(root, 0)
  else writeBlockNodes(root, 0)
  flush()
  return lines.join('\n')
}

function highlightTag(text: string): string {
  const head = /^<\s*(\/?)\s*([a-zA-Z][^\s/>]*)/.exec(text)
  if (!head) return escapeHtml(text)
  const slash = head[1] ?? ''
  const name = head[2] ?? ''
  let out = `<span class="h-punct">&lt;${slash}</span><span class="h-tag">${escapeHtml(name)}</span>`
  let i = head[0].length
  while (i < text.length) {
    const ch = text[i]!
    if (ch === '>') {
      out += '<span class="h-punct">&gt;</span>'
      i += 1
    } else if (ch === '/' && text[i + 1] === '>') {
      out += '<span class="h-punct">/&gt;</span>'
      i += 2
    } else if (/\s/.test(ch)) {
      let j = i
      while (j < text.length && /\s/.test(text[j]!)) j += 1
      out += escapeHtml(text.slice(i, j))
      i = j
    } else if (ch === '=') {
      out += '<span class="h-punct">=</span>'
      i += 1
    } else if (ch === '"' || ch === "'") {
      let j = i + 1
      while (j < text.length && text[j] !== ch) j += 1
      if (j < text.length) j += 1
      out += `<span class="h-str">${escapeHtml(text.slice(i, j))}</span>`
      i = j
    } else {
      let j = i
      while (j < text.length && !/[\s=/>]/.test(text[j]!)) j += 1
      if (j === i) {
        out += escapeHtml(ch)
        i += 1
      } else {
        out += `<span class="h-attr">${escapeHtml(text.slice(i, j))}</span>`
        i = j
      }
    }
  }
  return out
}

export function highlightHtml(source: string): string {
  let out = ''
  let i = 0
  while (i < source.length) {
    if (source[i] !== '<') {
      let end = source.indexOf('<', i)
      if (end === -1) end = source.length
      out += escapeHtml(source.slice(i, end))
      i = end
      continue
    }
    if (source.startsWith('<!--', i)) {
      const close = source.indexOf('-->', i + 4)
      const end = close === -1 ? source.length : close + 3
      out += `<span class="h-com">${escapeHtml(source.slice(i, end))}</span>`
      i = end
      continue
    }
    if (source[i + 1] === '!' || source[i + 1] === '?') {
      const close = findTagEnd(source, i + 2)
      const end = close === -1 ? source.length : close + 1
      out += `<span class="h-doctype">${escapeHtml(source.slice(i, end))}</span>`
      i = end
      continue
    }
    const closing = source[i + 1] === '/'
    const nameStart = i + (closing ? 2 : 1)
    if (!/[a-zA-Z]/.test(source[nameStart] ?? '')) {
      out += '&lt;'
      i += 1
      continue
    }
    const close = findTagEnd(source, nameStart)
    const end = close === -1 ? source.length : close + 1
    out += highlightTag(source.slice(i, end))
    i = end
  }
  return out
}

export function highlightDocument(source: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>HTML Highlight - MEA Toolkit</title>
<style>
  :root { color-scheme: dark; }
  html, body { margin: 0; min-height: 100%; background: #080b13; color: #eef2fa; }
  body { padding: 28px clamp(16px, 4vw, 40px); font: 13px/1.65 ui-monospace, "Cascadia Code", Consolas, monospace; }
  pre { margin: 0; white-space: pre; tab-size: 2; }
  code { font: inherit; }
  .h-tag { color: #7dd3fc; }
  .h-attr { color: #fbbf24; }
  .h-str { color: #86efac; }
  .h-com { color: #7c879e; font-style: italic; }
  .h-doctype { color: #c4b5fd; }
  .h-punct { color: #94a3b8; }
</style>
</head>
<body>
<pre><code>${highlightHtml(source)}</code></pre>
</body>
</html>`
}

export function htmlViewerPageDoc(mode: HtmlViewerPageMode, source: string): string {
  return mode === 'highlight' ? highlightDocument(source) : source
}

export function htmlStats(source: string): { lines: number; chars: number } {
  return { lines: source.split('\n').length, chars: source.length }
}
