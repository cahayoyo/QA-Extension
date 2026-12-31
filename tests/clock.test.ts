import assert from 'node:assert/strict'
import {
  CLOCK_RING_CIRCUMFERENCE,
  MAX_TIMER_MS,
  addLap,
  clampFraction,
  clampTimerField,
  clockChipInfo,
  clockSnapshot,
  createStopwatch,
  createTimer,
  durationToMs,
  formatClockChipTime,
  formatCountdown,
  formatHms,
  formatHumanDuration,
  formatLocalDateTime,
  formatRelativeTime,
  formatStopwatch,
  formatTimezoneOffset,
  formatUtcDateTime,
  parseClockSnapshot,
  parseEpoch,
  pauseStopwatch,
  pauseTimer,
  ringDashOffset,
  setTimerDuration,
  startStopwatch,
  startTimer,
  stopwatchElapsed,
  stopwatchSweep,
  syncTimer,
  timerMsFromFields,
  timerProgress,
  timerRemaining,
} from '../entrypoints/sidepanel/clock.ts'

// Stopwatch display: HH:MM:SS.mmm, floored, never negative.
assert.equal(formatStopwatch(0), '00:00:00.000')
assert.equal(formatStopwatch(1234), '00:00:01.234')
assert.equal(formatStopwatch(999.9), '00:00:00.999')
assert.equal(formatStopwatch(3_661_001), '01:01:01.001')
assert.equal(formatStopwatch(36_000_000), '10:00:00.000')
assert.equal(formatStopwatch(-500), '00:00:00.000')
assert.equal(formatStopwatch(Number.NaN), '00:00:00.000')

// HH:MM:SS duration and countdown formatting.
assert.equal(formatHms(90_000), '00:01:30')
assert.equal(formatHms(999), '00:00:00')
assert.equal(formatHms(3_599_999), '00:59:59')
assert.equal(formatHms(36_000_000), '10:00:00')
assert.equal(formatCountdown(0), '00:00:00')
assert.equal(formatCountdown(1), '00:00:01')
assert.equal(formatCountdown(1000), '00:00:01')
assert.equal(formatCountdown(1001), '00:00:02')
assert.equal(formatCountdown(299_000), '00:04:59')
assert.equal(formatCountdown(300_000), '00:05:00')

assert.equal(formatHumanDuration(0), '0 ms')
assert.equal(formatHumanDuration(999), '999 ms')
assert.equal(formatHumanDuration(1000), '1s')
assert.equal(formatHumanDuration(90_000), '1m 30s')
assert.equal(formatHumanDuration(125_000), '2m 5s')
assert.equal(formatHumanDuration(3_600_000), '1h')
assert.equal(formatHumanDuration(3_660_000), '1h 1m')
assert.equal(formatHumanDuration(90_061_000), '1d 1h 1m 1s')

// Duration form input parsing.
assert.equal(durationToMs('90000', 'ms'), 90_000)
assert.equal(durationToMs('90', 's'), 90_000)
assert.equal(durationToMs('1.5', 'min'), 90_000)
assert.equal(durationToMs('2', 'h'), 7_200_000)
assert.equal(durationToMs(' 0 ', 's'), 0)
assert.equal(durationToMs('', 's'), null)
assert.equal(durationToMs('abc', 's'), null)
assert.equal(durationToMs('-5', 's'), null)
assert.equal(durationToMs('1e3', 's'), null)
assert.equal(durationToMs('10000', 'h'), null)

// Epoch parsing and date formatting.
const epochSeconds = parseEpoch('1767225600', 'auto')
assert.ok(epochSeconds)
assert.equal(epochSeconds.unit, 's')
assert.equal(epochSeconds.ms, 1_767_225_600_000)
assert.equal(epochSeconds.date.toISOString(), '2026-01-01T00:00:00.000Z')

const epochMillis = parseEpoch('1767225600123', 'auto')
assert.ok(epochMillis)
assert.equal(epochMillis.unit, 'ms')
assert.equal(epochMillis.ms, 1_767_225_600_123)
assert.equal(epochMillis.date.toISOString(), '2026-01-01T00:00:00.123Z')

const epochFraction = parseEpoch('1767225600.5', 's')
assert.ok(epochFraction)
assert.equal(epochFraction.ms, 1_767_225_600_500)

