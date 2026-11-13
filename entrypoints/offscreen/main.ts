import { browser } from 'wxt/browser'
import type { OffscreenMessage, OffscreenResponse, VideoClip } from '../../utils/types'

const MAX_MS = 3 * 60 * 1000

let stream: MediaStream | null = null
let recorder: MediaRecorder | null = null
let audio: AudioContext | null = null
let chunks: Blob[] = []
let startedAt = 0
let base = 'qa-recording'
let capTimer: number | null = null
let finishing: Promise<VideoClip> | null = null

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function pickMimeType(): string {
  const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
}

function tabConstraints(streamId: string, audio: boolean): MediaStreamConstraints {
  const source = { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } }
  return (audio ? { audio: source } : { video: source }) as unknown as MediaStreamConstraints
}

// A picked window/screen carries the side panel in the video; tab audio still
// comes from tabCapture because desktop capture has no audio track.
async function openStream(tabStreamId: string, desktopStreamId?: string): Promise<MediaStream> {
  if (desktopStreamId) {
    try {
      const video = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: desktopStreamId } },
      } as unknown as MediaStreamConstraints)
      const audio = await navigator.mediaDevices
        .getUserMedia(tabConstraints(tabStreamId, true))
        .catch(() => new MediaStream())
      return new MediaStream([...video.getVideoTracks(), ...audio.getAudioTracks()])
    } catch {
      // fall back to a tab-only capture
    }
  }
  return navigator.mediaDevices.getUserMedia(tabConstraints(tabStreamId, false))
}

async function start(streamId: string, name: string, desktopStreamId?: string): Promise<void> {
  if (recorder && recorder.state !== 'inactive') return

  base = name
  stream = await openStream(streamId, desktopStreamId)

  // The captured tab goes silent for the user unless the audio is played back.
  if (stream.getAudioTracks().length > 0) {
    audio = new AudioContext()
    audio.createMediaStreamSource(stream).connect(audio.destination)
    void audio.resume().catch(() => undefined)
  }

  chunks = []
  const mimeType = pickMimeType()
  recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 2_500_000,
    audioBitsPerSecond: 128_000,
  })
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  recorder.start(1000)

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
    const active = recorder
    if (!active) throw new Error('No recording in progress')

    const durationMs = startedAt ? Date.now() - startedAt : 0
    if (active.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        active.onstop = () => resolve()
        active.stop()
      })
    }

    const blob = new Blob(chunks, { type: 'video/webm' })
    chunks = []
    active.stream.getTracks().forEach((track) => track.stop())
    recorder = null
    stream = null
    await audio?.close().catch(() => undefined)
    audio = null
    startedAt = 0

    // Offscreen documents only get the runtime API, so the panel downloads this
    // URL through the service worker. It stays valid until revoked or discarded.
    const clip: VideoClip = {
      url: URL.createObjectURL(blob),
      filename: `${base}.webm`,
      durationMs,
      bytes: blob.size,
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
    start(msg.streamId, msg.base, msg.desktopStreamId)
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
