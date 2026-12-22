import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import type { MailAccount } from '../utils/types.ts'

// utils/mail.ts uses bundler-style extensionless imports; teach Node's ESM resolver the .ts suffix.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith('.') && !/\.[a-z0-9]+$/i.test(specifier)
    return nextResolve(relative ? `${specifier}.ts` : specifier, context)
  },
})

const {
  MAIL_ACCOUNTS_KEY,
  MAIL_ACCOUNT_LIMIT,
  MAIL_ACTIVE_KEY,
  MAIL_LEGACY_LOGIN_KEY,
  MAIL_PROVIDERS,
  MAIL_SECRETS_KEY,
  accountFromAddress,
  defaultMailProvider,
  mailAccountsFromStorage,
  mailLocalPart,
  mailProvider,
  makeMailAccount,
  moveMailAccount,
  normalizeGenericEmail,
  normalizeMailAddress,
  removeMailAccount,
  upsertMailAccount,
  validLocalPart,
  validMailAddress,
} = await import('../utils/mail.ts')

const { mailTmAccountError, parseMailSecrets } = await import('../utils/mail-api.ts')

// Storage keys
assert.equal(MAIL_ACCOUNTS_KEY, 'qa:mail-accounts')
assert.equal(MAIL_ACTIVE_KEY, 'qa:mail-active')
assert.equal(MAIL_LEGACY_LOGIN_KEY, 'qa:mail-login')
assert.equal(MAIL_SECRETS_KEY, 'qa:mail-secrets')
assert.equal(MAIL_ACCOUNT_LIMIT, 20)

// Provider registry
assert.equal(MAIL_PROVIDERS.length, 5)
assert.deepEqual(
  MAIL_PROVIDERS.map((provider) => provider.id),
  ['yopmail', 'mailtm', 'guerrilla', 'maildrop', 'dropmail'],
)
assert.deepEqual(
  MAIL_PROVIDERS.map((provider) => provider.label),
  ['Yopmail', 'mail.tm', 'Guerrilla Mail', 'Maildrop', 'DropMail.me'],
)
assert.deepEqual(
  MAIL_PROVIDERS.map((provider) => provider.badge),
  ['Y', 'T', 'G', 'M', 'D'],
)
const yopmail = defaultMailProvider()
assert.equal(yopmail, MAIL_PROVIDERS[0])
assert.equal(yopmail.id, 'yopmail')
assert.equal(yopmail.label, 'Yopmail')
assert.equal(yopmail.badge, 'Y')
assert.deepEqual(yopmail.domains, ['yopmail.com'])
assert.equal(yopmail.placeholder, 'testing@yopmail.com')
assert.equal(yopmail.note.length > 0, true)
assert.equal(yopmail.supportsCustomAddress, true)
assert.equal(yopmail.provisionOnAdd, false)
assert.equal(yopmail.attribution, undefined)
assert.equal(mailProvider('yopmail'), yopmail)
assert.equal(MAIL_PROVIDERS.includes(yopmail), true)
for (const provider of MAIL_PROVIDERS) {
  assert.equal(provider.domains.length > 0, true)
  assert.equal(provider.domains.every((domain) => domain.length > 0), true)
  assert.equal(provider.placeholder.length > 0, true)
  assert.equal(provider.note.length > 0, true)
  assert.equal(typeof provider.normalizeAddress, 'function')
  assert.equal(typeof provider.webmailUrl, 'function')
  assert.equal(provider.webmailUrl('').startsWith('https://'), true)
  assert.equal(mailProvider(provider.id), provider)
  assert.equal(normalizeMailAddress(provider.id, 'bad name@bad domain'), '')
}
assert.deepEqual(
  MAIL_PROVIDERS.filter((provider) => !provider.supportsCustomAddress).map((provider) => provider.id),
  ['dropmail'],
)
assert.deepEqual(
  MAIL_PROVIDERS.filter((provider) => provider.provisionOnAdd).map((provider) => provider.id),
  ['mailtm'],
)
assert.deepEqual(
  MAIL_PROVIDERS.filter((provider) => provider.attribution).map((provider) => provider.id),
  ['mailtm'],
)
assert.deepEqual(mailProvider('mailtm')?.attribution, {
  label: 'Powered by mail.tm',
  url: 'https://mail.tm/',
})
for (const id of ['yopmail', 'guerrilla', 'maildrop', 'dropmail']) {
  assert.equal(mailProvider(id)?.attribution, undefined)
}
assert.equal(mailProvider('gmail'), null)
assert.equal(mailProvider(''), null)
assert.equal(mailProvider('YOPMAIL'), null)

