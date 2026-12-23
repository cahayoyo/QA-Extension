export const DIFF_HANDOFF_KEY = 'qa:diff-handoff'
export const DIFF_THRESHOLD_DEFAULT = 12
export const DIFF_THRESHOLD_MIN = 0
export const DIFF_THRESHOLD_MAX = 32
export const DIFF_MAX_PIXELS = 8_000_000
export const DIFF_TILE_SIZE = 16
export const DIFF_MIN_REGION_RATIO = 0.0002
export const DIFF_MAX_REGIONS = 5
export const DIFF_HIGHLIGHT = '#ff2e63'
export const DIFF_BOX = '#f43f5e'

export type DiffVerdict = 'IDENTIK' | 'MIRIP' | 'BERBEDA' | 'UKURAN_BERBEDA'
export type DiffSize = { width: number; height: number }
export type DiffRegion = {
  x: number
  y: number
  width: number
  height: number
  changedPixels: number
}
export type RgbaPixels = Uint8ClampedArray | Uint8Array

export type DiffRegionOptions = {
  tileSize?: number
  minRatio?: number
  maxRegions?: number
}

export type DiffSummary = {
  verdict: DiffVerdict
  matchRatio: number | null
  changedRatio: number | null
  changedPixels: number
  totalPixels: number
  threshold: number
  regions: DiffRegion[]
  // Present when pixels were compared; lets the viewer paint highlights without re-diffing.
  mask?: Uint8Array
}

export type DiffSummaryInput = {
  a: RgbaPixels
  b: RgbaPixels
  width: number
  height: number
  sizeB?: DiffSize
  threshold?: number
  regionOptions?: DiffRegionOptions
}

export type DiffHandoffSide = {
  dataUrl: string
  filename: string
  width: number
  height: number
  at: number
}

export type DiffHandoff = {
  a: DiffHandoffSide
  b: DiffHandoffSide
  pageUrl?: string
}

export type DiffMarkdownSide = {
  filename: string
  width: number
  height: number
  at?: number | null
}

export type DiffMarkdownInput = {
  pageUrl?: string
  a: DiffMarkdownSide
  b: DiffMarkdownSide
  threshold: number
  summary: DiffSummary
  comparedPixels?: number
  scalePercent?: number
  notes?: string
  attachment?: string
}

// A pixel counts as changed when its largest RGBA channel delta exceeds the
// threshold; threshold 12/255 absorbs font anti-aliasing noise.
export function compareRgba(
  a: RgbaPixels,
  b: RgbaPixels,
  width: number,
  height: number,
  threshold: number = DIFF_THRESHOLD_DEFAULT,
): { mask: Uint8Array; changedPixels: number } {
  const total = Math.max(0, Math.floor(width)) * Math.max(0, Math.floor(height))
  const mask = new Uint8Array(total)
  if (total === 0) return { mask, changedPixels: 0 }
  const need = total * 4
  if (a.length < need || b.length < need) {
    throw new RangeError('Pixel buffer is smaller than width x height')
  }
  const limit = Number.isFinite(threshold) ? threshold : DIFF_THRESHOLD_DEFAULT
  let changedPixels = 0
  for (let i = 0, p = 0; i < total; i++, p += 4) {
    const dr = Math.abs(a[p]! - b[p]!)
    const dg = Math.abs(a[p + 1]! - b[p + 1]!)
    const db = Math.abs(a[p + 2]! - b[p + 2]!)
    const da = Math.abs(a[p + 3]! - b[p + 3]!)
    if (Math.max(dr, dg, db, da) > limit) {
      mask[i] = 1
      changedPixels++
    }
  }
  return { mask, changedPixels }
}

