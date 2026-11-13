export type Environment = 'production' | 'staging' | 'unknown'

export type PageUser = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  phone: string
  phoneVerified: boolean
  accountVerified: boolean
  role: string
  package: string
  kyc: string
}

export type PageStats = {
  totalProduct: number
  totalSubdomain: number
  totalLandingPage: number
  totalCreatorLink: number
  balance: number
  pendingBalance: number
  remainingWithdrawalLimit: number
}

export type PageInfo = {
  url: string
  title: string
  buildId: string | null
  env: Environment
  user: PageUser | null
  stats: PageStats | null
  capturedAt: number
}

export type StepEvent = {
  at: number
  kind: 'click' | 'input' | 'route'
  label: string
}

export type ConsoleEntry = {
  at: number
  level: 'error' | 'warn'
  message: string
}

export type NetworkEntry = {
  at: number
  method: string
  url: string
  status: number
  durationMs: number
  error?: string
}

export type CaptureData = {
  page: PageInfo | null
  steps: StepEvent[]
  console: ConsoleEntry[]
  network: NetworkEntry[]
  recording: boolean
}

export type RuntimeMessage =
  | { type: 'qa:page'; payload: PageInfo }
  | { type: 'qa:step'; payload: StepEvent }
  | { type: 'qa:console'; payload: ConsoleEntry }
  | { type: 'qa:record'; payload: { active: boolean } }
  | { type: 'qa:meta' }
  | { type: 'qa:capture' }
  | { type: 'qa:clear' }
  | { type: 'qa:screenshot' }

export type CaptureResponse =
  | { ok: true; data: CaptureData }
  | { ok: false; error: string }

export type MetaResponse =
  | { ok: true; data: PageInfo | null }
  | { ok: false; error: string }

export type ScreenshotResponse =
  | { ok: true; dataUrl: string }
  | { ok: false; error: string }