// normalizeMailAddress: Yopmail
assert.equal(normalizeMailAddress('yopmail', 'local'), 'local@yopmail.com')
assert.equal(normalizeMailAddress('yopmail', 'Testing'), 'testing@yopmail.com')
assert.equal(normalizeMailAddress('yopmail', '  QA+Alias@Yopmail.com '), 'qa+alias@yopmail.com')
assert.equal(normalizeMailAddress('yopmail', 'qa.team+1@YOPMAIL.COM'), 'qa.team+1@yopmail.com')
assert.equal(normalizeMailAddress('yopmail', 'qa.team+1'), 'qa.team+1@yopmail.com')
assert.equal(normalizeMailAddress('yopmail', 'qa_team-01'), 'qa_team-01@yopmail.com')
assert.equal(
  normalizeMailAddress('yopmail', 'a'.repeat(94)),
  `${'a'.repeat(94)}@yopmail.com`,
)
assert.equal(normalizeMailAddress('yopmail', 'a'.repeat(95)), '')
assert.equal(normalizeMailAddress('yopmail', 'bad name'), '')
assert.equal(normalizeMailAddress('yopmail', 'bad name@yopmail.com'), '')
assert.equal(normalizeMailAddress('yopmail', 'bad!name'), '')
assert.equal(normalizeMailAddress('yopmail', 'bad!name@yopmail.com'), '')
assert.equal(normalizeMailAddress('yopmail', '-bad'), '')
assert.equal(normalizeMailAddress('yopmail', '.bad'), '')
assert.equal(normalizeMailAddress('yopmail', ''), '')
assert.equal(normalizeMailAddress('yopmail', '   '), '')
assert.equal(normalizeMailAddress('yopmail', 'x@gmail.com'), '')
assert.equal(normalizeMailAddress('yopmail', 'x@yopmail.fr'), '')
assert.equal(normalizeMailAddress('yopmail', 'x@yopmail.com@yopmail.com'), '')
assert.equal(normalizeMailAddress('yopmail', 'x@yopmail.com@gmail.com'), '')
assert.equal(normalizeMailAddress('yopmail', '@yopmail.com'), '')
assert.equal(normalizeMailAddress('yopmail', ' x @yopmail.com '), '')

// normalizeMailAddress: Guerrilla Mail
assert.equal(normalizeMailAddress('guerrilla', 'local'), 'local@guerrillamailblock.com')
assert.equal(normalizeMailAddress('guerrilla', '  QA+Alias  '), 'qa+alias@guerrillamailblock.com')
assert.equal(normalizeMailAddress('guerrilla', 'foo@sharklasers.com'), 'foo@sharklasers.com')
assert.equal(
  normalizeMailAddress('guerrilla', 'Foo@GuerrillaMailBlock.com'),
  'foo@guerrillamailblock.com',
)
assert.equal(normalizeMailAddress('guerrilla', 'foo@grr.la'), 'foo@grr.la')
assert.equal(normalizeMailAddress('guerrilla', 'foo@guerrillamail.com'), 'foo@guerrillamail.com')
assert.equal(normalizeMailAddress('guerrilla', 'foo@spam4.me'), 'foo@spam4.me')
assert.equal(normalizeMailAddress('guerrilla', 'foo@gmail.com'), '')
assert.equal(normalizeMailAddress('guerrilla', 'foo@sharklasers'), '')
assert.equal(normalizeMailAddress('guerrilla', 'foo@sharklasers.com@x'), '')
assert.equal(normalizeMailAddress('guerrilla', 'bad name'), '')
assert.equal(normalizeMailAddress('guerrilla', 'bad name@sharklasers.com'), '')
assert.equal(normalizeMailAddress('guerrilla', 'bad!name@sharklasers.com'), '')
assert.equal(normalizeMailAddress('guerrilla', '-bad'), '')
assert.equal(normalizeMailAddress('guerrilla', '.bad@sharklasers.com'), '')
assert.equal(normalizeMailAddress('guerrilla', 'foo..bar@sharklasers.com'), '')
assert.equal(normalizeMailAddress('guerrilla', 'foo.@sharklasers.com'), '')
assert.equal(normalizeMailAddress('guerrilla', 'foo@'), '')
assert.equal(normalizeMailAddress('guerrilla', '@guerrillamailblock.com'), '')
assert.equal(normalizeMailAddress('guerrilla', ''), '')
assert.equal(
  normalizeMailAddress('guerrilla', 'a'.repeat(64)),
  `${'a'.repeat(64)}@guerrillamailblock.com`,
)
assert.equal(normalizeMailAddress('guerrilla', 'a'.repeat(65)), '')

// normalizeMailAddress: Maildrop
assert.equal(normalizeMailAddress('maildrop', 'local'), 'local@maildrop.cc')
assert.equal(normalizeMailAddress('maildrop', '  QA.Team+1  '), 'qa.team+1@maildrop.cc')
assert.equal(normalizeMailAddress('maildrop', 'Foo@Maildrop.cc'), 'foo@maildrop.cc')
assert.equal(normalizeMailAddress('maildrop', 'foo@yopmail.com'), '')
assert.equal(normalizeMailAddress('maildrop', 'foo@sub.maildrop.cc'), '')
assert.equal(normalizeMailAddress('maildrop', 'bad name'), '')
assert.equal(normalizeMailAddress('maildrop', '-bad'), '')
assert.equal(normalizeMailAddress('maildrop', 'foo..bar@maildrop.cc'), '')
assert.equal(normalizeMailAddress('maildrop', 'foo.@maildrop.cc'), '')
assert.equal(normalizeMailAddress('maildrop', ''), '')

// normalizeMailAddress: mail.tm
assert.equal(normalizeMailAddress('mailtm', 'QA@Uploading.com'), 'qa@uploading.com')
assert.equal(normalizeMailAddress('mailtm', ' QA@EUploading.com '), 'qa@euploading.com')
assert.equal(normalizeMailAddress('mailtm', 'qa@mail.tm'), 'qa@mail.tm')
assert.equal(
  normalizeMailAddress('mailtm', 'qa.team+1@sub.example.co.id'),
  'qa.team+1@sub.example.co.id',
)
assert.equal(normalizeMailAddress('mailtm', 'localonly'), '')
assert.equal(normalizeMailAddress('mailtm', 'a..b@euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', 'a.@euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', 'a+@euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', 'a-@euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', '-a@euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', 'a@euploading'), '')
assert.equal(normalizeMailAddress('mailtm', 'a@euploading..com'), '')
assert.equal(normalizeMailAddress('mailtm', 'a@-euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', 'a@euploading-.com'), '')
assert.equal(normalizeMailAddress('mailtm', 'a@euploading.com@mail.tm'), '')
assert.equal(normalizeMailAddress('mailtm', 'a@'), '')
assert.equal(normalizeMailAddress('mailtm', '@euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', 'bad name@euploading.com'), '')
assert.equal(normalizeMailAddress('mailtm', ''), '')
assert.equal(
  normalizeMailAddress('mailtm', `${'a'.repeat(64)}@euploading.com`),
  `${'a'.repeat(64)}@euploading.com`,
)
assert.equal(normalizeMailAddress('mailtm', `${'a'.repeat(65)}@euploading.com`), '')