// Changed pixels are grouped on a 16px tile grid (8-connected union-find), then
// each cluster's bounding box is narrowed to the actual changed pixels.
export function findDiffRegions(
  mask: Uint8Array,
  width: number,
  height: number,
  opts: DiffRegionOptions = {},
): DiffRegion[] {
  const w = Math.max(0, Math.floor(width))
  const h = Math.max(0, Math.floor(height))
  const total = w * h
  if (total === 0 || mask.length < total) return []
  const tileSize = Math.max(1, Math.floor(opts.tileSize ?? DIFF_TILE_SIZE))
  const minRatio = Math.max(0, opts.minRatio ?? DIFF_MIN_REGION_RATIO)
  const maxRegions = Math.max(0, Math.floor(opts.maxRegions ?? DIFF_MAX_REGIONS))
  if (maxRegions === 0) return []

  const tilesX = Math.ceil(w / tileSize)
  const tilesY = Math.ceil(h / tileSize)
  const tileCount = tilesX * tilesY
  const active = new Uint8Array(tileCount)
  const tilePixels = new Uint32Array(tileCount)
  const tileMinX = new Int32Array(tileCount).fill(w)
  const tileMinY = new Int32Array(tileCount).fill(h)
  const tileMaxX = new Int32Array(tileCount).fill(-1)
  const tileMaxY = new Int32Array(tileCount).fill(-1)

  for (let y = 0; y < h; y++) {
    const row = y * w
    const ty = Math.floor(y / tileSize)
    for (let x = 0; x < w; x++) {
      if (!mask[row + x]) continue
      const tile = ty * tilesX + Math.floor(x / tileSize)
      active[tile] = 1
      tilePixels[tile]!++
      if (x < tileMinX[tile]!) tileMinX[tile] = x
      if (x > tileMaxX[tile]!) tileMaxX[tile] = x
      if (y < tileMinY[tile]!) tileMinY[tile] = y
      if (y > tileMaxY[tile]!) tileMaxY[tile] = y
    }
  }

  const parent = new Int32Array(tileCount).fill(-1)
  for (let tile = 0; tile < tileCount; tile++) {
    if (active[tile]) parent[tile] = tile
  }
  const find = (start: number): number => {
    let root = start
    while (parent[root] !== root) root = parent[root]!
    let node = start
    while (parent[node] !== root) {
      const next = parent[node]!
      parent[node] = root
      node = next
    }
    return root
  }
  const union = (a: number, b: number): void => {
    const ra = find(a)
    const rb = find(b)
    if (ra === rb) return
    if (ra < rb) parent[rb] = ra
    else parent[ra] = rb
  }

  for (let ty = 0; ty < tilesY; ty++) {
    for (let tx = 0; tx < tilesX; tx++) {
      const tile = ty * tilesX + tx
      if (!active[tile]) continue
      if (tx + 1 < tilesX && active[tile + 1]) union(tile, tile + 1)
      if (ty + 1 >= tilesY) continue
      const below = tile + tilesX
      if (active[below]) union(tile, below)
      if (tx > 0 && active[below - 1]) union(tile, below - 1)
      if (tx + 1 < tilesX && active[below + 1]) union(tile, below + 1)
    }
  }

  type Cluster = { changedPixels: number; minX: number; minY: number; maxX: number; maxY: number }
  const clusters = new Map<number, Cluster>()
  for (let tile = 0; tile < tileCount; tile++) {
    if (!active[tile]) continue
    const root = find(tile)
    let cluster = clusters.get(root)
    if (!cluster) {
      cluster = {
        changedPixels: 0,
        minX: w,
        minY: h,
        maxX: -1,
        maxY: -1,
      }
      clusters.set(root, cluster)
    }
    cluster.changedPixels += tilePixels[tile]!
    if (tileMinX[tile]! < cluster.minX) cluster.minX = tileMinX[tile]!
    if (tileMinY[tile]! < cluster.minY) cluster.minY = tileMinY[tile]!
    if (tileMaxX[tile]! > cluster.maxX) cluster.maxX = tileMaxX[tile]!
    if (tileMaxY[tile]! > cluster.maxY) cluster.maxY = tileMaxY[tile]!
  }

  const minPixels = Math.max(1, Math.ceil(total * minRatio - 1e-9))
  const regions: DiffRegion[] = []
  for (const cluster of clusters.values()) {
    if (cluster.changedPixels < minPixels) continue
    regions.push({
      x: cluster.minX,
      y: cluster.minY,
      width: cluster.maxX - cluster.minX + 1,
      height: cluster.maxY - cluster.minY + 1,
      changedPixels: cluster.changedPixels,
    })
  }
  regions.sort((a, b) => b.changedPixels - a.changedPixels || a.y - b.y || a.x - b.x)
  return regions.slice(0, maxRegions)
}

export function diffSummary(input: DiffSummaryInput): DiffSummary {
  const threshold = input.threshold ?? DIFF_THRESHOLD_DEFAULT
  const w = Math.max(0, Math.floor(input.width))
  const h = Math.max(0, Math.floor(input.height))
  const sizeB = input.sizeB
  const mismatch =
    (sizeB !== undefined && (Math.floor(sizeB.width) !== w || Math.floor(sizeB.height) !== h)) ||
    input.a.length !== input.b.length
  // Different dimensions are never rescaled into a fake match percentage.
  if (mismatch) {
    return {
      verdict: 'UKURAN_BERBEDA',
      matchRatio: null,
      changedRatio: null,
      changedPixels: 0,
      totalPixels: 0,
      threshold,
      regions: [],
    }
  }
  const { mask, changedPixels } = compareRgba(input.a, input.b, w, h, threshold)
  const total = w * h
  const regions = findDiffRegions(mask, w, h, input.regionOptions)
  const changedRatio = total > 0 ? changedPixels / total : 0
  const matchRatio = total > 0 ? (total - changedPixels) / total : 1
  const verdict: DiffVerdict =
    changedPixels === 0 ? 'IDENTIK' : changedRatio < 0.001 ? 'MIRIP' : 'BERBEDA'
  return {
    verdict,
    matchRatio,
    changedRatio,
    changedPixels,
    totalPixels: total,
    threshold,
    regions,
    mask,
  }
}

