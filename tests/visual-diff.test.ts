import assert from 'node:assert/strict'
import {
  DIFF_MAX_PIXELS,
  DIFF_THRESHOLD_DEFAULT,
  DIFF_THRESHOLD_MAX,
  DIFF_THRESHOLD_MIN,
  buildDiffMarkdown,
  compareRgba,
  diffScale,
  diffSummary,
  findDiffRegions,
  formatCountId,
  formatDateTimeId,
  formatPercentId,
  verdictLabel,
} from '../utils/visual-diff.ts'
import type { DiffSummary } from '../utils/visual-diff.ts'

type Rgba = [number, number, number, number]

function solid(width: number, height: number, rgba: Rgba = [255, 255, 255, 255]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0]
    data[i + 1] = rgba[1]
    data[i + 2] = rgba[2]
    data[i + 3] = rgba[3]
  }
  return data
}

function setPixel(data: Uint8ClampedArray, width: number, x: number, y: number, rgba: Rgba): void {
  const p = (y * width + x) * 4
  data[p] = rgba[0]
  data[p + 1] = rgba[1]
  data[p + 2] = rgba[2]
  data[p + 3] = rgba[3]
}

function fillRect(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  w: number,
  h: number,
  rgba: Rgba,
): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(data, width, xx, yy, rgba)
  }
}

const CHANGED: Rgba = [255, 0, 0, 255]
const BASE: Rgba = [255, 255, 255, 255]

// Constants match the product spec.
assert.equal(DIFF_THRESHOLD_DEFAULT, 12)
assert.equal(DIFF_THRESHOLD_MIN, 0)
assert.equal(DIFF_THRESHOLD_MAX, 32)
assert.equal(DIFF_MAX_PIXELS, 8_000_000)

// Identical images: zero changed pixels, 100% match, IDENTIK.
{
  const a = solid(8, 8)
  const b = solid(8, 8)
  const { mask, changedPixels } = compareRgba(a, b, 8, 8, DIFF_THRESHOLD_DEFAULT)
  assert.equal(changedPixels, 0)
  assert.equal(mask.length, 64)
  assert.ok(mask.every((value) => value === 0))
  const summary = diffSummary({ a, b, width: 8, height: 8 })
  assert.equal(summary.verdict, 'IDENTIK')
  assert.equal(summary.matchRatio, 1)
  assert.equal(summary.changedRatio, 0)
  assert.equal(summary.changedPixels, 0)
  assert.equal(summary.totalPixels, 64)
  assert.equal(summary.threshold, 12)
  assert.deepEqual(summary.regions, [])
}

// Threshold boundary: changed only when max channel delta is strictly greater.
{
  const a = solid(2, 2, [100, 100, 100, 255])
  const b = solid(2, 2, [100, 100, 100, 255])
  setPixel(b, 2, 1, 1, [112, 100, 100, 255]) // delta 12: not > 12
  assert.equal(compareRgba(a, b, 2, 2, 12).changedPixels, 0)
  assert.equal(compareRgba(a, b, 2, 2, 11).changedPixels, 1)
  assert.equal(compareRgba(a, b, 2, 2, DIFF_THRESHOLD_DEFAULT).changedPixels, 0)
  assert.equal(compareRgba(a, b, 2, 2, 0).changedPixels, 1)

  setPixel(b, 2, 1, 1, [113, 100, 100, 255]) // delta 13: > 12
  const above = compareRgba(a, b, 2, 2, 12)
  assert.equal(above.changedPixels, 1)
  assert.equal(above.mask[3], 1)
  assert.equal(above.mask[0], 0)
  assert.equal(compareRgba(a, b, 2, 2, 13).changedPixels, 0)
  assert.equal(compareRgba(a, b, 2, 2, 32).changedPixels, 0)

  // Negative deltas count by absolute value, and every channel is checked.
  setPixel(b, 2, 1, 1, [100, 100, 100, 255])
  setPixel(b, 2, 0, 0, [68, 100, 100, 255]) // delta 32: not > 32
  assert.equal(compareRgba(a, b, 2, 2, 32).changedPixels, 0)
  setPixel(b, 2, 0, 0, [67, 100, 100, 255]) // delta 33: > 32
  assert.equal(compareRgba(a, b, 2, 2, 32).changedPixels, 1)
  setPixel(b, 2, 0, 0, [100, 40, 100, 255]) // green delta 60
  assert.equal(compareRgba(a, b, 2, 2, 12).changedPixels, 1)
  assert.equal(compareRgba(a, b, 2, 2, 60).changedPixels, 0)
}

