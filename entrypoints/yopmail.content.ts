import { browser } from 'wxt/browser'
import {
  addressLogin,
  captchaShown,
  cleanBody,
  dayDates,
  inboxEmpty,
} from '../utils/yopmail'
import { extractMailImages } from '../utils/mail-format'
import type {
  MailImage,
  YopmailCancelMessage,
  YopmailLoginResponse,
  YopmailMail,
  YopmailMailBody,
  YopmailReadMessage,
  YopmailReadResponse,
} from '../utils/types'

const CAPTCHA_GRACE_MS = 12_000
const MAX_BODY = 20000
const DEFAULT_MAIL_LIMIT = 5
const MAX_MAIL_LIMIT = 50

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function mailLimit(limit: unknown): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return DEFAULT_MAIL_LIMIT
  return Math.min(MAX_MAIL_LIMIT, Math.max(1, Math.trunc(limit)))
}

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

function mailListRoot(): ParentNode | null {
  const inbox = frameDoc('ifinbox')
  if (inbox?.querySelector('.mday, .m')) return inbox
  const main = document.querySelector('#wminboxmain')
  if (main?.querySelector('.mday, .m')) return main.querySelector('.mctn') ?? main
  return null
}

function listMails(): YopmailMail[] {
  const doc = mailListRoot()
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
  const empty = inboxEmpty(
    frameDoc('ifnoinb')?.body?.innerText ?? text(document.querySelector('#wminboxmain')),
    text(document.querySelector('#nbmail')),
  )
  return empty ? [] : null
}

function wmItem(id: string): HTMLElement | null {
  const root = document.querySelector('#wminboxmain')
  if (!root) return null
  return (
    Array.from(root.querySelectorAll<HTMLElement>('.m')).find((node) => node.id === id) ??
    null
  )
}

// The wm reading view strips <img src>, but Yopmail's `is_<id>` response holds
// the original HTML with absolute image URLs. Fetch it without rendering so no
// external images load until the user opts in.
async function wmMailImages(id: string, login: string): Promise<MailImage[]> {
  try {
    const url = `https://yopmail.com/en/mail?b=${encodeURIComponent(login)}&id=${encodeURIComponent(`i${id}`)}`
    const res = await fetch(url, {
      credentials: 'include',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return []
    const html = await res.text()
    if (!html) return []
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const container = doc.querySelector('#mail .wm-email-html') ?? doc.querySelector('#mail')
    if (!container) return []
    return extractMailImages(container.innerHTML)
  } catch {
    return []
  }
}

async function openWmMail(
  id: string,
  login: string,
  stillActive: () => boolean,
): Promise<YopmailMailBody | null> {
  const item = wmItem(id)
  const subject = text(item?.querySelector('.lms') ?? null)
  const previous = document.querySelector<HTMLIFrameElement>('iframe#wm-mail-body')
  const clickable = item?.querySelector<HTMLElement>('.lm') ?? item
  clickable?.click()

  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (!stillActive()) return null
    // The wm page mounts a fresh iframe per opened mail, so a new element
    // avoids returning the previous body when the subject is identical.
    const frame = document.querySelector<HTMLIFrameElement>('iframe#wm-mail-body')
    if (frame && frame !== previous) {
      let doc: Document | null = null
      try {
        doc = frame.contentDocument
      } catch {
        doc = null
      }
      if (doc?.readyState === 'complete') {
        const shown = text(doc.querySelector('.wm-subject'))
        const sameSubject =
          !subject ||
          !shown ||
          shown === subject ||
          shown.includes(subject) ||
          subject.includes(shown)
        const raw =
          doc.querySelector<HTMLElement>('#wm-body-wrap')?.innerText ??
          doc.body?.innerText ??
          ''
        const body = cleanBody(raw)
        if (sameSubject && body) {
          const images = stillActive() ? await wmMailImages(id, login) : []
          if (!stillActive()) return null
          return { id, text: body.slice(0, MAX_BODY), images }
        }
      }
    }
    await sleep(200)
  }
  return null
}

async function openMail(
  id: string,
  login: string,
  stillActive: () => boolean,
): Promise<YopmailMailBody | null> {
  const item = frameDoc('ifinbox')?.getElementById(id)
  if (!item) return openWmMail(id, login, stillActive)
  const clickable = item.querySelector<HTMLElement>('.lm') ?? item
  clickable.click()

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
    const mails = all.slice(0, mailLimit(message.payload.limit))
    const id = message.payload.mailId ?? mails[0]?.id
    if (!id) return { ok: true, mails, mail: null }
    const mail = await openMail(id, login, stillActive)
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
