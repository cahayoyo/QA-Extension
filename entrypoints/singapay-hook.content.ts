import { readSingapayResult, type SingapayResult, type SingapayRow } from '../utils/singapay'

// Only the simulator's own form and result pages are driven. The page submits
// its real form, so the browser sends the session cookie and CSRF token; this
// script never reads either of them.
function rows(): SingapayRow[] {
  return [...document.querySelectorAll<HTMLElement>('#mainContent dl.row')].map((row) => [
    (row.querySelector('dt')?.textContent ?? '').trim(),
    (row.querySelector('dd')?.textContent ?? '').trim(),
  ])
}

function read(): SingapayResult {
  const main = document.querySelector<HTMLElement>('#mainContent')
  if (!main) return { kind: 'unknown' }

  const payForm = main.querySelector<HTMLFormElement>('form[action$="/pay"]')
  if (payForm) {
    const field = (name: string): string =>
      payForm.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value ?? ''
    return readSingapayResult({
      rows: rows(),
      status: main.querySelector('.badge')?.textContent?.trim() ?? '',
      va: field('va_number'),
      amount: field('amount'),
    })
  }

  return readSingapayResult({ rows: rows() })
}

function startInquiry(payload: { bank?: string; va?: string }): { ok: boolean; error?: string } {
  const form = document.querySelector<HTMLFormElement>('#va-sim-form')
  const select = document.querySelector<HTMLSelectElement>('#va-sim-bank')
  const input = form?.querySelector<HTMLInputElement>('input[name="va_number"]')
  if (!form || !select || !input || !payload.bank || !payload.va) {
    return { ok: false, error: 'The SingaPay inquiry form is not on this page.' }
  }

  // The page's inline script turns this change into the bank's form action and
  // hidden code (some banks use a *_LINKQU code), so let it do the mapping.
  select.value = payload.bank
  select.dispatchEvent(new Event('change', { bubbles: true }))
  if (!form.action.endsWith(`/${payload.bank}/inquiry`)) {
    return { ok: false, error: 'SingaPay did not accept the bank selection.' }
  }

  input.value = payload.va
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))

  // Answer the extension before the navigation tears this script down.
  setTimeout(() => form.requestSubmit(), 0)
  return { ok: true }
}

function startPayment(): { ok: boolean; error?: string } {
  const form = document.querySelector<HTMLFormElement>('#mainContent form[action$="/pay"]')
  if (!form) return { ok: false, error: 'Run an inquiry before paying.' }
  setTimeout(() => form.requestSubmit(), 0)
  return { ok: true }
}

export default defineContentScript({
  matches: [
    'https://sandbox-payment-b2b.singapay.id/dashboard/simulator-va',
    'https://sandbox-payment-b2b.singapay.id/dashboard/simulator-va/*',
  ],
  runAt: 'document_idle',

  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      const type = (message as { type?: string } | null)?.type
      if (type === 'singapay:inquiry') {
        const payload = (message as { payload?: { bank?: string; va?: string } }).payload
        sendResponse(startInquiry(payload ?? {}))
        return
      }
      if (type === 'singapay:pay') {
        sendResponse(startPayment())
        return
      }
      if (type === 'singapay:read') {
        sendResponse(read())
      }
    })
  },
})
