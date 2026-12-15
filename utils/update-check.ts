// Version feed for manual ZIP installs. A private repo answers 404, so the side
// panel falls back to the logged-in GitHub releases page in that case.
export const UPDATE_REPO = 'cahayoyo/QA-Extension'
export const UPDATE_RELEASES_URL = `https://github.com/${UPDATE_REPO}/releases/latest`
export const UPDATE_VERSION_URL = `https://raw.githubusercontent.com/${UPDATE_REPO}/HEAD/package.json`
export const UPDATE_RELEASE_API = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`

type ParsedVersion = {
  core: [number, number, number]
  prerelease: string[]
}

function parseVersion(input: string): ParsedVersion | null {
  const cleaned = String(input ?? '')
    .trim()
    .replace(/^v/i, '')
    .split('+')[0] ?? ''
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(cleaned)
  if (!match) return null
  return {
    core: [Number(match[1] ?? 0), Number(match[2] ?? 0), Number(match[3] ?? 0)],
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

function compareParsed(a: ParsedVersion, b: ParsedVersion): number {
  for (let i = 0; i < 3; i++) {
    const ac = a.core[i] ?? 0
    const bc = b.core[i] ?? 0
    if (ac !== bc) return ac < bc ? -1 : 1
  }
  const ap = a.prerelease
  const bp = b.prerelease
  if (!ap.length || !bp.length) return ap.length ? -1 : bp.length ? 1 : 0
  for (let i = 0; i < Math.max(ap.length, bp.length); i++) {
    const ai = ap[i]
    const bi = bp[i]
    if (ai === undefined) return -1
    if (bi === undefined) return 1
    if (ai === bi) continue
    const an = /^\d+$/.test(ai)
    const bn = /^\d+$/.test(bi)
    if (an && bn) return Number(ai) < Number(bi) ? -1 : 1
    if (an !== bn) return an ? -1 : 1
    return ai < bi ? -1 : 1
  }
  return 0
}

// Returns -1/0/1, or null when either side is not a semantic version.
export function compareVersions(a: string, b: string): number | null {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  if (!pa || !pb) return null
  return compareParsed(pa, pb)
}

export function cleanVersion(input: string): string | null {
  const parsed = parseVersion(input)
  if (!parsed) return null
  const core = parsed.core.join('.')
  return parsed.prerelease.length ? `${core}-${parsed.prerelease.join('.')}` : core
}

export function isUpdateAvailable(current: string, latest: string): boolean {
  return compareVersions(latest, current) === 1
}

export function updateNotice(
  current: string,
  latest: string | null,
): { current: string; latest: string } | null {
  if (!latest) return null
  const currentClean = cleanVersion(current)
  const latestClean = cleanVersion(latest)
  if (!currentClean || !latestClean) return null
  if (!isUpdateAvailable(currentClean, latestClean)) return null
  return { current: currentClean, latest: latestClean }
}

export function versionFromPackageJson(body: string): string | null {
  try {
    const data = JSON.parse(body) as { version?: unknown }
    return typeof data?.version === 'string' ? cleanVersion(data.version) : null
  } catch {
    return null
  }
}

export function versionFromRelease(body: string): string | null {
  try {
    const data = JSON.parse(body) as { tag_name?: unknown }
    return typeof data?.tag_name === 'string' ? cleanVersion(data.tag_name) : null
  } catch {
    return null
  }
}

export function versionFromReleasePath(url: string): string | null {
  const tag = /\/releases\/tag\/([^/?#]+)/.exec(url)?.[1]
  if (!tag) return null
  try {
    return cleanVersion(decodeURIComponent(tag))
  } catch {
    return null
  }
}
