import type { NetworkEntry, StepEvent } from './types'

export type NetworkGroup = { step: number; at: number; label: string; entries: NetworkEntry[] }

// Each API hit belongs to the last user action before it, so a group answers
// "clicked SIMPAN, then these requests fired".
export function groupNetwork(steps: StepEvent[], network: NetworkEntry[]): NetworkGroup[] {
  const marks = [...steps].sort((a, b) => a.at - b.at)
  const groups: NetworkGroup[] = []
  let cursor = -1
  for (const entry of [...network].sort((a, b) => a.at - b.at)) {
    while (cursor + 1 < marks.length && (marks[cursor + 1]?.at ?? Infinity) <= entry.at) cursor += 1
    const mark = marks[cursor]
    const last = groups[groups.length - 1]
    if (last && last.step === cursor) {
      last.entries.push(entry)
      continue
    }
    groups.push({
      step: cursor,
      at: mark?.at ?? 0,
      label: mark?.label ?? 'Before the first action',
      entries: [entry],
    })
  }
  return groups
}