// normalizeMailAddress: DropMail.me
assert.equal(normalizeMailAddress('dropmail', 'X@MailRun.Run'), 'x@mailrun.run')
assert.equal(normalizeMailAddress('dropmail', 'x@dropmail.me'), 'x@dropmail.me')
assert.equal(normalizeMailAddress('dropmail', 'x@rotating.example'), 'x@rotating.example')
assert.equal(normalizeMailAddress('dropmail', 'localonly'), '')
assert.equal(normalizeMailAddress('dropmail', 'bad name@mailrun.run'), '')
assert.equal(normalizeMailAddress('dropmail', 'x@'), '')
assert.equal(normalizeMailAddress('dropmail', 'x@mailrun..run'), '')
assert.equal(normalizeMailAddress('dropmail', 'x@mailrun'), '')
assert.equal(normalizeMailAddress('dropmail', '-x@mailrun.run'), '')
assert.equal(normalizeMailAddress('dropmail', ''), '')

// Unknown/missing provider
assert.equal(normalizeMailAddress('gmail', 'qa@gmail.com'), '')
assert.equal(normalizeMailAddress('', 'qa@mail.tm'), '')
assert.equal(normalizeMailAddress('GMAIL', 'qa@mail.tm'), '')

// validMailAddress mirrors normalization
assert.equal(validMailAddress('yopmail', 'Testing'), true)
assert.equal(validMailAddress('yopmail', ' QA+Alias@Yopmail.com '), true)
assert.equal(validMailAddress('yopmail', 'qa.team+1'), true)
assert.equal(validMailAddress('yopmail', 'x@gmail.com'), false)
assert.equal(validMailAddress('yopmail', 'x@yopmail.fr'), false)
assert.equal(validMailAddress('yopmail', 'bad name'), false)
assert.equal(validMailAddress('yopmail', '-bad'), false)
assert.equal(validMailAddress('yopmail', ''), false)
assert.equal(validMailAddress('gmail', 'testing'), false)
assert.equal(validMailAddress('', 'testing'), false)
assert.equal(validMailAddress('mailtm', 'QA@Rotating.Example'), true)
assert.equal(validMailAddress('mailtm', 'localonly'), false)
assert.equal(validMailAddress('dropmail', 'X@Mailrun.Run'), true)
assert.equal(validMailAddress('dropmail', 'localonly'), false)
assert.equal(validMailAddress('maildrop', 'QA@maildrop.cc'), true)
assert.equal(validMailAddress('maildrop', 'x@yopmail.com'), false)
assert.equal(validMailAddress('guerrilla', 'QA@sharklasers.com'), true)
assert.equal(validMailAddress('guerrilla', 'x@gmail.com'), false)

// Generic local validation helpers
assert.equal(mailLocalPart('  Testing@Yopmail.com '), 'testing')
assert.equal(mailLocalPart('QA+Alias@Maildrop.cc'), 'qa+alias')
assert.equal(mailLocalPart('qa.team+1@yopmail.com'), 'qa.team+1')
assert.equal(mailLocalPart('LocalOnly'), 'localonly')
assert.equal(mailLocalPart('a@b@c.com'), 'a')
assert.equal(mailLocalPart(''), '')

assert.equal(validLocalPart('testing'), true)
assert.equal(validLocalPart('qa.team+1'), true)
assert.equal(validLocalPart('a_b-c'), true)
assert.equal(validLocalPart('a'.repeat(64)), true)
assert.equal(validLocalPart('a'.repeat(65)), false)
assert.equal(validLocalPart('Bad'), false)
assert.equal(validLocalPart('-bad'), false)
assert.equal(validLocalPart('.bad'), false)
assert.equal(validLocalPart('+bad'), false)
assert.equal(validLocalPart('bad name'), false)
assert.equal(validLocalPart('bad!name'), false)
assert.equal(validLocalPart('foo..bar'), false)
assert.equal(validLocalPart('foo.'), false)
assert.equal(validLocalPart('foo+'), false)
assert.equal(validLocalPart(''), false)
assert.equal(validLocalPart('@'), false)

assert.equal(normalizeGenericEmail('  QA@Mail.TM '), 'qa@mail.tm')
assert.equal(normalizeGenericEmail('QA@Uploading.com'), 'qa@uploading.com')
assert.equal(normalizeGenericEmail('a@b.co'), 'a@b.co')
assert.equal(normalizeGenericEmail('a@sub.domain.co.uk'), 'a@sub.domain.co.uk')
assert.equal(normalizeGenericEmail('a..b@mail.tm'), '')
assert.equal(normalizeGenericEmail('a.@mail.tm'), '')
assert.equal(normalizeGenericEmail('a+@mail.tm'), '')
assert.equal(normalizeGenericEmail('a-@mail.tm'), '')
assert.equal(normalizeGenericEmail('a_@mail.tm'), '')
assert.equal(normalizeGenericEmail('a@@mail.tm'), '')
assert.equal(normalizeGenericEmail('a@b@c.com'), '')
assert.equal(normalizeGenericEmail('a@localhost'), '')
assert.equal(normalizeGenericEmail('a@bad_domain.com'), '')
assert.equal(normalizeGenericEmail('a@bad domain.com'), '')
assert.equal(normalizeGenericEmail('a@.com'), '')
assert.equal(normalizeGenericEmail('a@com.'), '')
assert.equal(normalizeGenericEmail('localonly'), '')
assert.equal(normalizeGenericEmail(''), '')
assert.equal(normalizeGenericEmail('   '), '')

