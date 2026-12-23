import { browser } from 'wxt/browser'
import {
  HTML_VIEWER_DOC_MESSAGE,
  HTML_VIEWER_PAGE_KEY,
  HTML_VIEWER_READY_MESSAGE,
  type HtmlViewerPagePayload,
} from '../../utils/html-viewer'

const frame = document.getElementById('frame')
const target = frame instanceof HTMLIFrameElement ? frame : null
let doc: string | null = null

function sendDoc(): void {
  if (doc === null || !target?.contentWindow) return
  target.contentWindow.postMessage({ type: HTML_VIEWER_DOC_MESSAGE, doc }, '*')
}

target?.addEventListener('load', sendDoc)

window.addEventListener('message', (event) => {
  if (event.source !== target?.contentWindow) return
  const data: unknown = event.data
  if (!data || typeof data !== 'object') return
  if ((data as { type?: unknown }).type === HTML_VIEWER_READY_MESSAGE) sendDoc()
})

void browser.storage.local
  .get(HTML_VIEWER_PAGE_KEY)
  .then((stored) => {
    const payload = stored[HTML_VIEWER_PAGE_KEY] as HtmlViewerPagePayload | undefined
    doc = typeof payload?.doc === 'string' ? payload.doc : ''
    sendDoc()
  })
  .catch(() => {
    doc = ''
    sendDoc()
  })
