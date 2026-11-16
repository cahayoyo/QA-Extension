import assert from 'node:assert/strict'
import { CAPTURE_LIMITS, evenSize } from '../utils/recorder.ts'

assert.equal(evenSize(1920), 1920, 'even sizes stay untouched')
assert.equal(evenSize(1919), 1918, 'odd sizes round down for H.264')
assert.equal(evenSize(1), 2, 'tiny sizes keep a valid frame')
assert.equal(CAPTURE_LIMITS.maxFrameRate, 60, 'capture must ask for OBS-like 60fps')