// makeMailAccount and accountFromAddress
assert.deepEqual(makeMailAccount('yopmail', 'qa@yopmail.com'), {
  id: 'yopmail:qa@yopmail.com',
  provider: 'yopmail',
  address: 'qa@yopmail.com',
})
assert.deepEqual(makeMailAccount('mailtm', 'qa@euploading.com'), {
  id: 'mailtm:qa@euploading.com',
  provider: 'mailtm',
  address: 'qa@euploading.com',
})
assert.deepEqual(makeMailAccount('guerrilla', 'qa@sharklasers.com'), {
  id: 'guerrilla:qa@sharklasers.com',
  provider: 'guerrilla',
  address: 'qa@sharklasers.com',
})
assert.deepEqual(makeMailAccount('maildrop', 'qa@maildrop.cc'), {
  id: 'maildrop:qa@maildrop.cc',
  provider: 'maildrop',
  address: 'qa@maildrop.cc',
})
assert.deepEqual(makeMailAccount('dropmail', 'x@mailrun.run'), {
  id: 'dropmail:x@mailrun.run',
  provider: 'dropmail',
  address: 'x@mailrun.run',
})

// accountFromAddress: legacy local-only and explicit Yopmail values
assert.deepEqual(accountFromAddress('Testing'), {
  id: 'yopmail:testing@yopmail.com',
  provider: 'yopmail',
  address: 'testing@yopmail.com',
})
assert.deepEqual(accountFromAddress(' QA+Alias@Yopmail.com '), {
  id: 'yopmail:qa+alias@yopmail.com',
  provider: 'yopmail',
  address: 'qa+alias@yopmail.com',
})
assert.deepEqual(accountFromAddress('qa.team+1@yopmail.com'), {
  id: 'yopmail:qa.team+1@yopmail.com',
  provider: 'yopmail',
  address: 'qa.team+1@yopmail.com',
})
assert.deepEqual(accountFromAddress('LocalOnly', 'yopmail'), {
  id: 'yopmail:localonly@yopmail.com',
  provider: 'yopmail',
  address: 'localonly@yopmail.com',
})
assert.deepEqual(accountFromAddress('QA@Yopmail.com', 'yopmail'), {
  id: 'yopmail:qa@yopmail.com',
  provider: 'yopmail',
  address: 'qa@yopmail.com',
})

// accountFromAddress: inference from full address on known domains
assert.deepEqual(accountFromAddress('QA@Yopmail.com'), {
  id: 'yopmail:qa@yopmail.com',
  provider: 'yopmail',
  address: 'qa@yopmail.com',
})
assert.deepEqual(accountFromAddress(' QA@EUploading.com '), {
  id: 'mailtm:qa@euploading.com',
  provider: 'mailtm',
  address: 'qa@euploading.com',
})
assert.deepEqual(accountFromAddress('qa@mail.tm'), {
  id: 'mailtm:qa@mail.tm',
  provider: 'mailtm',
  address: 'qa@mail.tm',
})
assert.deepEqual(accountFromAddress('Foo@SharkLasers.com'), {
  id: 'guerrilla:foo@sharklasers.com',
  provider: 'guerrilla',
  address: 'foo@sharklasers.com',
})
assert.deepEqual(accountFromAddress('foo@guerrillamailblock.com'), {
  id: 'guerrilla:foo@guerrillamailblock.com',
  provider: 'guerrilla',
  address: 'foo@guerrillamailblock.com',
})
assert.deepEqual(accountFromAddress('foo@grr.la'), {
  id: 'guerrilla:foo@grr.la',
  provider: 'guerrilla',
  address: 'foo@grr.la',
})
assert.deepEqual(accountFromAddress('Drop@Maildrop.cc'), {
  id: 'maildrop:drop@maildrop.cc',
  provider: 'maildrop',
  address: 'drop@maildrop.cc',
})
assert.deepEqual(accountFromAddress('x@dropmail.me'), {
  id: 'dropmail:x@dropmail.me',
  provider: 'dropmail',
  address: 'x@dropmail.me',
})
assert.deepEqual(accountFromAddress(' X@MailRun.Run '), {
  id: 'dropmail:x@mailrun.run',
  provider: 'dropmail',
  address: 'x@mailrun.run',
})
assert.deepEqual(accountFromAddress('x@10mail.info'), {
  id: 'dropmail:x@10mail.info',
  provider: 'dropmail',
  address: 'x@10mail.info',
})
assert.deepEqual(accountFromAddress('X@Yomail.Info'), {
  id: 'dropmail:x@yomail.info',
  provider: 'dropmail',
  address: 'x@yomail.info',
})
assert.deepEqual(accountFromAddress('x@mimimail.me'), {
  id: 'dropmail:x@mimimail.me',
  provider: 'dropmail',
  address: 'x@mimimail.me',
})
assert.equal(accountFromAddress('qa@unknown.example'), null)

