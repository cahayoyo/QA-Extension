const formatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

export function parseIdr(value: string): number {
  const digits = value.replace(/\D/g, '')
  return digits ? Number(digits) : 0
}

export function formatIdr(value: string): string {
  const digits = value.replace(/\D/g, '')
  return digits ? formatter.format(Number(digits)) : ''
}