const epochExplicit = parseEpoch('1767225600', 'ms')
assert.ok(epochExplicit)
assert.equal(epochExplicit.ms, 1_767_225_600)
assert.equal(epochExplicit.date.toISOString(), '1970-01-21T10:53:45.600Z')

assert.equal(parseEpoch('', 'auto'), null)
assert.equal(parseEpoch('abc', 'auto'), null)
assert.equal(parseEpoch('1e12', 'auto'), null)
assert.equal(parseEpoch('9999999999999999', 'auto'), null)

const localDate = new Date(2026, 0, 2, 3, 4, 5, 6)
assert.equal(formatLocalDateTime(localDate), '2026-01-02 03:04:05.006')
assert.equal(formatLocalDateTime(new Date(Number.NaN)), '')
assert.equal(formatUtcDateTime(new Date(Date.UTC(2026, 0, 2, 3, 4, 5, 6))), '2026-01-02 03:04:05.006')
assert.equal(formatUtcDateTime(new Date(Number.NaN)), '')

const offsetMinutes = -localDate.getTimezoneOffset()
const offsetSign = offsetMinutes >= 0 ? '+' : '-'
const offsetAbs = Math.abs(offsetMinutes)
const expectedOffset = `UTC${offsetSign}${String(Math.floor(offsetAbs / 60)).padStart(2, '0')}:${String(offsetAbs % 60).padStart(2, '0')}`
assert.equal(formatTimezoneOffset(localDate), expectedOffset)
assert.equal(formatTimezoneOffset(new Date(Number.NaN)), '')

assert.equal(formatRelativeTime(1_000_000, 1_000_000), 'just now')
assert.equal(formatRelativeTime(1_000_500, 1_000_000), 'just now')
assert.equal(formatRelativeTime(998_500, 1_000_000), '1s ago')
assert.equal(formatRelativeTime(1_045_000, 1_000_000), 'in 45s')
assert.equal(formatRelativeTime(1_090_000, 1_000_000), 'in 1m 30s')
assert.equal(formatRelativeTime(1_120_000, 1_000_000), 'in 2m')
assert.equal(formatRelativeTime(-2_660_000, 1_000_000), '1h 1m ago')
assert.equal(formatRelativeTime(91_000_000, 1_000_000), 'in 1d 1h')
assert.equal(formatRelativeTime(Number.NaN, 1_000_000), '')

// Ring helpers.
assert.equal(clampFraction(-1), 0)
assert.equal(clampFraction(2), 1)
assert.equal(clampFraction(Number.NaN), 0)
assert.equal(clampFraction(0.25), 0.25)
assert.equal(ringDashOffset(0), CLOCK_RING_CIRCUMFERENCE)
assert.equal(ringDashOffset(1), 0)
assert.equal(ringDashOffset(0.5), CLOCK_RING_CIRCUMFERENCE / 2)
assert.equal(stopwatchSweep(15_000), 0.25)
assert.equal(stopwatchSweep(60_000), 0)
assert.ok(Math.abs(stopwatchSweep(75_500) - 15_500 / 60_000) < 1e-12)

// Stopwatch: elapsed time derives from timestamps, not interval ticks.
let sw = createStopwatch()
assert.equal(stopwatchElapsed(sw, 10_000), 0)
sw = startStopwatch(sw, 100)
assert.equal(sw.running, true)
assert.equal(stopwatchElapsed(sw, 350), 250)
// A huge gap between reads (throttled tab) still reports the true elapsed time.
assert.equal(stopwatchElapsed(sw, 60_100), 60_000)
assert.equal(startStopwatch(sw, 999), sw)
sw = pauseStopwatch(sw, 400)
assert.equal(sw.running, false)
assert.equal(sw.startedAt, null)
assert.equal(stopwatchElapsed(sw, 999_999), 300)
assert.equal(pauseStopwatch(sw, 1_000), sw)
sw = startStopwatch(sw, 5_000)
assert.equal(stopwatchElapsed(sw, 5_200), 500)

// Laps keep newest first with split = total - previous total.
let laps = addLap([], 1_000)
assert.deepEqual(laps, [{ index: 1, splitMs: 1_000, totalMs: 1_000 }])
const afterFirst = laps
laps = addLap(laps, 2_500)
laps = addLap(laps, 4_000)
assert.equal(afterFirst.length, 1)
assert.deepEqual(laps, [
  { index: 3, splitMs: 1_500, totalMs: 4_000 },
  { index: 2, splitMs: 1_500, totalMs: 2_500 },
  { index: 1, splitMs: 1_000, totalMs: 1_000 },
])
assert.deepEqual(addLap(laps, 3_000)[0], { index: 4, splitMs: 0, totalMs: 3_000 })