// accountFromAddress: explicit hints and dynamic domains
assert.deepEqual(accountFromAddress('x@rotating.example', 'mailtm'), {
  id: 'mailtm:x@rotating.example',
  provider: 'mailtm',
  address: 'x@rotating.example',
})
assert.deepEqual(accountFromAddress('X@Rotating.Example', 'mailtm'), {
  id: 'mailtm:x@rotating.example',
  provider: 'mailtm',
  address: 'x@rotating.example',
})
assert.deepEqual(accountFromAddress('x@mailrun.run', 'mailtm'), {
  id: 'mailtm:x@mailrun.run',
  provider: 'mailtm',
  address: 'x@mailrun.run',
})
assert.deepEqual(accountFromAddress('x@mailrun.run', 'dropmail'), {
  id: 'dropmail:x@mailrun.run',
  provider: 'dropmail',
  address: 'x@mailrun.run',
})
assert.deepEqual(accountFromAddress('x@rotating.example', 'dropmail'), {
  id: 'dropmail:x@rotating.example',
  provider: 'dropmail',
  address: 'x@rotating.example',
})
assert.deepEqual(accountFromAddress('LocalOnly', 'guerrilla'), {
  id: 'guerrilla:localonly@guerrillamailblock.com',
  provider: 'guerrilla',
  address: 'localonly@guerrillamailblock.com',
})
assert.deepEqual(accountFromAddress('LocalOnly', 'maildrop'), {
  id: 'maildrop:localonly@maildrop.cc',
  provider: 'maildrop',
  address: 'localonly@maildrop.cc',
})
assert.equal(accountFromAddress('LocalOnly', 'mailtm'), null)
assert.equal(accountFromAddress('LocalOnly', 'dropmail'), null)
assert.equal(accountFromAddress('x@gmail.com', 'yopmail'), null)
assert.equal(accountFromAddress('x@mail.tm', 'yopmail'), null)
assert.equal(accountFromAddress('x@yopmail.com', 'maildrop'), null)
assert.equal(accountFromAddress('x@gmail.com', 'maildrop'), null)
assert.equal(accountFromAddress('x@gmail.com', 'guerrilla'), null)
assert.equal(accountFromAddress('bad name@rotating.example', 'mailtm'), null)
assert.equal(accountFromAddress('x@rotating.example', 'unknown'), null)
assert.equal(accountFromAddress('x@mail.tm', 'unknown'), null)
assert.equal(accountFromAddress('x@yopmail.com', 'gmail'), null)

// Invalid addresses still rejected
assert.equal(accountFromAddress('x@gmail.com', 'yopmail'), null)
assert.equal(accountFromAddress('testing', 'gmail'), null)
assert.equal(accountFromAddress('testing', 'unknown'), null)
assert.equal(accountFromAddress('qa@gmail.com'), null)
assert.equal(accountFromAddress('qa@yopmail.fr'), null)
assert.equal(accountFromAddress('qa@'), null)
assert.equal(accountFromAddress('@yopmail.com'), null)
assert.equal(accountFromAddress(''), null)
assert.equal(accountFromAddress('   '), null)
assert.equal(accountFromAddress('bad name'), null)
assert.equal(accountFromAddress('-bad'), null)

// mailAccountsFromStorage: non-arrays and malformed entries
for (const bad of [undefined, null, {}, 'yopmail', 42, true]) {
  assert.deepEqual(mailAccountsFromStorage(bad), [])
}
assert.deepEqual(
  mailAccountsFromStorage([
    null,
    'yopmail',
    7,
    [],
    {},
    { provider: 'yopmail' },
    { address: 'qa@yopmail.com' },
    { provider: 42, address: 'qa@yopmail.com' },
    { provider: 'yopmail', address: 42 },
    { provider: 'gmail', address: 'qa@gmail.com' },
    { provider: 'yopmail', address: 'qa@gmail.com' },
    { provider: 'yopmail', address: 'qa@yopmail.fr' },
    { provider: 'yopmail', address: 'bad name' },
  ]),
  [],
)

// mailAccountsFromStorage: wrong provider/domain skipped, valid kept
assert.deepEqual(
  mailAccountsFromStorage([
    { provider: 'yopmail', address: 'x@gmail.com' },
    { provider: 'yopmail', address: 'Keeper@Yopmail.com' },
    { provider: 'gmail', address: 'other@yopmail.com' },
    { provider: 'yopmail', address: 'x@yopmail.fr' },
  ]),
  [{ id: 'yopmail:keeper@yopmail.com', provider: 'yopmail', address: 'keeper@yopmail.com' }],
)
assert.deepEqual(
  mailAccountsFromStorage([
    { provider: 'maildrop', address: 'x@yopmail.com' },
    { provider: 'yopmail', address: 'x@maildrop.cc' },
    { provider: 'guerrilla', address: 'x@unknown.example' },
    { provider: 'guerrilla', address: 'ghost@sharklasers' },
    { provider: 'mailtm', address: 'x' },
    { provider: 'dropmail', address: 'x' },
    { provider: 'mailtm', address: 'bad name@rotating.example' },
    { provider: 'dropmail', address: 'x@mailrun' },
    { provider: 'maildrop', address: 'x@sub.maildrop.cc' },
    { provider: 'guerrilla', address: ' Keep@Grr.LA ' },
    { provider: 'dropmail', address: 'X@DropMail.me' },
  ]),
  [
    { id: 'guerrilla:keep@grr.la', provider: 'guerrilla', address: 'keep@grr.la' },
    { id: 'dropmail:x@dropmail.me', provider: 'dropmail', address: 'x@dropmail.me' },
  ],
)

