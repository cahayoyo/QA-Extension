import assert from 'node:assert/strict'
import {
  SHOT_IMAGE_MAX_BYTES,
  SHOT_LAYOUT_BACKGROUND,
  SHOT_LAYOUT_GAP,
  SHOT_LAYOUT_PADDING,
  SHOT_PLACEMENT_MIN_SIZE,
  clampPlacement,
  cornerPoint,
  imageDimensionError,
  imageFileError,
  imageTypeLabel,
  pngFilename,
  resizePlacement,
  shotLayout,
} from '../utils/shot-edit.ts'

assert.equal(pngFilename('photo.jpg'), 'photo.png')
assert.equal(pngFilename('  My Photo.JPEG  '), 'My Photo.png')
assert.equal(pngFilename('folder\\pic.webp'), 'pic.png')
assert.equal(pngFilename('../../evil.png'), 'evil.png')
assert.equal(pngFilename('.env'), 'image.png')
assert.equal(pngFilename(''), 'image.png')
assert.equal(pngFilename('bad:name?.jpg'), 'bad-name-.png')

assert.equal(imageTypeLabel('data:image/jpeg;base64,abc'), 'JPEG')
assert.equal(imageTypeLabel('data:image/png;base64,abc'), 'PNG')
assert.equal(imageTypeLabel('data:image/webp;base64,abc'), 'WEBP')
assert.equal(imageTypeLabel('data:image/svg+xml;charset=utf-8,abc'), 'SVG')

assert.equal(imageFileError('image/png', 1024), '')
assert.equal(imageFileError('IMAGE/JPEG', SHOT_IMAGE_MAX_BYTES), '')
assert.equal(imageFileError('image/svg+xml', 1024), 'Choose a PNG, JPG, WebP, or GIF image.')
assert.equal(imageFileError('image/png', 0), 'Choose a PNG, JPG, WebP, or GIF image.')
assert.equal(imageFileError('image/png', SHOT_IMAGE_MAX_BYTES + 1), 'Image must be 10 MB or smaller.')

assert.equal(imageDimensionError(1300, 1276), '')
assert.equal(imageDimensionError(16384, 100), '')
assert.equal(imageDimensionError(0, 100), 'The image could not be loaded.')
assert.equal(imageDimensionError(16385, 100), 'Image is too large to edit.')
assert.equal(imageDimensionError(8000, 8000), 'Image is too large to edit.')

const empty = shotLayout([])
assert.equal(empty.width, 0)
assert.equal(empty.placements.length, 0)

const single = shotLayout([{ width: 800, height: 600 }])
assert.deepEqual(
  { width: single.width, height: single.height, background: single.background, gap: single.gap },
  { width: 800, height: 600, background: null, gap: 0 },
)
assert.deepEqual(single.placements, [{ x: 0, y: 0, width: 800, height: 600 }])

const pair = shotLayout([
  { width: 100, height: 80 },
  { width: 100, height: 80 },
])
assert.equal(pair.columns, 2)
assert.equal(pair.width, 100 * 2 + SHOT_LAYOUT_GAP + SHOT_LAYOUT_PADDING * 2)
assert.equal(pair.height, 80 + SHOT_LAYOUT_PADDING * 2)
assert.equal(pair.background, SHOT_LAYOUT_BACKGROUND)
assert.deepEqual(pair.placements, [
  { x: 16, y: 16, width: 100, height: 80 },
  { x: 132, y: 16, width: 100, height: 80 },
])

const triple = shotLayout([
  { width: 100, height: 100 },
  { width: 100, height: 100 },
  { width: 100, height: 100 },
])
assert.equal(triple.columns, 2)
assert.equal(triple.width, 248)
assert.equal(triple.height, 248)
assert.deepEqual(triple.placements[2], { x: 74, y: 132, width: 100, height: 100 })

const mixed = shotLayout([
  { width: 200, height: 100 },
  { width: 100, height: 200 },
])
assert.equal(mixed.width, 200 * 2 + SHOT_LAYOUT_GAP + SHOT_LAYOUT_PADDING * 2)
assert.equal(mixed.height, 200 + SHOT_LAYOUT_PADDING * 2)
assert.deepEqual(mixed.placements, [
  { x: 16, y: 66, width: 200, height: 100 },
  { x: 282, y: 16, width: 100, height: 200 },
])

