import type { CaptureData } from './types'
import { envLabel } from './env.ts'

export type ReportForm = {
  title: string
  module: string
  severity: string
  expected: string
  actual: string
}

function time(value: number): string {
  return new Date(value).toLocaleString('en-GB')
}

function userLabel(data: CaptureData): string {
  const user = data.page?.user
  if (!user) return '-'
  const name = user.name || user.email || user.id || 'unknown'
  const role = user.role ? ` (${user.role})` : ''
  return `${name}${role}`
}

export function buildMarkdown(data: CaptureData, form: ReportForm): string {
  const page = data.page
  const lines: string[] = []

  const title = form.title.trim() || '(title not set)'
  const moduleName = form.module.trim() || '-'

  lines.push(`## ${title}`)
  lines.push('')
  lines.push(`- Module: ${moduleName}`)
  lines.push(`- Severity: ${form.severity}`)
  lines.push(`- Environment: ${page ? envLabel(page.env) : '-'}`)
  lines.push(`- Build: ${page?.buildId ?? '-'}`)
  lines.push(`- Account: ${userLabel(data)}`)
  lines.push(`- URL: ${page?.url ?? '-'}`)
  lines.push(`- Time: ${time(Date.now())}`)
  lines.push('')
  lines.push('### Steps to reproduce')
  lines.push('')

  if (data.steps.length === 0) {
    lines.push('1. (no steps recorded yet)')
  } else {
    data.steps.forEach((step, index) => {
      lines.push(`${index + 1}. ${step.label}`)
    })
  }

  lines.push('')
  lines.push('### Expected result')
  lines.push('')
  lines.push(form.expected.trim() || '-')
  lines.push('')
  lines.push('### Actual result')
  lines.push('')
  lines.push(form.actual.trim() || '-')
  lines.push('')

  const failedRequests = data.network.filter((entry) => entry.status === 0 || entry.status >= 400)

  lines.push('### Technical evidence')
  lines.push('')
  lines.push(`- Console errors/warnings: ${data.console.length}`)
  lines.push(`- Failed requests: ${failedRequests.length}`)
  lines.push('')

  if (data.console.length > 0) {
    lines.push('<details><summary>Console</summary>')
    lines.push('')
    for (const entry of data.console) {
      lines.push(`- [${entry.level}] ${entry.message}`)
    }
    lines.push('')
    lines.push('</details>')
    lines.push('')
  }

  if (failedRequests.length > 0) {
    lines.push('<details><summary>Failed requests</summary>')
    lines.push('')
    for (const entry of failedRequests) {
      const status = entry.status === 0 ? entry.error ?? 'failed' : String(entry.status)
      lines.push(`- ${entry.method} ${entry.url} -> ${status} (${entry.durationMs} ms)`)
    }
    lines.push('')
    lines.push('</details>')
    lines.push('')
  }

  return lines.join('\n')
}