// mailAccountsFromStorage: mixed providers preserved, forged ids overwritten
assert.deepEqual(
  mailAccountsFromStorage([
    { id: 'yopmail:forged@yopmail.com', provider: 'yopmail', address: 'QA@Yopmail.com' },
    { provider: 'mailtm', address: ' QA@EUploading.com ' },
    { id: 'evil', provider: 'guerrilla', address: 'Foo@SharkLasers.com' },
    { provider: 'maildrop', address: 'Drop@Maildrop.cc' },
    { provider: 'dropmail', address: 'X@MailRun.Run' },
    { id: 'forged-mailtm', provider: 'mailtm', address: 'Rot@Rotating.Example' },
    { provider: 'dropmail', address: 'dynamic@somewhere.example' },
  ]),
  [
    { id: 'yopmail:qa@yopmail.com', provider: 'yopmail', address: 'qa@yopmail.com' },
    { id: 'mailtm:qa@euploading.com', provider: 'mailtm', address: 'qa@euploading.com' },
    { id: 'guerrilla:foo@sharklasers.com', provider: 'guerrilla', address: 'foo@sharklasers.com' },
    { id: 'maildrop:drop@maildrop.cc', provider: 'maildrop', address: 'drop@maildrop.cc' },
    { id: 'dropmail:x@mailrun.run', provider: 'dropmail', address: 'x@mailrun.run' },
    { id: 'mailtm:rot@rotating.example', provider: 'mailtm', address: 'rot@rotating.example' },
    {
      id: 'dropmail:dynamic@somewhere.example',
      provider: 'dropmail',
      address: 'dynamic@somewhere.example',
    },
  ],
)

// mailAccountsFromStorage: normalization, canonical id, dedupe
assert.deepEqual(
  mailAccountsFromStorage([
    { id: 'yopmail:forged@yopmail.com', provider: 'yopmail', address: '  QA+Alias@Yopmail.com ' },
    { id: 'evil', provider: 'yopmail', address: 'LocalOnly' },
    { provider: 'yopmail', address: 'QA+ALIAS' },
    { provider: 'yopmail', address: 'qa+alias@yopmail.com' },
    { id: 'yopmail:other', provider: 'yopmail', address: 'qa+alias@yopmail.com' },
  ]),
  [
    {
      id: 'yopmail:qa+alias@yopmail.com',
      provider: 'yopmail',
      address: 'qa+alias@yopmail.com',
    },
    {
      id: 'yopmail:localonly@yopmail.com',
      provider: 'yopmail',
      address: 'localonly@yopmail.com',
    },
  ],
)
assert.deepEqual(
  mailAccountsFromStorage([
    { provider: 'maildrop', address: 'Dup@Maildrop.cc' },
    { provider: 'maildrop', address: 'DUP' },
    { provider: 'maildrop', address: 'dup@maildrop.cc' },
    { provider: 'mailtm', address: 'Shared@Rotating.Example' },
    { provider: 'dropmail', address: 'shared@rotating.example' },
    { provider: 'yopmail', address: 'dup@maildrop.cc' },
  ]),
  [
    { id: 'maildrop:dup@maildrop.cc', provider: 'maildrop', address: 'dup@maildrop.cc' },
    { id: 'mailtm:shared@rotating.example', provider: 'mailtm', address: 'shared@rotating.example' },
    {
      id: 'dropmail:shared@rotating.example',
      provider: 'dropmail',
      address: 'shared@rotating.example',
    },
  ],
)

// mailAccountsFromStorage: limit enforced and duplicates do not consume slots
const manyAccounts = Array.from({ length: MAIL_ACCOUNT_LIMIT + 5 }, (_, i) => ({
  provider: 'yopmail',
  address: `user${i}@yopmail.com`,
}))
const cappedAccounts = mailAccountsFromStorage(manyAccounts)
assert.equal(cappedAccounts.length, MAIL_ACCOUNT_LIMIT)
assert.equal(cappedAccounts[0]?.address, 'user0@yopmail.com')
assert.equal(
  cappedAccounts[MAIL_ACCOUNT_LIMIT - 1]?.address,
  `user${MAIL_ACCOUNT_LIMIT - 1}@yopmail.com`,
)
assert.equal(
  cappedAccounts.some((entry) => entry.address === `user${MAIL_ACCOUNT_LIMIT}@yopmail.com`),
  false,
)

const mixedMany = Array.from({ length: MAIL_ACCOUNT_LIMIT + 5 }, (_, i) => {
  const kind = i % 5
  if (kind === 0) return { provider: 'yopmail', address: `mix${i}@yopmail.com` }
  if (kind === 1) return { provider: 'mailtm', address: `mix${i}@euploading.com` }
  if (kind === 2) return { provider: 'guerrilla', address: `mix${i}@sharklasers.com` }
  if (kind === 3) return { provider: 'maildrop', address: `mix${i}@maildrop.cc` }
  return { provider: 'dropmail', address: `mix${i}@mailrun.run` }
})
const mixedCapped = mailAccountsFromStorage(mixedMany)
assert.equal(mixedCapped.length, MAIL_ACCOUNT_LIMIT)
assert.equal(mixedCapped[0]?.id, 'yopmail:mix0@yopmail.com')
assert.equal(mixedCapped[4]?.id, 'dropmail:mix4@mailrun.run')
assert.equal(mixedCapped[MAIL_ACCOUNT_LIMIT - 1]?.id, 'dropmail:mix19@mailrun.run')
assert.equal(
  mixedCapped.some((entry) => entry.address.startsWith(`mix${MAIL_ACCOUNT_LIMIT}@`)),
  false,
)

const withDuplicates = [
  ...Array.from({ length: 10 }, () => ({ provider: 'yopmail', address: 'dup@yopmail.com' })),
  ...Array.from({ length: MAIL_ACCOUNT_LIMIT }, (_, i) => ({
    provider: 'yopmail',
    address: `u${i}@yopmail.com`,
  })),
]
const dedupedAccounts = mailAccountsFromStorage(withDuplicates)
assert.equal(dedupedAccounts.length, MAIL_ACCOUNT_LIMIT)
assert.equal(dedupedAccounts[0]?.address, 'dup@yopmail.com')
assert.equal(
  dedupedAccounts[MAIL_ACCOUNT_LIMIT - 1]?.address,
  `u${MAIL_ACCOUNT_LIMIT - 2}@yopmail.com`,
)

