// Pure clock logic: timestamp-based stopwatch/timer state and time formatting.

const MS_SECOND = 1000
const MS_MINUTE = 60_000
const MS_HOUR = 3_600_000
const MS_DAY = 86_400_000

export const MAX_TIMER_MS = 99 * MS_HOUR + 59 * MS_MINUTE + 59 * MS_SECOND
export const MAX_DURATION_MS = 9999 * MS_HOUR + 59 * MS_MINUTE + 59 * MS_SECOND + 999
export const CLOCK_RING_RADIUS = 40
export const CLOCK_RING_CIRCUMFERENCE = 2 * Math.PI * CLOCK_RING_RADIUS

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

function clampMs(ms: number): number {
  return Number.isFinite(ms) ? Math.max(0, ms) : 0
}

function hmsFromSeconds(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}

export function clampFraction(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}

// Progress rings are drawn with r = CLOCK_RING_RADIUS, so 0 hides the fill and 1 fills the ring.
export function ringDashOffset(progress: number): number {
  return CLOCK_RING_CIRCUMFERENCE * (1 - clampFraction(progress))
}

export function stopwatchSweep(elapsedMs: number): number {
  return (clampMs(elapsedMs) % MS_MINUTE) / MS_MINUTE
}

export function formatStopwatch(ms: number): string {
  const total = Math.floor(clampMs(ms))
  const hours = Math.floor(total / MS_HOUR)
  const minutes = Math.floor((total % MS_HOUR) / MS_MINUTE)
  const seconds = Math.floor((total % MS_MINUTE) / MS_SECOND)
  const millis = total % MS_SECOND
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(millis, 3)}`
}

export function formatHms(ms: number): string {
  return hmsFromSeconds(Math.floor(clampMs(ms) / MS_SECOND))
}

// Countdowns round up so the last second stays visible until it has fully elapsed.
export function formatCountdown(ms: number): string {
  return hmsFromSeconds(Math.ceil(clampMs(ms) / MS_SECOND))
}

export function formatHumanDuration(ms: number): string {
  const total = Math.floor(clampMs(ms))
  if (total < MS_SECOND) return `${total} ms`
  let rest = Math.floor(total / MS_SECOND)
  const days = Math.floor(rest / 86400)
  rest %= 86400
  const hours = Math.floor(rest / 3600)
  rest %= 3600
  const minutes = Math.floor(rest / 60)
  const seconds = rest % 60
  const parts: string[] = []
  if (days) parts.push(`${days}d`)
  if (hours) parts.push(`${hours}h`)
  if (minutes) parts.push(`${minutes}m`)
  if (seconds || !parts.length) parts.push(`${seconds}s`)
  return parts.join(' ')
}

export type DurationUnit = 'ms' | 's' | 'min' | 'h'

const DURATION_UNIT_MS: Record<DurationUnit, number> = {
  ms: 1,
  s: MS_SECOND,
  min: MS_MINUTE,
  h: MS_HOUR,
}

const NUMBER_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)$/

export function durationToMs(input: string, unit: DurationUnit): number | null {
  const text = input.trim()
  if (!NUMBER_RE.test(text)) return null
  const value = Number(text)
  if (!Number.isFinite(value) || value < 0) return null
  const ms = value * DURATION_UNIT_MS[unit]
  if (!Number.isFinite(ms) || ms > MAX_DURATION_MS) return null
  return ms
}

export function clampTimerField(value: string | number, max: number): number {
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(max, Math.floor(n))
}

export function timerMsFromFields(hours: string | number, minutes: string | number, seconds: string | number): number {
  return (
    clampTimerField(hours, 99) * MS_HOUR +
    clampTimerField(minutes, 59) * MS_MINUTE +
    clampTimerField(seconds, 59) * MS_SECOND
  )
}

export type EpochUnit = 'auto' | 's' | 'ms'
export type EpochResult = { ms: number; unit: 's' | 'ms'; date: Date }

const MAX_EPOCH_MS = 8.64e15
// 12+ digits is almost always milliseconds; 10 digits is seconds until the year 2286.
const EPOCH_MS_THRESHOLD = 1e11

export function parseEpoch(input: string, unit: EpochUnit = 'auto'): EpochResult | null {
  const text = input.trim()
  if (!NUMBER_RE.test(text)) return null
  const value = Number(text)
  if (!Number.isFinite(value)) return null
  const resolved: 's' | 'ms' = unit === 'auto' ? (Math.abs(value) >= EPOCH_MS_THRESHOLD ? 'ms' : 's') : unit
  const ms = resolved === 's' ? value * MS_SECOND : value
  if (!Number.isFinite(ms) || Math.abs(ms) > MAX_EPOCH_MS) return null
  return { ms, unit: resolved, date: new Date(ms) }
}

function formatDateParts(date: Date, utc: boolean): string {
  if (Number.isNaN(date.getTime())) return ''
  const year = utc ? date.getUTCFullYear() : date.getFullYear()
  const month = (utc ? date.getUTCMonth() : date.getMonth()) + 1
  const day = utc ? date.getUTCDate() : date.getDate()
  const hours = utc ? date.getUTCHours() : date.getHours()
  const minutes = utc ? date.getUTCMinutes() : date.getMinutes()
  const seconds = utc ? date.getUTCSeconds() : date.getSeconds()
  const millis = utc ? date.getUTCMilliseconds() : date.getMilliseconds()
  const y = year < 0 ? `-${pad(-year, 4)}` : pad(year, 4)
  return `${y}-${pad(month)}-${pad(day)} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(millis, 3)}`
}

export function formatLocalDateTime(date: Date): string {
  return formatDateParts(date, false)
}

export function formatUtcDateTime(date: Date): string {
  return formatDateParts(date, true)
}

export function formatTimezoneOffset(date: Date): string {
  if (Number.isNaN(date.getTime())) return ''
  const offset = -date.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  return `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

