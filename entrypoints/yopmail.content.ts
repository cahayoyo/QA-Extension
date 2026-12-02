import { browser } from 'wxt/browser'
import { addressLogin, captchaShown, cleanBody, dayDates } from '../utils/yopmail'
import type {
  YopmailCancelMessage,
  YopmailLoginResponse,
  YopmailMail,
  YopmailMailBody,
  YopmailReadMessage,
  YopmailReadResponse,
} from '../utils/types'

const CAPTCHA_GRACE_MS = 4000
const EMPTY_RE = /this inbox is empty/i
const ZERO_RE = /^\s*0\s+mail/i
const MAX_BODY = 20000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let activeRequest = ''
let requestToken = 0

// Reused user tabs cannot be closed to stop a read, so cancel the running
// request in place. A late cancel for an older request is ignored.
function cancelRequest(requestId: string): void {
  if (activeRequest && activeRequest !== requestId) return
  requestToken++
  activeRequest = ''
}

function frameDoc(name: string): Document | null {
  const frame = document.querySelector<HTMLIFrameElement>(`iframe[name="${name}"]`)
  try {
    return frame?.contentDocument ?? null
  } catch {
    return null
  }
}

function text(node: Element | null): string {
  return node?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

// The Turnstile dialog stays in the DOM while hidden, so only an open one
// counts as a challenge. Body text still catches Cloudflare's older page-level
// wording.
function challengeVisible(): boolean {
  if (document.querySelector('dialog.wm-captcha:not([hidden])')) return true
  const frame = document.querySelector<HTMLIFrameElement>(
    'iframe[src*="challenges.cloudflare.com"]',
  )
  if (frame && frame.getClientRects().length > 0) return true
  return captchaShown(document.body?.innerText ?? '')
}

function currentLogin(): string {
  return addressLogin(text(document.querySelector('.bname')))
}

function listMails(): YopmailMail[] {
  const doc = frameDoc('ifinbox')
  if (!doc) return []
  const groups: HTMLElement[][] = []
  const labels: string[] = ['']
  let group: HTMLElement[] = []
  groups.push(group)
  for (const node of doc.querySelectorAll<HTMLElement>('.mday, .m')) {
    if (node.classList.contains('mday')) {
      group = []
      labels.push(node.textContent ?? '')
      groups.push(group)
      continue
    }
    group.push(node)
  }
  const dates = dayDates(labels)
  return groups.flatMap((items, index) =>
    items.map((item) => ({
      id: item.id,
      from: text(item.querySelector('.lmf')),
      subject: text(item.querySelector('.lms')),
      time: text(item.querySelector('.lmh')),
      date: dates[index] ?? '',
    })),
  )
}

// null means the inbox frame is still loading, not that it is empty.
function readyMails(): YopmailMail[] | null {
  const mails = listMails()
  if (mails.length) return mails
  if (EMPTY_RE.test(frameDoc('ifnoinb')?.body?.innerText ?? '')) return []
  if (ZERO_RE.test(text(document.querySelector('#nbmail')))) return []
  return null
}

async function openMail(
  id: string,
  stillActive: () => boolean,
): Promise<YopmailMailBody | null> {
  const item = frameDoc('ifinbox')?.getElementById(id)
  const clickable = item?.querySelector<HTMLElement>('.lm') ?? item
  clickable?.click()

  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (!stillActive()) return null
    const doc = frameDoc('ifmail')
    if (doc) {
      let current = ''
      try {
        current = new URL(doc.URL).searchParams.get('id') ?? ''
      } catch {
        current = ''
      }
      const body = doc.querySelector<HTMLElement>('#mail')?.innerText?.trim() ?? ''
      if ((current === id || current === `m${id}`) && body) {
        return { id, text: cleanBody(body).slice(0, MAX_BODY) }
      }
    }
    await sleep(400)
  }
  return null
}

async function read(message: YopmailReadMessage): Promise<YopmailReadResponse> {
  const login = message.payload.login.toLowerCase()
  const requestId = message.payload.requestId ?? ''
  activeRequest = requestId
  const token = ++requestToken
  const stillActive = () => token === requestToken
  const cancelled = (): YopmailReadResponse => ({
    ok: false,
    reason: 'cancelled',
    error: 'Fetch cancelled.',
  })
  const deadline = Date.now() + 45000
  let challengeAt = 0
  while (Date.now() < deadline) {
    if (!stillActive()) return cancelled()
    if (challengeVisible()) {
      // Turnstile can pass on its own in a trusted browser, so give it a short
      // grace period before handing the tab to the user.
      if (!challengeAt) challengeAt = Date.now()
      else if (Date.now() - challengeAt >= CAPTCHA_GRACE_MS) {
        return {
          ok: false,
          reason: 'captcha',
          error:
            'Yopmail needs verification. Complete the CAPTCHA in the Yopmail tab, then click Fetch again.',
        }
      }
      await sleep(400)
      continue
    }
    challengeAt = 0
    const all = readyMails()
    if (all === null || !document.body.innerText.toLowerCase().includes(`${login}@yopmail.com`)) {
      await sleep(400)
      continue
    }
    const mails = all.slice(0, 5)
    const id = message.payload.mailId ?? mails[0]?.id
    if (!id) return { ok: true, mails, mail: null }
    const mail = await openMail(id, stillActive)
    if (!stillActive()) return cancelled()
    return { ok: true, mails, mail }
  }
  if (!stillActive()) return cancelled()
  return {
    ok: false,
    reason: 'timeout',
    error: 'The Yopmail inbox did not finish loading.',
  }
}

export default defineContentScript({
  matches: ['https://yopmail.com/*'],
  runAt: 'document_idle',

  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      const type = (message as { type?: string } | null)?.type
      if (type === 'yopmail:login') {
        const response: YopmailLoginResponse = { login: currentLogin() }
        sendResponse(response)
        return
      }
      if (type === 'yopmail:cancel') {
        cancelRequest((message as YopmailCancelMessage).payload.requestId)
        sendResponse({ ok: true })
        return
      }
      if (type !== 'yopmail:read') return
      void read(message as YopmailReadMessage).then(sendResponse)
      return true
    })
  },
})