// upsertMailAccount
const a = makeMailAccount('yopmail', 'a@yopmail.com')
const b = makeMailAccount('yopmail', 'b@yopmail.com')
const c = makeMailAccount('yopmail', 'c@yopmail.com')
const base = [a, b]
const baseSnapshot = [...base]
const upsertedNew = upsertMailAccount(base, c)
assert.deepEqual(upsertedNew, [c, a, b])
assert.deepEqual(base, baseSnapshot)
assert.notEqual(upsertedNew, base)
assert.deepEqual(upsertMailAccount([], a), [a])

const replacement: MailAccount = {
  id: a.id,
  provider: 'yopmail',
  address: 'a2@yopmail.com',
}
const upsertedExisting = upsertMailAccount([b, a, c], replacement)
assert.deepEqual(upsertedExisting, [replacement, b, c])
assert.equal(upsertedExisting.length, 3)
assert.equal(upsertedExisting[0], replacement)

const fullList = Array.from({ length: MAIL_ACCOUNT_LIMIT }, (_, i) =>
  makeMailAccount('yopmail', `u${i}@yopmail.com`),
)
const fullSnapshot = [...fullList]
const d = makeMailAccount('yopmail', 'd@yopmail.com')
const upsertedCapped = upsertMailAccount(fullList, d)
assert.equal(upsertedCapped.length, MAIL_ACCOUNT_LIMIT)
assert.equal(upsertedCapped[0], d)
assert.equal(upsertedCapped[1], fullList[0])
assert.equal(upsertedCapped[MAIL_ACCOUNT_LIMIT - 1], fullList[MAIL_ACCOUNT_LIMIT - 2])
assert.equal(
  upsertedCapped.some((entry) => entry.id === fullList[MAIL_ACCOUNT_LIMIT - 1]?.id),
  false,
)
assert.deepEqual(fullList, fullSnapshot)

// upsertMailAccount: mixed providers
const mixedBase = [
  makeMailAccount('yopmail', 'a@yopmail.com'),
  makeMailAccount('mailtm', 'b@euploading.com'),
  makeMailAccount('guerrilla', 'c@sharklasers.com'),
  makeMailAccount('maildrop', 'd@maildrop.cc'),
  makeMailAccount('dropmail', 'e@mailrun.run'),
]
const mixedSnapshot = [...mixedBase]
const newMailtm = makeMailAccount('mailtm', 'new@mail.tm')
const mixedUpserted = upsertMailAccount(mixedBase, newMailtm)
assert.deepEqual(mixedUpserted, [newMailtm, ...mixedBase])
assert.deepEqual(mixedBase, mixedSnapshot)
assert.notEqual(mixedUpserted, mixedBase)
const mixedReplacement: MailAccount = {
  id: mixedBase[4]!.id,
  provider: 'dropmail',
  address: mixedBase[4]!.address,
}
const mixedReplaced = upsertMailAccount(mixedBase, mixedReplacement)
assert.equal(mixedReplaced.length, mixedBase.length)
assert.equal(mixedReplaced[0], mixedReplacement)
assert.equal(mixedReplaced.includes(mixedBase[4]!), false)
assert.deepEqual(mixedBase, mixedSnapshot)

// removeMailAccount
const removeBase = [a, b, c]
const removeSnapshot = [...removeBase]
const removed = removeMailAccount(removeBase, b.id)
assert.deepEqual(removed, [a, c])
assert.deepEqual(removeBase, removeSnapshot)
assert.notEqual(removed, removeBase)
assert.deepEqual(removeMailAccount([a, b, c], 'yopmail:missing@yopmail.com'), [a, b, c])
assert.deepEqual(removeMailAccount([], a.id), [])
const untouched = removeMailAccount(removeBase, 'missing')
assert.notEqual(untouched, removeBase)
assert.deepEqual(removeBase, removeSnapshot)

// removeMailAccount: mixed providers
const mixedRemoved = removeMailAccount(mixedBase, 'guerrilla:c@sharklasers.com')
assert.deepEqual(mixedRemoved, [mixedBase[0], mixedBase[1], mixedBase[3], mixedBase[4]])
assert.deepEqual(mixedBase, mixedSnapshot)
assert.notEqual(mixedRemoved, mixedBase)
assert.deepEqual(removeMailAccount(mixedBase, 'missing'), mixedBase)

// moveMailAccount
const moveBase = [a, b, c]
const moveSnapshot = [...moveBase]
const movedToEnd = moveMailAccount(moveBase, a.id, '')
assert.deepEqual(movedToEnd, [b, c, a])
assert.deepEqual(moveBase, moveSnapshot)
assert.notEqual(movedToEnd, moveBase)
assert.deepEqual(moveMailAccount([a, b, c], c.id, a.id), [c, a, b])
assert.deepEqual(moveMailAccount([a, b, c], b.id, ''), [a, c, b])
assert.deepEqual(moveMailAccount([a, b, c], b.id, c.id), [a, b, c])
const alreadyInPlace = moveMailAccount([a, b, c], a.id, b.id)
assert.deepEqual(alreadyInPlace, [a, b, c])
assert.notEqual(alreadyInPlace, moveBase)
assert.deepEqual(moveMailAccount([a, b, c], a.id, a.id), [a, b, c])
assert.deepEqual(moveMailAccount([a, b, c], 'missing', b.id), [a, b, c])
const missingBefore = moveMailAccount([a, b, c], a.id, 'missing')
assert.deepEqual(missingBefore, [a, b, c])
assert.notEqual(missingBefore, moveBase)
assert.deepEqual(moveMailAccount([], a.id, ''), [])
assert.deepEqual(moveMailAccount([a], a.id, ''), [a])
assert.deepEqual(moveMailAccount([a], a.id, a.id), [a])