const five = shotLayout(
  Array.from({ length: 5 }, () => ({ width: 50, height: 50 })),
)
assert.equal(five.columns, 3)
assert.equal(five.width, 50 * 3 + SHOT_LAYOUT_GAP * 2 + SHOT_LAYOUT_PADDING * 2)
assert.equal(five.height, 50 * 2 + SHOT_LAYOUT_GAP + SHOT_LAYOUT_PADDING * 2)
assert.equal(five.placements[3]?.x, 16 + 33)
assert.equal(five.placements[4]?.x, 16 + 33 + 50 + SHOT_LAYOUT_GAP)

const photo = { x: 16, y: 16, width: 100, height: 80 }
const frame = { width: 300, height: 200 }
assert.deepEqual(clampPlacement(photo, 50, 40, frame), { x: 50, y: 40 })
assert.deepEqual(clampPlacement(photo, -20, -30, frame), { x: 0, y: 0 })
assert.deepEqual(clampPlacement(photo, 500, 500, frame), { x: 200, y: 120 })
assert.deepEqual(clampPlacement({ x: 0, y: 0, width: 300, height: 200 }, 40, 40, frame), {
  x: 0,
  y: 0,
})

function nearPlacement(
  actual: { x: number; y: number; width: number; height: number },
  expected: { x: number; y: number; width: number; height: number },
): void {
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    assert.ok(
      Math.abs(actual[key] - expected[key]) < 1e-6,
      `${key}: expected ${expected[key]}, got ${actual[key]}`,
    )
  }
}

const resizeStart = { x: 100, y: 100, width: 100, height: 50 }
const resizeFrame = { width: 400, height: 300 }
assert.deepEqual(cornerPoint(resizeStart, 'nw'), { x: 100, y: 100 })
assert.deepEqual(cornerPoint(resizeStart, 'ne'), { x: 200, y: 100 })
assert.deepEqual(cornerPoint(resizeStart, 'sw'), { x: 100, y: 150 })
assert.deepEqual(cornerPoint(resizeStart, 'se'), { x: 200, y: 150 })

// Each corner keeps the opposite corner anchored and preserves aspect ratio.
assert.deepEqual(resizePlacement(resizeStart, 'se', 50, 25, resizeFrame), {
  x: 100,
  y: 100,
  width: 150,
  height: 75,
})
assert.deepEqual(resizePlacement(resizeStart, 'nw', -50, -25, resizeFrame), {
  x: 50,
  y: 75,
  width: 150,
  height: 75,
})
assert.deepEqual(resizePlacement(resizeStart, 'ne', 50, -25, resizeFrame), {
  x: 100,
  y: 75,
  width: 150,
  height: 75,
})
assert.deepEqual(resizePlacement(resizeStart, 'sw', -50, 25, resizeFrame), {
  x: 50,
  y: 100,
  width: 150,
  height: 75,
})

// Arbitrary corner drags keep the aspect ratio.
const diagonal = resizePlacement(resizeStart, 'se', 37, 4, resizeFrame)
assert.ok(Math.abs(diagonal.width / diagonal.height - 2) < 1e-9)
assert.ok(Math.abs(diagonal.x - resizeStart.x) < 1e-9)
assert.ok(Math.abs(diagonal.y - resizeStart.y) < 1e-9)

// Enlarging is clamped to the frame while the anchored corner stays put.
const clampedSe = resizePlacement(
  { x: 200, y: 100, width: 100, height: 50 },
  'se',
  500,
  500,
  resizeFrame,
)
nearPlacement(clampedSe, { x: 200, y: 100, width: 200, height: 100 })
const clampedNw = resizePlacement(resizeStart, 'nw', -500, -500, resizeFrame)
nearPlacement(clampedNw, { x: 0, y: 50, width: 200, height: 100 })
assert.ok(clampedSe.x + clampedSe.width <= resizeFrame.width + 1e-9)
assert.ok(clampedSe.y + clampedSe.height <= resizeFrame.height + 1e-9)
assert.ok(clampedNw.x >= -1e-9 && clampedNw.y >= -1e-9)

// Shrinking enforces the minimum edge size.
const minSe = resizePlacement(resizeStart, 'se', -500, -500, resizeFrame)
nearPlacement(minSe, { x: 100, y: 100, width: 64, height: 32 })
assert.equal(Math.min(minSe.width, minSe.height), SHOT_PLACEMENT_MIN_SIZE)
const tiny = { x: 10, y: 10, width: 20, height: 20 }
const tinyMin = resizePlacement(tiny, 'se', -500, -500, resizeFrame)
nearPlacement(tinyMin, tiny)
const tinyGrow = resizePlacement(tiny, 'se', 20, 20, resizeFrame)
nearPlacement(tinyGrow, { x: 10, y: 10, width: 40, height: 40 })

console.log('shot-edit.test: ok')