// Timer fields.
assert.equal(MAX_TIMER_MS, 359_999_000)
assert.equal(timerMsFromFields('1', '2', '3'), 3_723_000)
assert.equal(timerMsFromFields('', '', ''), 0)
assert.equal(timerMsFromFields('-1', 'abc', '5.9'), 5_000)
assert.equal(timerMsFromFields('100', '70', '70'), MAX_TIMER_MS)
assert.equal(clampTimerField('7.8', 59), 7)
assert.equal(clampTimerField(0, 59), 0)

// Timer lifecycle: idle -> running -> paused -> running -> done -> restart.
let timer = createTimer(3_000)
assert.equal(timer.status, 'idle')
assert.equal(timerRemaining(timer, 50_000), 3_000)
assert.equal(timerProgress(timer, 50_000), 0)
const zeroTimer = createTimer(0)
assert.equal(startTimer(zeroTimer, 0), zeroTimer)
assert.equal(startTimer(zeroTimer, 0).status, 'idle')
assert.equal(pauseTimer(timer, 10), timer)

timer = startTimer(timer, 100)
assert.equal(timer.status, 'running')
assert.equal(timerRemaining(timer, 1_100), 2_000)
assert.ok(Math.abs(timerProgress(timer, 1_100) - 1 / 3) < 1e-12)
assert.equal(startTimer(timer, 500), timer)
assert.equal(setTimerDuration(timer, 9_000), timer)
assert.equal(syncTimer(timer, 3_099), timer)
// Throttled tick far past zero still resolves to exactly zero remaining.
assert.equal(timerRemaining(timer, 50_000), 0)
assert.equal(timerProgress(timer, 50_000), 1)

timer = pauseTimer(timer, 1_100)
assert.equal(timer.status, 'paused')
assert.equal(timer.accumulatedMs, 1_000)
assert.equal(timerRemaining(timer, 99_999), 2_000)
timer = startTimer(timer, 5_000)
assert.equal(timerRemaining(timer, 6_000), 1_000)
timer = syncTimer(timer, 6_999)
assert.equal(timer.status, 'running')
timer = syncTimer(timer, 7_000)
assert.equal(timer.status, 'done')
assert.equal(timerRemaining(timer, 7_000), 0)
assert.equal(timerProgress(timer, 7_000), 1)
assert.equal(syncTimer(timer, 8_000), timer)

// Restarting from done runs the full duration again.
timer = startTimer(timer, 8_000)
assert.equal(timer.status, 'running')
assert.equal(timer.accumulatedMs, 0)
assert.equal(timerRemaining(timer, 8_000), 3_000)

// Pausing exactly at (or after) zero completes the timer.
const finishing = startTimer(createTimer(1_000), 0)
assert.equal(pauseTimer(finishing, 1_500).status, 'done')

// Changing duration only works while not running; paused resets to idle.
const paused = pauseTimer(startTimer(createTimer(5_000), 0), 1_000)
const resized = setTimerDuration(paused, 10_000)
assert.equal(resized.status, 'idle')
assert.equal(resized.durationMs, 10_000)
assert.equal(timerRemaining(resized, 0), 10_000)

// Header chip: stopwatch floors, timer rounds up, hours appear only once needed.
assert.equal(formatClockChipTime(0, 'stopwatch'), '00:00')
assert.equal(formatClockChipTime(61_900, 'stopwatch'), '01:01')
assert.equal(formatClockChipTime(61_100, 'timer'), '01:02')
assert.equal(formatClockChipTime(3_661_000, 'stopwatch'), '1:01:01')
assert.equal(formatClockChipTime(3_661_000, 'timer'), '1:01:01')
assert.equal(formatClockChipTime(-5, 'stopwatch'), '00:00')
assert.equal(formatClockChipTime(Number.NaN, 'timer'), '00:00')

// Chip visibility and priority: running/finished timer, then running stopwatch, then paused clocks.
const idleSw = createStopwatch()
const idleTimer = createTimer(5_000)
assert.equal(clockChipInfo(idleSw, idleTimer, 1_000), null)
assert.equal(clockChipInfo(createStopwatch(), createTimer(0), 1_000), null)