// Alpha channel participates in the diff.
{
  const a = solid(3, 1, [20, 30, 40, 255])
  const b = solid(3, 1, [20, 30, 40, 255])
  setPixel(b, 3, 1, 0, [20, 30, 40, 200]) // alpha delta 55
  assert.equal(compareRgba(a, b, 3, 1, 54).changedPixels, 1)
  assert.equal(compareRgba(a, b, 3, 1, 55).changedPixels, 0)
  const summary = diffSummary({ a, b, width: 3, height: 1, threshold: 54 })
  assert.equal(summary.verdict, 'BERBEDA')
  assert.equal(summary.changedPixels, 1)
}

// Two separate blocks: two regions, sorted by pixel count, exact bounding boxes.
{
  const w = 200
  const h = 200
  const a = solid(w, h, BASE)
  const b = solid(w, h, BASE)
  fillRect(b, w, 10, 20, 6, 4, CHANGED) // 24 px
  fillRect(b, w, 100, 120, 8, 8, CHANGED) // 64 px
  const summary = diffSummary({ a, b, width: w, height: h })
  assert.equal(summary.verdict, 'BERBEDA')
  assert.equal(summary.changedPixels, 88)
  assert.equal(summary.regions.length, 2)
  assert.deepEqual(summary.regions[0], { x: 100, y: 120, width: 8, height: 8, changedPixels: 64 })
  assert.deepEqual(summary.regions[1], { x: 10, y: 20, width: 6, height: 4, changedPixels: 24 })
}

// Adjacent tiles merge into one region; non-adjacent tiles stay separate.
{
  const w = 300
  const h = 100
  const a = solid(w, h, BASE)
  const b = solid(w, h, BASE)
  // Block across tile columns 0/1 plus a block in tile column 1: one cluster.
  fillRect(b, w, 12, 4, 8, 4, CHANGED) // 32 px, touches tile col 0 and 1
  fillRect(b, w, 24, 4, 4, 4, CHANGED) // 16 px, tile col 1
  // Diagonal neighbours across tile rows merge too (tile 1,0 and tile 1,1).
  fillRect(b, w, 20, 12, 4, 4, CHANGED) // 16 px, tile row 0
  fillRect(b, w, 36, 20, 4, 4, CHANGED) // 16 px, tile (2,1) diagonal to tile (1,0)
  const regions = findDiffRegions(compareRgba(a, b, w, h, 12).mask, w, h)
  assert.equal(regions.length, 1)
  assert.deepEqual(regions[0], { x: 12, y: 4, width: 28, height: 20, changedPixels: 80 })

  const c = solid(w, h, BASE)
  fillRect(c, w, 0, 0, 4, 4, CHANGED) // tile (0,0)
  fillRect(c, w, 40, 0, 4, 4, CHANGED) // tile (2,0): gap of one tile column
  const separate = findDiffRegions(compareRgba(a, c, w, h, 12).mask, w, h)
  assert.equal(separate.length, 2)
  assert.deepEqual(separate[0], { x: 0, y: 0, width: 4, height: 4, changedPixels: 16 })
  assert.deepEqual(separate[1], { x: 40, y: 0, width: 4, height: 4, changedPixels: 16 })
}

// Tiny regions below 0.02% of the image are dropped, exact boundary kept.
{
  const w = 500
  const h = 500 // 250.000 px -> 0.02% = 50 px
  const a = solid(w, h, BASE)
  const b = solid(w, h, BASE)
  fillRect(b, w, 10, 10, 5, 5, CHANGED) // 25 px: filtered
  fillRect(b, w, 200, 200, 10, 5, CHANGED) // 50 px: kept (exact boundary)
  const summary = diffSummary({ a, b, width: w, height: h })
  assert.equal(summary.changedPixels, 75)
  assert.equal(summary.regions.length, 1)
  assert.deepEqual(summary.regions[0], { x: 200, y: 200, width: 10, height: 5, changedPixels: 50 })

  const c = solid(w, h, BASE)
  fillRect(c, w, 10, 10, 7, 7, CHANGED) // 49 px: filtered
  assert.equal(findDiffRegions(compareRgba(a, c, w, h, 12).mask, w, h).length, 0)
}

