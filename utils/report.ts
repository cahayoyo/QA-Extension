import type { CaptureData } from './types'
import { envLabel } from './env.ts'

export type ReportForm = {
  title: string
  summary: string
  device: 'Desktop' | 'Mobile' | 'Both'
  expected: string
  actual: string
  notes: string
}

export function buildMarkdown(data: CaptureData, form: ReportForm, screenshots: string[] = []): string {
  const page = data.page
  const user = page?.user
  const lines: string[] = []

  lines.push(`**${form.title.trim() || 'Bug Not Set Yet'}**`)
  lines.push('')
  lines.push('**Summary**')
  lines.push(form.summary.trim() || '-')
  lines.push('')
  lines.push('**Steps to Reproduce**')

  if (data.steps.length === 0) {
    lines.push('1. (No Steps Recorded Yet)')
  } else {
    data.steps.forEach((step, index) => {
      lines.push(`${index + 1}. ${step.label}`)
    })
  }

  lines.push('')
  lines.push('**Expected Result**')
  lines.push(form.expected.trim() || '-')
  lines.push('')
  lines.push('**Actual Result**')
  lines.push(form.actual.trim() || '-')
  lines.push('')
  lines.push('**Environment**')
  lines.push(`- ${page ? envLabel(page.env) : '-'}`)
  lines.push(`- ${form.device === 'Both' ? 'Desktop, Mobile' : form.device}`)
  lines.push(`- User ID->${user?.id || '-'}`)
  lines.push('')
  lines.push('**Additional Notes**')
  lines.push(form.notes.trim() || '-')

  if (screenshots.length) {
    lines.push('')
    lines.push('**Screenshot Evidence**')
    for (const filename of screenshots) lines.push(`- ${filename}`)
  }

  return lines.join('\n')
}