export function formatRelativeTime(targetMs: number, nowMs: number): string {
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) return ''
  const diff = targetMs - nowMs
  const abs = Math.abs(diff)
  if (abs < MS_SECOND) return 'just now'
  const total = Math.floor(abs / MS_SECOND)
  let span: string
  if (total < 60) {
    span = `${total}s`
  } else if (total < 3600) {
    const minutes = Math.floor(total / 60)
    const seconds = total % 60
    span = seconds ? `${minutes}m ${seconds}s` : `${minutes}m`
  } else if (total < 86400) {
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    span = minutes ? `${hours}h ${minutes}m` : `${hours}h`
  } else {
    const days = Math.floor(total / 86400)
    const hours = Math.floor((total % 86400) / 3600)
    span = hours ? `${days}d ${hours}h` : `${days}d`
  }
  return diff > 0 ? `in ${span}` : `${span} ago`
}

export type Stopwatch = {
  running: boolean
  accumulatedMs: number
  startedAt: number | null
}

export type Lap = { index: number; splitMs: number; totalMs: number }

export function createStopwatch(): Stopwatch {
  return { running: false, accumulatedMs: 0, startedAt: null }
}

export function stopwatchElapsed(sw: Stopwatch, now: number): number {
  if (!sw.running || sw.startedAt === null) return sw.accumulatedMs
  return sw.accumulatedMs + Math.max(0, now - sw.startedAt)
}

export function startStopwatch(sw: Stopwatch, now: number): Stopwatch {
  if (sw.running) return sw
  return { running: true, accumulatedMs: sw.accumulatedMs, startedAt: now }
}

export function pauseStopwatch(sw: Stopwatch, now: number): Stopwatch {
  if (!sw.running) return sw
  return { running: false, accumulatedMs: stopwatchElapsed(sw, now), startedAt: null }
}