// Top 5 regions sorted by changed pixels, ties by y then x.
{
  const w = 400
  const h = 400 // 0.02% = 32 px
  const a = solid(w, h, BASE)
  const b = solid(w, h, BASE)
  const blocks: Array<[number, number, number, number]> = [
    [10, 10, 5, 8], // 40
    [80, 10, 5, 10], // 50
    [160, 10, 6, 10], // 60
    [240, 10, 5, 14], // 70
    [10, 100, 8, 10], // 80
    [80, 100, 9, 10], // 90
    [160, 100, 10, 10], // 100
    [240, 100, 4, 5], // 20 (too small)
  ]
  for (const [x, y, bw, bh] of blocks) fillRect(b, w, x, y, bw, bh, CHANGED)
  const regions = findDiffRegions(compareRgba(a, b, w, h, 12).mask, w, h)
  assert.equal(regions.length, 5)
  assert.deepEqual(
    regions.map((region) => region.changedPixels),
    [100, 90, 80, 70, 60],
  )
  assert.deepEqual(regions[0], { x: 160, y: 100, width: 10, height: 10, changedPixels: 100 })
  assert.deepEqual(regions[4], { x: 160, y: 10, width: 6, height: 10, changedPixels: 60 })

  // Equal pixel counts keep a stable order (higher region first).
  const c = solid(w, h, BASE)
  fillRect(c, w, 10, 200, 8, 8, CHANGED)
  fillRect(c, w, 200, 10, 8, 8, CHANGED)
  const tied = findDiffRegions(compareRgba(a, c, w, h, 12).mask, w, h)
  assert.deepEqual(
    tied.map((region) => [region.x, region.y]),
    [
      [200, 10],
      [10, 200],
    ],
  )
  // A lower maxRegions cap keeps the largest only.
  const limited = findDiffRegions(compareRgba(a, b, w, h, 12).mask, w, h, { maxRegions: 2 })
  assert.deepEqual(
    limited.map((region) => region.changedPixels),
    [100, 90],
  )
  assert.deepEqual(findDiffRegions(new Uint8Array(0), 0, 0), [])
}

// Percentages, counts, dates and labels use English formatting.
assert.equal(formatPercentId(0.9854), '98.54%')
assert.equal(formatPercentId(0.0146), '1.46%')
assert.equal(formatPercentId(1), '100.00%')
assert.equal(formatPercentId(0), '0.00%')
assert.equal(formatPercentId(0.001), '0.10%')
assert.equal(formatPercentId(0.778, 1), '77.8%')
assert.equal(formatPercentId(null), '—')
assert.equal(formatPercentId(Number.NaN), '—')
assert.equal(formatCountId(0), '0')
assert.equal(formatCountId(999), '999')
assert.equal(formatCountId(18930), '18,930')
assert.equal(formatCountId(1296000), '1,296,000')
assert.equal(formatCountId(Number.NaN), '—')
assert.equal(formatDateTimeId(new Date(2026, 11, 22, 17, 40).getTime()), '22 Dec 2026 17:40')
assert.equal(formatDateTimeId(new Date(2027, 4, 3, 9, 5).getTime()), '3 May 2027 09:05')
assert.equal(formatDateTimeId(null), '—')
assert.equal(verdictLabel('UKURAN_BERBEDA'), 'SIZE MISMATCH')
assert.equal(verdictLabel('IDENTIK'), 'IDENTICAL')
assert.equal(verdictLabel('MIRIP'), 'SIMILAR')
assert.equal(verdictLabel('BERBEDA'), 'DIFFERENT')

// Verdict thresholds: 0 -> IDENTIK, <0.1% -> MIRIP, >=0.1% -> BERBEDA.
{
  const w = 100
  const h = 100 // 10.000 px; 0.1% = 10 px
  const a = solid(w, h, BASE)

  const mirror = solid(w, h, BASE)
  fillRect(mirror, w, 20, 20, 3, 3, CHANGED) // 9 px = 0.09%
  const mirip = diffSummary({ a, b: mirror, width: w, height: h })
  assert.equal(mirip.verdict, 'MIRIP')
  assert.equal(mirip.changedPixels, 9)
  assert.equal(mirip.changedRatio, 9 / 10000)
  assert.equal(mirip.matchRatio, 9991 / 10000)
  assert.equal(mirip.regions.length, 1)
  assert.equal(formatPercentId(mirip.matchRatio), '99.91%')

  const different = solid(w, h, BASE)
  fillRect(different, w, 20, 20, 5, 2, CHANGED) // 10 px = 0.1%
  const beda = diffSummary({ a, b: different, width: w, height: h })
  assert.equal(beda.verdict, 'BERBEDA')
  assert.equal(beda.changedRatio, 0.001)
  assert.equal(beda.matchRatio, 0.999)

  // A single scattered pixel is MIRIP without a region (<0.02% filter).
  const speck = solid(w, h, BASE)
  setPixel(speck, w, 5, 5, CHANGED)
  const speckSummary = diffSummary({ a, b: speck, width: w, height: h })
  assert.equal(speckSummary.verdict, 'MIRIP')
  assert.equal(speckSummary.changedPixels, 1)
  assert.deepEqual(speckSummary.regions, [])
}

