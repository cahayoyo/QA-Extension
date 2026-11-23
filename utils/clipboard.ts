// Chrome writes only text/plain when a textarea selection is copied. Some
// rich-text editors on the tested site only insert pasted HTML, so add an HTML
// flavour alongside the plain text when notes are copied.

export function clipboardText(text: string): string {
  return text.replace(/\r\n|\r|\n/g, '\r\n')
}

export function clipboardHtml(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  return `<div>${escaped.replace(/\r\n|\r|\n/g, '<br>')}</div>`
}
