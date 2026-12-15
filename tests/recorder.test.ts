import assert from 'node:assert/strict'
import { CAPTURE_LIMITS, evenSize } from '../utils/recorder.ts'
import { isTabCaptureUnavailable, needsScreenPicker } from '../utils/video-start.ts'

assert.equal(evenSize(1920), 1920, 'even sizes stay untouched')
assert.equal(evenSize(1919), 1918, 'odd sizes round down for H.264')
assert.equal(evenSize(1), 2, 'tiny sizes keep a valid frame')
assert.equal(CAPTURE_LIMITS.maxFrameRate, 60, 'capture must ask for OBS-like 60fps')

assert.equal(needsScreenPicker(true, null), true, 'an explicit pick uses the screen picker')
assert.equal(needsScreenPicker(undefined, null), true, 'side-panel calls always use the screen picker')
assert.equal(needsScreenPicker(false, 7), false, 'page overlays keep silent tab capture')
assert.equal(needsScreenPicker(undefined, 7), false, 'overlay calls keep silent tab capture')
assert.equal(needsScreenPicker(true, 7), true, 'a pick request wins over the sender tab')

assert.equal(
  isTabCaptureUnavailable(
    new Error(
      'Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.',
    ),
  ),
  true,
  'missing activeTab invocation is classified as unavailable',
)
assert.equal(
  isTabCaptureUnavailable(new Error('Chrome pages cannot be captured.')),
  true,
  'protected browser pages are classified as unavailable',
)
assert.equal(
  isTabCaptureUnavailable(new Error('Cannot capture a tab with an attached debugger')),
  false,
  'unrelated capture failures stay errors',
)
