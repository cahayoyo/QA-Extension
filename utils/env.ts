import type { Environment } from './types'

export function envOf(url: string): Environment {
  if (url.startsWith('https://staging.linkreator.id')) return 'staging'
  if (url.startsWith('https://linkreator.id')) return 'production'
  return 'unknown'
}

export function envLabel(env: Environment): string {
  if (env === 'production') return 'Produksi'
  if (env === 'staging') return 'Staging'
  return 'Tidak dikenal'
}
