import {
  HTML_VIEWER_DOC_MESSAGE,
  HTML_VIEWER_READY_MESSAGE,
  HTML_VIEWER_SHORTCUT_MESSAGE,
} from '../../utils/html-viewer'

// Normal extension pages block inline scripts in srcdoc/blob iframes under CSP;
// this sandbox page gets Chrome's own sandbox CSP (allows inline/eval) and stays
// on an opaque origin with no extension APIs.
const view = document.getElementById('view')
const frame = view instanceof HTMLIFrameElement ? view : null
let current = ''
let hasDoc = false
let retryTimer: number | null = null

// Keyboard events inside the user document never reach the viewer; this bridge
// forwards only Alt+1..7 and does nothing else, so rendering is untouched.
// shortcut: first </head> regex; upgrade if docs put literal </head> in head comments/scripts.
const SHORTCUT_BRIDGE =
  `<script>(function(){window.addEventListener('keydown',function(e){` +
  `if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;` +
  `if(!/^Digit[1-7]$/.test(e.code))return;` +
  `e.preventDefault();` +
  `parent.postMessage({type:'${HTML_VIEWER_SHORTCUT_MESSAGE}',code:e.code},'*');` +
  `},true)})()</script>`

function injectShortcutBridge(doc: string): string {
  const head = /<\/head\s*>/i.exec(doc)
  if (head) return doc.slice(0, head.index) + SHORTCUT_BRIDGE + doc.slice(head.index)
  const body = /<\/body\s*>/i.exec(doc)
  if (body) return doc.slice(0, body.index) + SHORTCUT_BRIDGE + doc.slice(body.index)
  return doc + SHORTCUT_BRIDGE
}

window.addEventListener('message', (event) => {
  if (event.source === frame?.contentWindow) {
    const data: unknown = event.data
    if (!data || typeof data !== 'object') return
    const message = data as { type?: unknown; code?: unknown }
    if (
      message.type === HTML_VIEWER_SHORTCUT_MESSAGE &&
      typeof message.code === 'string' &&
      /^Digit[1-7]$/.test(message.code)
    ) {
      window.parent.postMessage({ type: HTML_VIEWER_SHORTCUT_MESSAGE, code: message.code }, '*')
    }
    return
  }
  if (event.source !== window.parent) return
  const data: unknown = event.data
  if (!data || typeof data !== 'object') return
  const message = data as { type?: unknown; doc?: unknown }
  if (message.type !== HTML_VIEWER_DOC_MESSAGE || typeof message.doc !== 'string') return
  if (hasDoc && message.doc === current) return
  current = message.doc
  hasDoc = true
  if (retryTimer !== null) {
    window.clearInterval(retryTimer)
    retryTimer = null
  }
  if (frame) frame.srcdoc = injectShortcutBridge(current)
})

// The parent's listener may attach after this module boots (cold dev load), so
// keep asking until the first document arrives; later edits are parent-driven.
let readyRetries = 0
function requestDoc(): void {
  window.parent.postMessage({ type: HTML_VIEWER_READY_MESSAGE }, '*')
}
requestDoc()
retryTimer = window.setInterval(() => {
  readyRetries += 1
  if (hasDoc || readyRetries >= 40) {
    if (retryTimer !== null) window.clearInterval(retryTimer)
    retryTimer = null
    return
  }
  requestDoc()
}, 250)