// Dimension mismatch disables the pixel diff and never invents a match ratio.
{
  const a = solid(4, 4)
  const b = solid(4, 3)
  const summary = diffSummary({ a, b, width: 4, height: 4, sizeB: { width: 4, height: 3 }, threshold: 12 })
  assert.equal(summary.verdict, 'UKURAN_BERBEDA')
  assert.equal(summary.matchRatio, null)
  assert.equal(summary.changedRatio, null)
  assert.equal(summary.changedPixels, 0)
  assert.equal(summary.totalPixels, 0)
  assert.deepEqual(summary.regions, [])

  // A buffer size difference is detected even without an explicit sizeB.
  const fromLengths = diffSummary({ a: solid(4, 4), b: solid(2, 2), width: 4, height: 4 })
  assert.equal(fromLengths.verdict, 'UKURAN_BERBEDA')
  assert.equal(fromLengths.matchRatio, null)

  // Same pixel count but different shape is still a mismatch when sizeB is given.
  const reshaped = diffSummary({ a: solid(4, 4), b: solid(4, 4), width: 4, height: 4, sizeB: { width: 8, height: 2 } })
  assert.equal(reshaped.verdict, 'UKURAN_BERBEDA')

  assert.throws(() => compareRgba(solid(2, 2), solid(1, 1), 2, 2, 12), RangeError)
}

// diffScale downscales only above the pixel cap and never rounds up to 100%.
{
  assert.deepEqual(diffScale(1440, 900), { width: 1440, height: 900, scale: 1, percent: 100 })
  const twelve = diffScale(4000, 3000)
  assert.equal(twelve.width, 3265)
  assert.equal(twelve.height, 2449)
  assert.ok(twelve.width * twelve.height <= DIFF_MAX_PIXELS)
  assert.equal(twelve.percent, 81)
  const huge = diffScale(8000, 6000)
  assert.equal(huge.percent, 40)
  assert.ok(huge.width * huge.height <= DIFF_MAX_PIXELS)
  const edge = diffScale(1, 20_000_000)
  assert.ok(edge.width * edge.height <= DIFF_MAX_PIXELS)
}

