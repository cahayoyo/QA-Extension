import type { Environment } from './types'

export function envOf(url: string): Environment {
  if (url.startsWith('https://staging.linkreator.id')) return 'staging'
  if (url.startsWith('https://linkreator.id')) return 'production'
  if (url.startsWith('https://staging.tiksmart.ai')) return 'staging'
  if (url.startsWith('https://tiksmart.ai')) return 'production'
  return 'unknown'
}

export function envLabel(env: Environment): string {
  if (env === 'production') return 'Production'
  if (env === 'staging') return 'Staging'
  return 'Unknown'
}
