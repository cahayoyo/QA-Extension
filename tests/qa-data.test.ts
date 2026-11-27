import assert from 'node:assert/strict'
import { QA_MENUS, qaMenuId, qaMenuLabel, qaValue, type QaMenuGroup } from '../utils/qa-data.ts'

function checkGroups(categoryId: string, groups: QaMenuGroup[], path: string[]): void {
  const ids = new Set<string>()
  for (const group of groups) {
    assert.ok(!ids.has(group.id), `duplicate group id: ${group.id}`)
    ids.add(group.id)
    const groupPath = [...path, group.id]

    if (group.groups?.length) {
      assert.equal(group.values, undefined, `group and values on same node: ${group.id}`)
      checkGroups(categoryId, group.groups, groupPath)
      continue
    }

    assert.ok(group.values?.length, `empty group: ${group.id}`)
    assert.ok(group.values.length >= 1 && group.values.length <= 12, `bad sample count: ${group.id}`)
    if (group.values.length === 1) {
      assert.equal(qaValue(qaMenuId([categoryId, ...groupPath])), group.values[0])
    }
    for (const [index, value] of group.values.entries()) {
      assert.equal(qaValue(qaMenuId([categoryId, ...groupPath], index)), value)
    }
  }
}

for (const category of QA_MENUS) {
  assert.ok(category.groups?.length, `empty category: ${category.id}`)
  checkGroups(category.id, category.groups, [])
}

assert.equal(qaMenuId([]), 'qa-data')
assert.equal(qaMenuId(['names', 'full-name'], 0), 'qa-data:names:full-name:0')
assert.equal(qaValue(qaMenuId(['text', 'lorems', 'latin'], 0)), 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.')
assert.equal(qaValue(qaMenuId(['text', 'testing', '256-chars']))?.length, 256)
assert.equal(qaValue(qaMenuId(['text', 'testing', '255-chars-no-space']))?.length, 255)
assert.equal(qaValue(qaMenuId(['text', 'testing', '255-chars-with-space']))?.length, 255)
assert.equal(qaValue(qaMenuId(['text', 'testing', '254-chars']))?.length, 254)
assert.ok(!qaValue(qaMenuId(['text', 'testing', '255-chars-no-space']))?.includes(' '))
assert.equal(qaValue(qaMenuId(['rekening', 'singapay', 'bri', 'success'])), '200212345678900')
assert.equal(qaValue(qaMenuId(['rekening', 'singapay', 'bri', 'failed'])), '20051234567890')
assert.equal(qaValue(qaMenuId(['rekening', 'singapay', 'maybank', 'unknown'])), '70041234567890')
assert.equal(qaValue('qa-data:names:full-name:99'), null)
assert.equal(qaValue('qa-data:nope:nope:0'), null)
assert.equal(qaValue('not-a-menu'), null)
assert.equal(qaMenuLabel('short value'), 'short value')
assert.equal(qaMenuLabel('line one\nline two'), 'line one line two')
assert.ok(qaMenuLabel('x'.repeat(80)).endsWith('…'))

console.log('qa-data.test: ok')
