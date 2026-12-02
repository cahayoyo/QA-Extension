import { browser } from 'wxt/browser'
import { CAPTURE_LIMITS, startClip, type ClipSession, type RecordedClip } from '../../utils/recorder'
import type { CaptureCrop, OffscreenMessage, OffscreenResponse, VideoClip } from '../../utils/types'

const MAX_MS = 5 * 60 * 1000

let stream: MediaStream | null = null
let session: ClipSession | null = null
let startedAt = 0
let base = 'qa-recording'
let capTimer: number | null = null
let finishing: Promise<VideoClip> | null = null

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function tabConstraints(streamId: string): MediaStreamConstraints {
  const source = {
    mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId, ...CAPTURE_LIMITS },
  }
  return { audio: false, video: source } as unknown as MediaStreamConstraints
}

async function start(streamId: string, name: string, crop?: CaptureCrop): Promise<void> {
  if (session) return

  base = name
  const media = await navigator.mediaDevices.getUserMedia(tabConstraints(streamId))
  try {
    session = await startClip(media, crop)
  } catch (error) {
    media.getTracks().forEach((track) => track.stop())
    throw error
  }
  stream = media
  startedAt = Date.now()
  capTimer = window.setTimeout(() => {
    void finish(true).catch(() => undefined)
  }, MAX_MS)
}

function finish(notify: boolean): Promise<VideoClip> {
  if (finishing) return finishing

  finishing = (async () => {
    if (capTimer !== null) {
      clearTimeout(capTimer)
      capTimer = null
    }
    const active = session
    if (!active) throw new Error('No recording in progress')

    const durationMs = startedAt ? Date.now() - startedAt : 0
    let recorded: RecordedClip
    try {
      recorded = await active.stop()
    } finally {
      stream?.getTracks().forEach((track) => track.stop())
      session = null
      stream = null
      startedAt = 0
    }

    // Offscreen documents only get the runtime API, so the panel downloads this
    // URL through the service worker. It stays valid until revoked or discarded.
    const clip: VideoClip = {
      url: URL.createObjectURL(recorded.blob),
      filename: `${base}.${recorded.extension}`,
      durationMs,
      bytes: recorded.blob.size,
    }
    if (notify) {
      void browser.runtime.sendMessage({ type: 'qa:video-finished', payload: clip }).catch(() => undefined)
    }
    return clip
  })()

  return finishing.finally(() => {
    finishing = null
  })
}

browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const msg = message as OffscreenMessage | null
  if (msg?.target !== 'offscreen') return

  if (msg.type === 'start') {
    start(msg.streamId, msg.base, msg.crop)
      .then(() => sendResponse({ ok: true } satisfies OffscreenResponse))
      .catch((error: unknown) => sendResponse({ ok: false, error: errorText(error) } satisfies OffscreenResponse))
    return true
  }

  if (msg.type === 'revoke') {
    URL.revokeObjectURL(msg.url)
    sendResponse({ ok: true } satisfies OffscreenResponse)
    return
  }

  finish(false)
    .then((clip) => sendResponse({ ok: true, clip } satisfies OffscreenResponse))
    .catch((error: unknown) => sendResponse({ ok: false, error: errorText(error) } satisfies OffscreenResponse))
  return true
})
