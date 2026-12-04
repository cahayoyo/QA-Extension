// SingaPay's simulator is server-rendered: Inquiry and Pay submit real forms and
// answer with an HTML document, so the extension drives the page instead of
// calling an API. The session cookie stays in the browser; this module only
// describes the page and parses the rows it renders.

export const SINGAPAY_ORIGIN = 'https://sandbox-payment-b2b.singapay.id'
export const SINGAPAY_VA_PATH = '/dashboard/simulator-va'
export const SINGAPAY_VA_URL = `${SINGAPAY_ORIGIN}${SINGAPAY_VA_PATH}`

// Values match the simulator's own <select id="va-sim-bank">. The page's inline
// script derives the form action and the hidden bank code from the selection.
export const SINGAPAY_BANKS = [
  { id: 'bca', label: 'BCA' },
  { id: 'bnc', label: 'BNC' },
  { id: 'bni', label: 'BNI' },
  { id: 'bri', label: 'BRI' },
  { id: 'bsi', label: 'BSI' },
  { id: 'cimb', label: 'CIMB' },
  { id: 'danamon', label: 'Danamon' },
  { id: 'mandiri', label: 'Mandiri' },
  { id: 'maybank', label: 'Maybank' },
  { id: 'muamalat', label: 'Muamalat' },
  { id: 'ocbc', label: 'OCBC' },
  { id: 'permata', label: 'Permata' },
] as const

export type SingapayBank = (typeof SINGAPAY_BANKS)[number]['id']

export type SingapayRequest = {
  action: 'open' | 'inquiry' | 'pay'
  bank?: SingapayBank
  va?: string
}

export type SingapayRow = [string, string]

export type SingapayBill = {
  kind: 'bill'
  status: string
  va: string
  amount: string
  rows: SingapayRow[]
}

export type SingapayMessage = {
  kind: 'message'
  message: string
  paid: boolean
}

export type SingapayResult = SingapayBill | SingapayMessage | { kind: 'unknown' }

export type SingapayResponse =
  | { ok: true; state?: 'ready' | 'login' | 'no-tab'; result?: SingapayResult }
  | { ok: false; error: string }

// The page shows either a bill (with a Pay form) or a one-line Message card
// after Pay and for expired/used VAs.
export function readSingapayResult(input: {
  rows: SingapayRow[]
  status?: string
  va?: string
  amount?: string
}): SingapayResult {
  const rows = input.rows.filter(([label, value]) => label && value)
  if (input.amount) {
    return {
      kind: 'bill',
      status: input.status ?? '',
      va: input.va ?? '',
      amount: input.amount,
      rows,
    }
  }
  const message = rows.find(([label]) => label === 'Message')?.[1]
  if (message) return { kind: 'message', message, paid: /successfully paid/i.test(message) }
  return { kind: 'unknown' }
}