const swRunning = startStopwatch(createStopwatch(), 1_000)
let chip = clockChipInfo(swRunning, idleTimer, 61_000)
assert.equal(chip?.kind, 'stopwatch')
assert.equal(chip?.state, 'running')
assert.equal(chip?.text, '01:00')
assert.match(chip?.label ?? '', /^Stopwatch running/)

const swPaused = pauseStopwatch(swRunning, 61_000)
chip = clockChipInfo(swPaused, idleTimer, 200_000)
assert.equal(chip?.state, 'paused')
assert.equal(chip?.text, '01:00')

const timerRunning = startTimer(createTimer(5_000), 0)
chip = clockChipInfo(idleSw, timerRunning, 1_000)
assert.equal(chip?.kind, 'timer')
assert.equal(chip?.state, 'running')
assert.equal(chip?.text, '00:04')
assert.match(chip?.label ?? '', /00:00:04 remaining/)

// A running timer outranks a running stopwatch; a paused timer does not.
chip = clockChipInfo(swRunning, timerRunning, 1_000)
assert.equal(chip?.kind, 'timer')
const timerPaused = pauseTimer(timerRunning, 1_000)
chip = clockChipInfo(swRunning, timerPaused, 2_000)
assert.equal(chip?.kind, 'stopwatch')
chip = clockChipInfo(swPaused, timerPaused, 2_000)
assert.equal(chip?.kind, 'timer')
assert.equal(chip?.state, 'paused')
assert.equal(chip?.text, '00:04')

const timerDone = syncTimer(startTimer(createTimer(5_000), 0), 6_000)
chip = clockChipInfo(idleSw, timerDone, 7_000)
assert.equal(chip?.state, 'done')
assert.equal(chip?.text, '00:00')
assert.equal(chip?.label, 'Timer finished. Open clock.')

// Persisted snapshot round-trips through JSON and keeps wall-clock timestamps.
const snapSw = pauseStopwatch(startStopwatch(createStopwatch(), 10_000), 12_500)
const snapLaps = addLap(addLap([], 2_000), 5_000)
const snapTimer = startTimer(createTimer(60_000), 20_000)
const snapshot = clockSnapshot(snapSw, snapLaps, snapTimer, false)
const restored = parseClockSnapshot(JSON.parse(JSON.stringify(snapshot)))
assert.deepEqual(restored, snapshot)
assert.equal(restored?.stopwatch.accumulatedMs, 2_500)
assert.equal(restored?.timer.startedAt, 20_000)
assert.equal(restored?.sound, false)
assert.equal(restored?.laps.length, 2)

// Sound defaults on when missing; malformed snapshots are rejected or repaired field by field.
const raw = JSON.parse(JSON.stringify(snapshot))
delete raw.sound
assert.equal(parseClockSnapshot(raw)?.sound, true)
assert.equal(parseClockSnapshot(null), null)
assert.equal(parseClockSnapshot('nope'), null)
assert.equal(parseClockSnapshot({ ...snapshot, v: 2 }), null)
assert.equal(parseClockSnapshot({ ...snapshot, timer: { ...snapshot.timer, status: 'weird' } }), null)
assert.equal(parseClockSnapshot({ ...snapshot, timer: { ...snapshot.timer, durationMs: MAX_TIMER_MS + 1 } }), null)
assert.equal(parseClockSnapshot({ ...snapshot, stopwatch: { running: false, accumulatedMs: 'x', startedAt: null } }), null)

const noStartSw = parseClockSnapshot({ ...snapshot, stopwatch: { running: true, accumulatedMs: 0, startedAt: null } })
assert.equal(noStartSw?.stopwatch.running, false)
assert.equal(noStartSw?.stopwatch.startedAt, null)
const noStart = parseClockSnapshot({ ...snapshot, timer: { status: 'running', durationMs: 5_000, accumulatedMs: 1_000, startedAt: null } })
assert.equal(noStart?.timer.status, 'paused')
assert.equal(noStart?.timer.startedAt, null)
const badLaps = parseClockSnapshot({ ...snapshot, laps: [{ index: 0, splitMs: 1, totalMs: 1 }, { index: 2, splitMs: 10, totalMs: 20 }, 'junk'] })
assert.deepEqual(badLaps?.laps, [{ index: 2, splitMs: 10, totalMs: 20 }])

console.log('clock.test: ok')