// moveMailAccount: mixed providers
assert.deepEqual(
  moveMailAccount(mixedBase, mixedBase[2]!.id, mixedBase[0]!.id),
  [mixedBase[2], mixedBase[0], mixedBase[1], mixedBase[3], mixedBase[4]],
)
assert.deepEqual(
  moveMailAccount(mixedBase, mixedBase[0]!.id, ''),
  [mixedBase[1], mixedBase[2], mixedBase[3], mixedBase[4], mixedBase[0]],
)
assert.deepEqual(mixedBase, mixedSnapshot)
assert.notEqual(moveMailAccount(mixedBase, mixedBase[4]!.id, mixedBase[4]!.id), mixedBase)

// webmailUrl
assert.equal(
  yopmail.webmailUrl('testing@yopmail.com'),
  'https://yopmail.com/en/?login=testing',
)
assert.equal(yopmail.webmailUrl('  Testing  '), 'https://yopmail.com/en/?login=testing')
assert.equal(yopmail.webmailUrl('testing'), 'https://yopmail.com/en/?login=testing')
assert.equal(
  yopmail.webmailUrl('qa+alias@yopmail.com'),
  'https://yopmail.com/en/?login=qa%2Balias',
)
assert.equal(yopmail.webmailUrl('qa.team+1'), 'https://yopmail.com/en/?login=qa.team%2B1')
assert.equal(yopmail.webmailUrl(''), 'https://yopmail.com/en/')
assert.equal(yopmail.webmailUrl('   '), 'https://yopmail.com/en/')
assert.equal(yopmail.webmailUrl('-bad'), 'https://yopmail.com/en/')
assert.equal(yopmail.webmailUrl('bad name'), 'https://yopmail.com/en/')
assert.equal(mailProvider('mailtm')?.webmailUrl('qa@mail.tm'), 'https://mail.tm/')
assert.equal(mailProvider('mailtm')?.webmailUrl(''), 'https://mail.tm/')
assert.equal(
  mailProvider('guerrilla')?.webmailUrl('qa@sharklasers.com'),
  'https://www.guerrillamail.com/',
)
assert.equal(mailProvider('guerrilla')?.webmailUrl(''), 'https://www.guerrillamail.com/')
assert.equal(mailProvider('maildrop')?.webmailUrl('qa@maildrop.cc'), 'https://maildrop.cc/')
assert.equal(mailProvider('dropmail')?.webmailUrl('x@mailrun.run'), 'https://dropmail.me/')

// mail.tm account error mapping
const invalidUsername = mailTmAccountError(
  422,
  { 'hydra:description': 'The username "meaqa9xj3eycupj" is not valid.' },
  '',
  'meaqa9xj3eycupj@euploading.com',
)
assert.match(invalidUsername, /mail\.tm rejected meaqa9xj3eycupj@euploading\.com/)
assert.match(invalidUsername, /HTTP 422/)
assert.match(invalidUsername, /not valid/)
assert.equal(/already exists on mail\.tm/i.test(invalidUsername), false)

const violationsError = mailTmAccountError(
  422,
  {
    'hydra:description': 'An error occurred',
    violations: [{ message: 'address: This value is not a valid email address.' }],
  },
  '',
  'qa@euploading.com',
)
assert.match(violationsError, /not a valid email address/)
assert.match(violationsError, /HTTP 422/)

const duplicateError = mailTmAccountError(
  422,
  { detail: 'An account with this address already exists.' },
  '',
  'qa@euploading.com',
)
assert.match(duplicateError, /already exists on mail\.tm/)
const liveDuplicateError = mailTmAccountError(
  422,
  { 'hydra:description': 'address: This value is already used.' },
  '',
  'qa@euploading.com',
)
assert.match(liveDuplicateError, /already exists on mail\.tm/)
assert.match(liveDuplicateError, /qa@euploading\.com/)
assert.equal(/HTTP 422/.test(liveDuplicateError), false)
assert.match(
  mailTmAccountError(422, { detail: 'Email already taken.' }, '', 'qa@euploading.com'),
  /already exists on mail\.tm/,
)
assert.match(
  mailTmAccountError(422, { detail: 'This value is already used.' }, '', 'qa@euploading.com'),
  /already exists on mail\.tm/,
)
assert.match(duplicateError, /qa@euploading\.com/)
assert.match(mailTmAccountError(409, null, '', 'qa@euploading.com'), /already exists on mail\.tm/)
assert.equal(
  mailTmAccountError(500, null, 'boom', 'qa@euploading.com'),
  'mail.tm rejected qa@euploading.com (HTTP 500): boom',
)

// parseMailSecrets keeps valid entries and drops malformed ones
const parsedSecrets = parseMailSecrets({
  'mailtm:qa@euploading.com': { provider: 'mailtm', password: 'pw', token: 'tok' },
  'dropmail:x@mailrun.run': {
    provider: 'dropmail',
    token: 'af_1',
    sessionId: 's',
    address: 'x@mailrun.run',
  },
  'mailtm:empty@euploading.com': { provider: 'mailtm', password: '' },
  'yopmail:x@yopmail.com': { provider: 'mailtm', password: 'pw' },
  bad: { provider: 'mailtm', password: 'pw' },
})
assert.deepEqual(Object.keys(parsedSecrets).sort(), [
  'dropmail:x@mailrun.run',
  'mailtm:qa@euploading.com',
])

console.log('mail.test: ok')
