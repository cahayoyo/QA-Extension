import assert from 'node:assert/strict'
import {
  cleanVersion,
  compareVersions,
  isUpdateAvailable,
  updateNotice,
  versionFromPackageJson,
  versionFromRelease,
  versionFromReleasePath,
} from '../utils/update-check.ts'

assert.equal(compareVersions('1.4.12', '1.4.11'), 1)
assert.equal(compareVersions('v1.4.11', '1.4.12'), -1)
assert.equal(compareVersions('1.4.12+build.5', 'v1.4.12'), 0)
assert.equal(compareVersions('1.4.10', '1.4.9'), 1)
assert.equal(compareVersions('1.4.12-beta.1', '1.4.12'), -1)
assert.equal(compareVersions('1.4.12-beta.2', '1.4.12-beta.10'), -1)
assert.equal(compareVersions('1.4.12-alpha', '1.4.12-beta'), -1)
assert.equal(compareVersions('1.4', '1.4.0'), null)
assert.equal(compareVersions('not-a-version', '1.4.0'), null)

assert.equal(isUpdateAvailable('1.4.11', '1.4.12'), true)
assert.equal(isUpdateAvailable('1.4.12', 'v1.4.12'), false)
assert.equal(isUpdateAvailable('1.4.12', '1.4.11'), false)
assert.equal(isUpdateAvailable('1.4.11', 'garbage'), false)

assert.equal(cleanVersion('v1.4.12+sha'), '1.4.12')
assert.equal(cleanVersion('1.4.12-rc.1'), '1.4.12-rc.1')
assert.equal(cleanVersion('x'), null)

assert.equal(versionFromPackageJson('{"version":"1.4.13"}'), '1.4.13')
assert.equal(versionFromPackageJson('{"version":"v1.4.13"}'), '1.4.13')
assert.equal(versionFromPackageJson('{"name":"x"}'), null)
assert.equal(versionFromPackageJson('not json'), null)

assert.equal(versionFromRelease('{"tag_name":"v1.4.13"}'), '1.4.13')
assert.equal(versionFromRelease('{"tag_name":"nightly"}'), null)
assert.equal(versionFromRelease('not json'), null)

assert.equal(
  versionFromReleasePath('https://github.com/cahayoyo/QA-Extension/releases/tag/v1.4.13'),
  '1.4.13',
)
assert.equal(versionFromReleasePath('https://github.com/login?return_to=x'), null)
assert.equal(versionFromReleasePath('https://github.com/cahayoyo/QA-Extension/releases/latest'), null)

assert.deepEqual(updateNotice('1.4.11', 'v1.4.12'), { current: '1.4.11', latest: '1.4.12' })
assert.equal(updateNotice('1.4.12', '1.4.12'), null)
assert.equal(updateNotice('1.4.12', '1.4.11'), null)
assert.equal(updateNotice('1.4.12', null), null)
assert.equal(updateNotice('1.4.12', 'bad'), null)

console.log('update-check.test: ok')
