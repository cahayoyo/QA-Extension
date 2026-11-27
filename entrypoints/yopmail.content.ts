import { browser } from 'wxt/browser'
import { cleanBody, dayDates } from '../utils/yopmail'
import type {
  YopmailMail,
  YopmailMailBody,
  YopmailReadMessage,
  YopmailReadResponse,
} from '../utils/types'

const CAPTCHA_RE = /confirm you.{0,3}re human/i
const EMPTY_RE = /this inbox is empty/i
const ZERO_RE = /^\s*0\s+mail/i
const MAX_BODY = 20000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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

async function openMail(id: string): Promise<YopmailMailBody | null> {
  const item = frameDoc('ifinbox')?.getElementById(id)
  const clickable = item?.querySelector<HTMLElement>('.lm') ?? item
  clickable?.click()

  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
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
  const deadline = Date.now() + 45000
  let captcha = false
  while (Date.now() < deadline) {
    if (CAPTCHA_RE.test(document.body.innerText)) {
      captcha = true
      await sleep(1000)
      continue
    }
    const all = readyMails()
    if (all === null || !document.body.innerText.toLowerCase().includes(`${login}@yopmail.com`)) {
      await sleep(400)
      continue
    }
    const mails = all.slice(0, 5)
    const id = message.payload.mailId ?? mails[0]?.id
    if (!id) return { ok: true, mails, mail: null }
    const mail = await openMail(id)
    return { ok: true, mails, mail }
  }
  return captcha
    ? {
        ok: false,
        reason: 'captcha',
        error: 'Yopmail requires verification. Open the Yopmail tab, complete it, then fetch again.',
      }
    : { ok: false, reason: 'timeout', error: 'The Yopmail inbox did not finish loading.' }
}

export default defineContentScript({
  matches: ['https://yopmail.com/*'],
  runAt: 'document_idle',

  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if ((message as { type?: string } | null)?.type !== 'yopmail:read') return
      void read(message as YopmailReadMessage).then(sendResponse)
      return true
    })
  },
})