// Markdown report reproduces the expected numbers, headings and QA note.
{
  const summary: DiffSummary = {
    verdict: 'BERBEDA',
    matchRatio: 0.9854,
    changedRatio: 0.0146,
    changedPixels: 18930,
    totalPixels: 1296000,
    threshold: 12,
    regions: [
      { x: 940, y: 640, width: 372, height: 148, changedPixels: 14720 },
      { x: 980, y: 468, width: 268, height: 44, changedPixels: 4210 },
    ],
  }
  const md = buildDiffMarkdown({
    pageUrl: 'https://linkreator.id/kelas-public-speaking',
    a: {
      filename: 'screenshot-evidence-linkreator.id-22122026-1740.png',
      width: 1440,
      height: 900,
      at: new Date(2026, 11, 22, 17, 40).getTime(),
    },
    b: {
      filename: 'screenshot-evidence-linkreator.id-23122026-0915.png',
      width: 1440,
      height: 900,
      at: new Date(2026, 11, 23, 9, 15).getTime(),
    },
    threshold: 12,
    summary,
    notes: 'Price increased from Rp149.000 to Rp199.000, not mentioned in the release note; CTA moved down 36 px.',
    attachment: 'visual-diff-checkout.png',
  })
  assert.match(md, /^\*\*Visual Regression\*\*$/m)
  assert.match(md, /^- Page: https:\/\/linkreator\.id\/kelas-public-speaking$/m)
  assert.match(
    md,
    /^- A \(Design \/ Before\): screenshot-evidence-linkreator\.id-22122026-1740\.png — 1440×900 — 22 Dec 2026 17:40$/m,
  )
  assert.match(
    md,
    /^- B \(Staging \/ After\): screenshot-evidence-linkreator\.id-23122026-0915\.png — 1440×900 — 23 Dec 2026 09:15$/m,
  )
  assert.match(md, /^- Method: Pixel diff, threshold 12\/255, 1,296,000 px compared$/m)
  assert.match(md, /^- Result: Match 98\.54% \| Changed 1\.46% \(18,930 px\) \| Verdict: DIFFERENT — 2 changed regions$/m)
  assert.match(md, /^\*\*Changed Regions\*\*$/m)
  assert.match(md, /^1\. \(940, 640\) 372×148 px — 14,720 px changed \(77\.8%\)$/m)
  assert.match(md, /^2\. \(980, 468\) 268×44 px — 4,210 px changed \(22\.2%\)$/m)
  assert.match(md, /^\*\*QA Notes\*\*$/m)
  assert.match(md, /^Price increased from Rp149\.000 to Rp199\.000, not mentioned in the release note; CTA moved down 36 px\.$/m)
  assert.match(md, /^Attachment: visual-diff-checkout\.png$/m)
  assert.ok(!md.includes('scattered outside the listed regions'))

  // Empty page URL and notes fall back to "-", no attachment line by default.
  const minimal = buildDiffMarkdown({
    a: { filename: 'a.png', width: 100, height: 100, at: null },
    b: { filename: 'b.png', width: 100, height: 100 },
    threshold: 12,
    summary: { ...summary, verdict: 'IDENTIK', matchRatio: 1, changedRatio: 0, changedPixels: 0, regions: [] },
    notes: '   ',
  })
  assert.match(minimal, /^- Page: -$/m)
  assert.match(minimal, /^- A \(Design \/ Before\): a\.png — 100×100$/m)
  assert.match(minimal, /^- Result: Match 100\.00% \| Changed 0\.00% \(0 px\) \| Verdict: IDENTICAL — no changed regions$/m)
  assert.match(minimal, /^No changed regions\.$/m)
  assert.match(minimal, /^\*\*QA Notes\*\*\n-$/m)
  assert.ok(!minimal.includes('Attachment:'))

  // Scattered changed pixels are disclosed, and scale is mentioned when downscaled.
  const scattered = buildDiffMarkdown({
    pageUrl: 'https://staging.linkreator.id/checkout',
    a: { filename: 'design.png', width: 6000, height: 4000 },
    b: { filename: 'staging.png', width: 6000, height: 4000 },
    threshold: 20,
    summary: {
      verdict: 'MIRIP',
      matchRatio: 0.9999,
      changedRatio: 0.0001,
      changedPixels: 12,
      totalPixels: 100000,
      threshold: 20,
      regions: [],
    },
    scalePercent: 57,
  })
  assert.match(scattered, /^- Method: Pixel diff, threshold 20\/255, scale 57%, 100,000 px compared$/m)
  assert.match(scattered, /^- Result: Match 99\.99% \| Changed 0\.01% \(12 px\) \| Verdict: SIMILAR — no changed regions$/m)
  assert.match(scattered, /^No significant regions \(all changed pixels are scattered in regions <0\.02%\)\.$/m)

  const partial = buildDiffMarkdown({
    a: { filename: 'a.png', width: 500, height: 500 },
    b: { filename: 'b.png', width: 500, height: 500 },
    threshold: 12,
    summary: {
      verdict: 'BERBEDA',
      matchRatio: 0.98,
      changedRatio: 0.02,
      changedPixels: 5000,
      totalPixels: 250000,
      threshold: 12,
      regions: [{ x: 1, y: 2, width: 10, height: 10, changedPixels: 4000 }],
    },
  })
  assert.match(partial, /^1\. \(1, 2\) 10×10 px — 4,000 px changed \(80\.0%\)$/m)
  assert.match(partial, /^1,000 changed px scattered outside the listed regions \(regions <0\.02% or beyond the top 5\)\.$/m)

  // Dimension mismatch report stays honest: no match percentage at all.
  const mismatch = buildDiffMarkdown({
    pageUrl: 'https://staging.linkreator.id/checkout',
    a: { filename: 'desktop.png', width: 1440, height: 900 },
    b: { filename: 'mobile.png', width: 390, height: 844 },
    threshold: 12,
    summary: diffSummary({
      a: solid(4, 4),
      b: solid(4, 3),
      width: 4,
      height: 4,
      sizeB: { width: 4, height: 3 },
    }),
    notes: 'Check mobile proportions',
  })
  assert.match(mismatch, /^- Method: Pixel diff not computed \(image dimensions differ\)$/m)
  assert.match(
    mismatch,
    /^- Result: Verdict: SIZE MISMATCH — pixel diff disabled \(A 1440×900, B 390×844\)$/m,
  )
  assert.match(mismatch, /^- Pixel diff disabled because image dimensions differ\.$/m)
  assert.match(mismatch, /^Check mobile proportions$/m)
  assert.ok(!mismatch.includes('Match'))
}

console.log('visual-diff.test: ok')