// Laps are stored newest first, so laps[0] is the previous split boundary.
export function addLap(laps: Lap[], elapsedMs: number): Lap[] {
  const totalMs = clampMs(elapsedMs)
  const previousTotal = laps[0]?.totalMs ?? 0
  const lap: Lap = {
    index: laps.length + 1,
    splitMs: Math.max(0, totalMs - previousTotal),
    totalMs,
  }
  return [lap, ...laps]
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'done'

export type Timer = {
  status: TimerStatus
  durationMs: number
  accumulatedMs: number
  startedAt: number | null
}

export function createTimer(durationMs: number): Timer {
  return { status: 'idle', durationMs: clampMs(durationMs), accumulatedMs: 0, startedAt: null }
}

export function setTimerDuration(timer: Timer, durationMs: number): Timer {
  if (timer.status === 'running') return timer
  return createTimer(durationMs)
}

export function timerRemaining(timer: Timer, now: number): number {
  if (timer.status === 'done') return 0
  if (timer.status === 'running' && timer.startedAt !== null) {
    const elapsed = timer.accumulatedMs + Math.max(0, now - timer.startedAt)
    return Math.max(0, timer.durationMs - elapsed)
  }
  return Math.max(0, timer.durationMs - timer.accumulatedMs)
}

export function timerProgress(timer: Timer, now: number): number {
  if (timer.durationMs <= 0) return 1
  return clampFraction(1 - timerRemaining(timer, now) / timer.durationMs)
}

// Returns the same object while the timer is still counting so callers can detect completion by reference.
export function syncTimer(timer: Timer, now: number): Timer {
  if (timer.status !== 'running' || timerRemaining(timer, now) > 0) return timer
  return { status: 'done', durationMs: timer.durationMs, accumulatedMs: timer.durationMs, startedAt: null }
}

export function startTimer(timer: Timer, now: number): Timer {
  if (timer.status === 'running' || timer.durationMs <= 0) return timer
  const accumulatedMs = timer.status === 'done' ? 0 : timer.accumulatedMs
  return { status: 'running', durationMs: timer.durationMs, accumulatedMs, startedAt: now }
}

export function pauseTimer(timer: Timer, now: number): Timer {
  if (timer.status !== 'running' || timer.startedAt === null) return timer
  const elapsed = timer.accumulatedMs + Math.max(0, now - timer.startedAt)
  if (elapsed >= timer.durationMs) {
    return { status: 'done', durationMs: timer.durationMs, accumulatedMs: timer.durationMs, startedAt: null }
  }
  return { status: 'paused', durationMs: timer.durationMs, accumulatedMs: elapsed, startedAt: null }
}

// Header chip readout: compact MM:SS (or H:MM:SS) so it fits the narrow side panel.
export function formatClockChipTime(ms: number, mode: 'stopwatch' | 'timer'): string {
  const total = Math.floor(clampMs(ms))
  const totalSeconds = mode === 'timer' ? Math.ceil(total / MS_SECOND) : Math.floor(total / MS_SECOND)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

export type ClockChipInfo = {
  kind: 'timer' | 'stopwatch'
  state: TimerStatus
  text: string
  label: string
}

// Only the most urgent clock gets the single header slot: a running/finished timer,
// then a running stopwatch, then whichever is paused.
export function clockChipInfo(stopwatch: Stopwatch, timer: Timer, now: number): ClockChipInfo | null {
  const swElapsed = stopwatchElapsed(stopwatch, now)
  const timerActive = timer.status !== 'idle'
  const showTimer = timerActive && (timer.status !== 'paused' || !stopwatch.running)
  if (showTimer) {
    const remaining = timerRemaining(timer, now)
    const state = timer.status
    return {
      kind: 'timer',
      state,
      text: formatClockChipTime(remaining, 'timer'),
      label:
        state === 'done'
          ? "Timer finished. Open clock."
          : `Timer ${state === 'running' ? 'running' : 'paused'}, ${formatCountdown(remaining)} remaining. Open clock.`,
    }
  }
  if (stopwatch.running || swElapsed > 0) {
    const state: TimerStatus = stopwatch.running ? 'running' : 'paused'
    return {
      kind: 'stopwatch',
      state,
      text: formatClockChipTime(swElapsed, 'stopwatch'),
      label: `Stopwatch ${state === 'running' ? 'running' : 'paused'}, ${formatStopwatch(swElapsed)}. Open clock.`,
    }
  }
  return null
}

export type ClockSnapshot = {
  v: 1
  stopwatch: Stopwatch
  laps: Lap[]
  timer: Timer
  sound: boolean
}

// Wall-clock timestamps survive the side panel document being torn down; performance.now() would not.
export function clockSnapshot(stopwatch: Stopwatch, laps: readonly Lap[], timer: Timer, sound: boolean): ClockSnapshot {
  return {
    v: 1,
    stopwatch: {
      running: stopwatch.running,
      accumulatedMs: clampMs(stopwatch.accumulatedMs),
      startedAt: stopwatch.running ? stopwatch.startedAt : null,
    },
    laps: laps.map((lap) => ({ index: lap.index, splitMs: clampMs(lap.splitMs), totalMs: clampMs(lap.totalMs) })),
    timer: {
      status: timer.status,
      durationMs: clampMs(timer.durationMs),
      accumulatedMs: clampMs(timer.accumulatedMs),
      startedAt: timer.status === 'running' ? timer.startedAt : null,
    },
    sound: sound === true,
  }
}

const TIMER_STATUSES: readonly TimerStatus[] = ['idle', 'running', 'paused', 'done']

function validMs(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

// Stored values are validated field by field before they drive the UI.
export function parseClockSnapshot(raw: unknown): ClockSnapshot | null {
  if (typeof raw !== 'object' || raw === null) return null
  const record = raw as Record<string, unknown>
  if (record.v !== 1) return null
  const swRaw = record.stopwatch
  const timerRaw = record.timer
  if (typeof swRaw !== 'object' || swRaw === null || typeof timerRaw !== 'object' || timerRaw === null) return null
  const sw = swRaw as Record<string, unknown>
  const tm = timerRaw as Record<string, unknown>
  const swAccumulated = validMs(sw.accumulatedMs)
  const swStarted = validMs(sw.startedAt)
  if (swAccumulated === null) return null
  const swRunning = sw.running === true && swStarted !== null

  const status = tm.status
  if (typeof status !== 'string' || !TIMER_STATUSES.includes(status as TimerStatus)) return null
  const durationMs = validMs(tm.durationMs)
  const accumulatedMs = validMs(tm.accumulatedMs)
  const timerStarted = validMs(tm.startedAt)
  if (durationMs === null || accumulatedMs === null || durationMs > MAX_TIMER_MS) return null
  const timerStatus = status as TimerStatus
  const timerRunning = timerStatus === 'running' && timerStarted !== null
  const timer: Timer = {
    // A running timer without a start stamp cannot be trusted; keep it paused instead.
    status: timerStatus === 'running' ? (timerRunning ? 'running' : 'paused') : timerStatus,
    durationMs,
    accumulatedMs: Math.min(accumulatedMs, durationMs),
    startedAt: timerRunning ? timerStarted : null,
  }

  const laps: Lap[] = []
  if (Array.isArray(record.laps)) {
    for (const item of record.laps) {
      if (typeof item !== 'object' || item === null) continue
      const lap = item as Record<string, unknown>
      const splitMs = validMs(lap.splitMs)
      const totalMs = validMs(lap.totalMs)
      if (typeof lap.index !== 'number' || !Number.isInteger(lap.index) || lap.index <= 0 || splitMs === null || totalMs === null) continue
      laps.push({ index: lap.index, splitMs, totalMs })
    }
  }

  return {
    v: 1,
    stopwatch: { running: swRunning, accumulatedMs: swAccumulated, startedAt: swRunning ? swStarted : null },
    laps,
    timer,
    sound: record.sound !== false,
  }
}