// Above DIFF_MAX_PIXELS both images are proportionally downscaled for the diff
// only; the viewer keeps the originals and reports the scale used.
export function diffScale(
  width: number,
  height: number,
  maxPixels: number = DIFF_MAX_PIXELS,
): { width: number; height: number; scale: number; percent: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0, scale: 1, percent: 100 }
  const total = width * height
  if (total <= maxPixels) return { width, height, scale: 1, percent: 100 }
  const scale = Math.sqrt(maxPixels / total)
  const dw = Math.max(1, Math.floor(width * scale))
  const dh = Math.max(1, Math.floor(height * scale))
  const fixedHeight = dw * dh > maxPixels ? Math.max(1, Math.floor(maxPixels / dw)) : dh
  return {
    width: dw,
    height: fixedHeight,
    scale,
    percent: Math.max(1, Math.min(99, Math.floor(scale * 100))),
  }
}

const VERDICT_LABELS: Record<DiffVerdict, string> = {
  IDENTIK: 'IDENTICAL',
  MIRIP: 'SIMILAR',
  BERBEDA: 'DIFFERENT',
  UKURAN_BERBEDA: 'SIZE MISMATCH',
}

export function verdictLabel(verdict: DiffVerdict): string {
  return VERDICT_LABELS[verdict] ?? verdict.replace('_', ' ')
}

export function formatPercentId(ratio: number | null | undefined, digits = 2): string {
  if (ratio == null || !Number.isFinite(ratio)) return '—'
  return `${(ratio * 100).toFixed(digits)}%`
}

export function formatCountId(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const rounded = Math.round(value)
  const sign = rounded < 0 ? '-' : ''
  return sign + String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDateTimeId(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return '—'
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getDate()} ${MONTHS_EN[date.getMonth()]} ${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function sideLine(label: string, side: DiffMarkdownSide): string {
  const time = formatDateTimeId(side.at)
  const stamp = time === '—' ? '' : ` — ${time}`
  return `- ${label}: ${side.filename || '—'} — ${side.width}×${side.height}${stamp}`
}

export function buildDiffMarkdown(input: DiffMarkdownInput): string {
  const { summary, a, b } = input
  const lines: string[] = []
  const pct = (ratio: number | null, digits = 2): string => formatPercentId(ratio, digits)

  lines.push('**Visual Regression**')
  lines.push(`- Page: ${input.pageUrl?.trim() || '-'}`)
  lines.push(sideLine('A (Design / Before)', a))
  lines.push(sideLine('B (Staging / After)', b))

  if (summary.verdict === 'UKURAN_BERBEDA') {
    lines.push('- Method: Pixel diff not computed (image dimensions differ)')
    lines.push(
      `- Result: Verdict: ${verdictLabel(summary.verdict)} — pixel diff disabled (A ${a.width}×${a.height}, B ${b.width}×${b.height})`,
    )
    lines.push('')
    lines.push('**Changed Regions**')
    lines.push('- Pixel diff disabled because image dimensions differ.')
  } else {
    const total = input.comparedPixels ?? summary.totalPixels
    const scale = input.scalePercent && input.scalePercent < 100 ? `, scale ${input.scalePercent}%` : ''
    lines.push(`- Method: Pixel diff, threshold ${summary.threshold}/255${scale}, ${formatCountId(total)} px compared`)
    const regionText =
      summary.regions.length === 0
        ? 'no changed regions'
        : summary.regions.length === 1
          ? '1 changed region'
          : `${summary.regions.length} changed regions`
    lines.push(
      `- Result: Match ${pct(summary.matchRatio)} | Changed ${pct(summary.changedRatio)} (${formatCountId(summary.changedPixels)} px) | Verdict: ${verdictLabel(summary.verdict)} — ${regionText}`,
    )
    lines.push('')
    lines.push('**Changed Regions**')
    if (summary.regions.length === 0) {
      lines.push(
        summary.changedPixels === 0
          ? 'No changed regions.'
          : 'No significant regions (all changed pixels are scattered in regions <0.02%).',
      )
    } else {
      summary.regions.forEach((region, index) => {
        const share =
          summary.changedPixels > 0 ? formatPercentId(region.changedPixels / summary.changedPixels, 1) : '—'
        lines.push(
          `${index + 1}. (${region.x}, ${region.y}) ${region.width}×${region.height} px — ${formatCountId(region.changedPixels)} px changed (${share})`,
        )
      })
      const listed = summary.regions.reduce((sum, region) => sum + region.changedPixels, 0)
      const rest = summary.changedPixels - listed
      if (rest > 0) {
        lines.push('')
        lines.push(
          `${formatCountId(rest)} changed px scattered outside the listed regions (regions <0.02% or beyond the top 5).`,
        )
      }
    }
  }

  lines.push('')
  lines.push('**QA Notes**')
  lines.push(input.notes?.trim() || '-')

  if (input.attachment?.trim()) {
    lines.push('')
    lines.push(`Attachment: ${input.attachment.trim()}`)
  }

  return lines.join('\n')
}
