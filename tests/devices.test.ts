import assert from 'node:assert/strict'
import {
  DEVICE_PRESETS,
  captureCrop,
  customDevice,
  deviceScale,
  rotatePreset,
} from '../utils/devices.ts'

assert.equal(new Set(DEVICE_PRESETS.map((device) => device.id)).size, DEVICE_PRESETS.length)
assert.equal(DEVICE_PRESETS.length, 12)
for (const device of DEVICE_PRESETS) {
  assert.ok(device.width >= 200 && device.width <= 1200, `${device.name} width`)
  assert.ok(device.height > device.width, `${device.name} portrait`)
}

assert.deepEqual(rotatePreset({ id: 'a', name: 'A', width: 393, height: 852 }), {
  id: 'a',
  name: 'A',
  width: 852,
  height: 393,
})

const custom = customDevice('  My phone  ', 412.4, 915.6)
assert.ok(custom)
assert.equal(custom.name, 'My phone')
assert.equal(custom.width, 412)
assert.equal(custom.height, 916)
assert.ok(custom.custom)

assert.equal(customDevice('', 100, 800), null)
assert.equal(customDevice('', 9999, 800), null)
assert.equal(customDevice('', 400, 100), null)
assert.equal(customDevice('', 400, 800)?.name, '400 × 800')

// Capture crops are viewport fractions and never leave the captured image.
const round = (crop: {
  x: number
  y: number
  width: number
  height: number
}): Record<string, number> =>
  Object.fromEntries(
    Object.entries(crop).map(([key, value]) => [key, Number(value.toFixed(6))]),
  )

assert.deepEqual(
  round(
    captureCrop({ left: 100, top: 50, right: 500, bottom: 850 }, { width: 1000, height: 1000 }),
  ),
  { x: 0.1, y: 0.05, width: 0.4, height: 0.8 },
)
assert.deepEqual(
  round(
    captureCrop({ left: -40, top: -10, right: 1200, bottom: 1100 }, { width: 1000, height: 1000 }),
  ),
  { x: 0, y: 0, width: 1, height: 1 },
)
assert.deepEqual(
  round(
    captureCrop({ left: 300, top: 300, right: 100, bottom: 100 }, { width: 1000, height: 1000 }),
  ),
  { x: 0.3, y: 0.3, width: 0, height: 0 },
)
assert.deepEqual(
  captureCrop({ left: 10, top: 10, right: 20, bottom: 20 }, { width: 0, height: 0 }),
  { x: 0, y: 0, width: 0, height: 0 },
)

// Fits the larger dimension first and never upscales past 1:1.
assert.ok(Math.abs(deviceScale(393, 852, 240, 900) - 240 / 393) < 1e-9)
assert.equal(deviceScale(393, 852, 1200, 1200), 1)
assert.equal(deviceScale(393, 852, 0, 0), 0.2)

console.log('devices.test: ok')
