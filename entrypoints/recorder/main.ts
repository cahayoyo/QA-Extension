import { browser } from 'wxt/browser'
import { CAPTURE_LIMITS, startClip, type ClipSession } from '../../utils/recorder'
import type { RecorderMessage, VideoClip } from '../../utils/types'

// Matches the offscreen recorder; the service worker publishes the clip.
const MAX_MS = 5 * 60 * 1000

const base = new URLSearchParams(location.search).get('base') ?? 'qa-recording'
const status = document.getElementById('status')

let stream: MediaStream | null = null
let session: ClipSession | null = null
let startedAt = 0
let cap = 0
let stopped = false

function show(text: string): void {
  if (status) status.textContent = text
}

function fail(error: unknown): void {
  void browser.runtime
    .sendMessage({
      type: 'qa:recorder-failed',
      payload: {
        cancelled: false,
        error: error instanceof Error ? error.message : String(error),
      },
    })
    .catch(() => undefined)
}

// Closing this tab kills the stream, so ask first while a recording runs.
function hold(event: BeforeUnloadEvent): void {
  event.preventDefault()
  event.returnValue = ''
}

async function finish(): Promise<VideoClip> {
  const active = session
  if (!active) throw new Error('No recording in progress')
  session = null
  if (cap) {
    clearTimeout(cap)
    cap = 0
  }
  window.removeEventListener('beforeunload', hold)
  const recorded = await active.stop().finally(() => {
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
  })
  document.title = 'MEA Screen Recorder — saved'
  return {
    url: URL.createObjectURL(recorded.blob),
    filename: `${base}.${recorded.extension}`,
    durationMs: Date.now() - startedAt,
    bytes: recorded.blob.size,
  }
}

async function start(): Promise<void> {
  show('Choose the screen or window to record…')
  const streamId = await new Promise<string>((resolve) => {
    browser.desktopCapture.chooseDesktopMedia(['screen', 'window'], (id) => resolve(id))
  })
  if (!streamId) {
    void browser.runtime
      .sendMessage({
        type: 'qa:recorder-failed',
        payload: { cancelled: true, error: 'Screen selection cancelled' },
      })
      .catch(() => undefined)
    return
  }

  show('Starting the recorder…')
  let media: MediaStream | null = null
  try {
    media = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: streamId,
          ...CAPTURE_LIMITS,
        },
      },
    } as unknown as MediaStreamConstraints)
    session = await startClip(media)
  } catch (error) {
    media?.getTracks().forEach((track) => track.stop())
    fail(error)
    return
  }

  stream = media
  startedAt = Date.now()
  window.addEventListener('beforeunload', hold)
  void browser.runtime.sendMessage({ type: 'qa:recorder-ready' }).catch(() => undefined)
  show('Recording. Keep this tab open until the recording is stopped.')
  document.title = '● Recording — MEA Screen Recorder'
  cap = window.setTimeout(() => {
    if (stopped) return
    stopped = true
    finish()
      .then((clip) => {
        show('Recording saved. The panel keeps the video until you remove it.')
        return browser.runtime.sendMessage({ type: 'qa:video-finished', payload: clip })
      })
      .catch((error: unknown) =>
        show(`Recording failed: ${error instanceof Error ? error.message : String(error)}`),
      )
  }, MAX_MS)
}

browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const msg = message as RecorderMessage | null
  if (msg?.target !== 'recorder' || msg.type !== 'stop') return

  if (stopped || !session) {
    sendResponse({ ok: false, error: 'No recording in progress' })
    return
  }
  stopped = true
  finish()
    .then((clip) => {
      show('Recording saved. Close this tab after the video is downloaded.')
      sendResponse({ ok: true, clip })
    })
    .catch((error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    )
  return true
})

void start()
