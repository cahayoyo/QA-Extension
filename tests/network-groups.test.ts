import assert from 'node:assert/strict'
import { groupNetwork } from '../utils/network-groups.ts'
import type { NetworkEntry, StepEvent } from '../utils/types.ts'

const net = (at: number, url: string): NetworkEntry => ({ at, method: 'GET', url, status: 200, durationMs: 5 })
const click = (at: number, label: string): StepEvent => ({ at, kind: 'click', label })

const save = 'Click <button> "SIMPAN"'
const groups = groupNetwork(
  [click(300, save), click(100, save)],
  [net(200, '/c'), net(90, '/a'), net(350, '/d'), net(150, '/b')],
)

assert.deepEqual(
  groups.map((group) => [group.label, group.entries.map((entry) => entry.url)]),
  [
    ['Before the first action', ['/a']],
    [save, ['/b', '/c']],
    [save, ['/d']],
  ],
)

assert.deepEqual(groupNetwork([], [net(1, '/x')]).map((group) => group.label), ['Before the first action'])
assert.deepEqual(groupNetwork([click(1, 'Click A')], []), [])

console.log('network-groups.test: ok')
