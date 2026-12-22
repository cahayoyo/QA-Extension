import assert from 'node:assert/strict'
import {
  addressLogin,
  captchaShown,
  cleanBody,
  cleanLogin,
  dayDates,
  findCodes,
  inboxEmpty,
  inboxUrl,
  loginFromName,
  loginValid,
  parseWmResponse,
} from '../utils/yopmail.ts'

assert.equal(cleanLogin('  Testing@Yopmail.com '), 'testing')
assert.equal(cleanLogin('qa+alias@yopmail.fr'), 'qa+alias')
assert.equal(cleanLogin('qa_team'), 'qa_team')

assert.equal(loginValid('testing'), true)
assert.equal(loginValid('qa+alias.1'), true)
assert.equal(loginValid('-bad'), false)
assert.equal(loginValid('bad name'), false)
assert.equal(loginValid(''), false)

assert.equal(loginFromName('Budi Santoso'), 'budi.santoso')
assert.equal(loginFromName('  José Casal-Giménez  '), 'jose.casal-gimenez')
assert.equal(loginFromName('Budi!! Santoso'), 'budi.santoso')
assert.equal(loginFromName('Qa_Team+01'), 'qa_team+01')
assert.equal(loginFromName('محمد عبد الرحمن'), '')
assert.equal(loginFromName('王小明'), '')
assert.equal(loginFromName('---'), '')
assert.equal(loginFromName(''), '')
assert.equal(loginValid(loginFromName('Björk Guðmundsdóttir')), true)
assert.equal(loginFromName('x'.repeat(200)).length, 94)

assert.equal(addressLogin('qaextbugtest@yopmail.com'), 'qaextbugtest')
assert.equal(addressLogin(' QA+Alias@Yopmail.com '), 'qa+alias')
assert.equal(addressLogin('alt.123@yopmail.com'), 'alt.123')
assert.equal(addressLogin('qaextbugtest@yopmail.fr'), '')
assert.equal(addressLogin('not an address'), '')

assert.equal(captchaShown('Complete the CAPTCHA to continue.'), true)
assert.equal(captchaShown("Confirm you're human"), true)
assert.equal(captchaShown('Verify you are human'), true)
assert.equal(captchaShown('This inbox is empty'), false)

// parseWmResponse
const wmScript = (json: string, attrs = 'type="application/json" data-wm-response') =>
  `<html><body><script ${attrs}>${json}</script></body></html>`
assert.deepEqual(parseWmResponse(wmScript('{"kind":"captcha","context":"Mail"}')), {
  kind: 'captcha',
})
assert.deepEqual(parseWmResponse(wmScript('{"kind":"mail","encodedId":"m123","bodyType":"html"}')), {
  kind: 'mail',
  encodedId: 'm123',
})
// Attribute order and quote style vary.
assert.deepEqual(
  parseWmResponse(wmScript('{"kind":"captcha"}', "data-wm-response type='application/json'")),
  { kind: 'captcha' },
)
// Prefer version-mismatch, then captcha, then mail; last wins on ties.
assert.deepEqual(
  parseWmResponse(wmScript('{"kind":"mail","encodedId":"m1"}') + wmScript('{"kind":"captcha"}')),
  { kind: 'captcha' },
)
assert.deepEqual(
  parseWmResponse(
    wmScript('{"kind":"captcha"}') +
      wmScript('{"kind":"version-mismatch"}') +
      wmScript('{"kind":"mail","encodedId":"m2"}'),
  ),
  { kind: 'version-mismatch' },
)
assert.deepEqual(
  parseWmResponse(
    wmScript('{"kind":"mail","encodedId":"m1"}') +
      wmScript('{"kind":"mail","encodedId":"m2"}'),
  ),
  { kind: 'mail', encodedId: 'm2' },
)
// Malformed JSON blocks are skipped; unrelated scripts are ignored.
assert.deepEqual(
  parseWmResponse(wmScript('{bad') + wmScript('{"kind":"mail","encodedId":"m3"}')),
  { kind: 'mail', encodedId: 'm3' },
)
assert.equal(parseWmResponse('<script type="application/json">{"kind":"mail"}</script>'), null)
assert.equal(
  parseWmResponse(
    '<script type="text/javascript" data-wm-response>{"kind":"captcha"}</script>',
  ),
  null,
)
assert.equal(parseWmResponse(wmScript('{not json')), null)
assert.equal(parseWmResponse(wmScript('{"kind":123}')), null)
assert.equal(parseWmResponse('<html><body>no packet</body></html>'), null)
assert.equal(parseWmResponse(''), null)

assert.equal(inboxUrl('qa team'), 'https://yopmail.com/en/?login=qa%20team')

// Empty-inbox detection must survive Yopmail's new wording and bare "0" counter.
assert.equal(inboxEmpty("The message you’re waiting for may still be on its way.", '0'), true)
assert.equal(inboxEmpty('This inbox is empty', '0'), true)
assert.equal(inboxEmpty('', '0'), true)
assert.equal(inboxEmpty('', '0 mail'), true)
assert.equal(inboxEmpty('', ''), false)
assert.equal(inboxEmpty('', '4644'), false)

assert.deepEqual(findCodes('Kode OTP kamu: 482913. Berlaku 10 menit.'), ['482913'])
assert.deepEqual(findCodes('Total Rp 100.000. Kode verifikasi 731204.'), ['731204'])
assert.deepEqual(findCodes('Order 20261008 shipped in 2026.'), ['20261008'])
assert.deepEqual(findCodes('PIN 1234, lalu 5678.'), ['1234', '5678'])
assert.deepEqual(findCodes('Harga Rp 2.500.000 dan 99.99'), [])
assert.deepEqual(findCodes('Tahun 2026 tanpa kode.'), [])

assert.equal(cleanBody('Halo\n\n1794561748461956954'), 'Halo')
assert.equal(cleanBody('Halo\n1794561748461956954\n'), 'Halo')
assert.equal(cleanBody('Order 1794561748461956954 dikirim'), 'Order 1794561748461956954 dikirim')
assert.equal(cleanBody('Kode OTP 123456'), 'Kode OTP 123456')

const fixed = new Date('2026-09-21T16:25:00')
assert.deepEqual(dayDates(['Today', 'Yesterday', 'Saturday'], fixed), [
  '21 September 2026',
  '20 September 2026',
  '19 September 2026',
])
assert.deepEqual(dayDates(['Friday', 'Thursday', 'Wednesday'], new Date('2026-11-15T10:00:00')), [
  '13 November 2026',
  '12 November 2026',
  '11 November 2026',
])
assert.deepEqual(dayDates(['Thursday', 'Thursday'], new Date('2026-11-12T10:00:00')), [
  '12 November 2026',
  '5 November 2026',
])
assert.deepEqual(dayDates(['21 September 2026', 'Sunday'], fixed), [
  '21 September 2026',
  '20 September 2026',
])
assert.deepEqual(dayDates(['', 'nonsense'], fixed), ['', 'nonsense'])

console.log('yopmail.test: ok')
