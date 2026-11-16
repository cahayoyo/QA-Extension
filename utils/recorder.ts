import { ArrayBufferTarget, Muxer } from 'mp4-muxer'

// OBS-like defaults: 1080p60 output encoded in H.264 quantizer mode, so static
// screen frames cost almost nothing while text stays sharp. The old
// MediaRecorder path could only target a fixed bitrate.
export const CAPTURE_LIMITS = { maxWidth: 1920, maxHeight: 1080, maxFrameRate: 60 }

const KEYFRAME_US = 2_000_000
const FRAME_US = Math.round(1_000_000 / CAPTURE_LIMITS.maxFrameRate)
const AVC_QUANTIZER = 20
const FALLBACK_BPS = 20_000_000
// Levels high enough for 4K60; isConfigSupported rejects what the machine lacks.
const AVC_CODECS = [
  'avc1.640034',
  'avc1.4D4034',
  'avc1.64002A',
  'avc1.4D402A',
  'avc1.42E02A',
  'avc1.42E01F',
]

// TS's DOM lib does not ship MediaStreamTrackProcessor yet.
declare class MediaStreamTrackProcessor {
  constructor(init: { track: MediaStreamTrack; maxBufferSize?: number })
  readonly readable: ReadableStream<VideoFrame>
}

export type RecordedClip = { blob: Blob; extension: 'mp4' | 'webm' }

export type ClipSession = { stop: () => Promise<RecordedClip> }

export function evenSize(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2)
}

export async function startClip(stream: MediaStream): Promise<ClipSession> {
  try {
    return await startWebCodecs(stream)
  } catch {
    // shortcut: Chrome without a usable H.264 encoder falls back to the old
    // MediaRecorder path; WebCodecs-only once Chrome 117+ is the floor.
    return startMediaRecorder(stream)
  }
}

async function startWebCodecs(stream: MediaStream): Promise<ClipSession> {
  const track = stream.getVideoTracks()[0]
  if (!track) throw new Error('No video track to record')
  if (typeof VideoEncoder === 'undefined' || typeof MediaStreamTrackProcessor === 'undefined') {
    throw new Error('WebCodecs recording is not available')
  }

  const reader = new MediaStreamTrackProcessor({ track }).readable.getReader()
  const first = await reader.read()
  if (first.done || !first.value) throw new Error('The video stream ended before recording started')

  const firstFrame = first.value
  const width = evenSize(firstFrame.displayWidth)
  const height = evenSize(firstFrame.displayHeight)
  const codec = await pickAvcCodec(width, height)
  if (!codec) {
    firstFrame.close()
    await reader.cancel().catch(() => undefined)
    throw new Error('No H.264 encoder available')
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
    video: { codec: 'avc', width, height, frameRate: CAPTURE_LIMITS.maxFrameRate },
  })

  let failure: Error | null = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      failure = error instanceof Error ? error : new Error(String(error))
    },
  })
  encoder.configure(codec)

  let stopped = false
  let canvas: OffscreenCanvas | null = null
  let canvasCtx: OffscreenCanvasRenderingContext2D | null = null
  // A resize while recording (window snap, mobile viewport) changes the frame
  // size, but the encoder is fixed. Scale those frames onto a fixed 1080p canvas
  // instead of breaking the MP4 track.
  const scale = (src: VideoFrame): VideoFrame | null => {
    canvas ??= new OffscreenCanvas(width, height)
    canvasCtx ??= canvas.getContext('2d')
    if (!canvasCtx) return null
    canvasCtx.fillStyle = '#000'
    canvasCtx.fillRect(0, 0, width, height)
    const factor = Math.min(width / src.displayWidth, height / src.displayHeight)
    const w = Math.round(src.displayWidth * factor)
    const h = Math.round(src.displayHeight * factor)
    canvasCtx.drawImage(src, Math.round((width - w) / 2), Math.round((height - h) / 2), w, h)
    return new VideoFrame(canvas, { timestamp: src.timestamp, duration: FRAME_US })
  }

  const pump = (async () => {
    let frame: VideoFrame | null = firstFrame
    let last = -1
    let lastKey = -Infinity
    while (frame) {
      if (failure) {
        frame.close()
        break
      }
      const ts = Math.max(frame.timestamp, last + 1)
      const keyFrame = ts - lastKey >= KEYFRAME_US
      if (keyFrame) lastKey = ts
      last = ts
      // Encoded chunks leave duration null, which mp4-muxer rejects, so every
      // frame gets an explicit duration.
      const out = new VideoFrame(frame, { timestamp: ts, duration: FRAME_US })
      frame.close()
      const sized = out.displayWidth === width && out.displayHeight === height ? out : scale(out)
      if (sized !== out) out.close()
      if (sized) {
        while (encoder.encodeQueueSize > 8 && !failure) {
          await new Promise((resolve) => setTimeout(resolve, 2))
        }
        if (!failure) encoder.encode(sized, { keyFrame, avc: { quantizer: AVC_QUANTIZER } })
        sized.close()
      }
      if (stopped) break
      const next = await reader.read()
      frame = next.done ? null : next.value
    }
  })()
  void pump.catch((error: unknown) => {
    failure = error instanceof Error ? error : new Error(String(error))
  })

  return {
    stop: async () => {
      stopped = true
      await reader.cancel().catch(() => undefined)
      await pump
      if (failure) {
        try {
          encoder.close()
        } catch {
          // already closed by the encoder error
        }
        throw failure
      }
      await encoder.flush()
      encoder.close()
      muxer.finalize()
      return {
        blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }),
        extension: 'mp4',
      }
    },
  }
}

async function pickAvcCodec(width: number, height: number): Promise<VideoEncoderConfig | null> {
  const base: VideoEncoderConfig = {
    codec: '',
    width,
    height,
    framerate: CAPTURE_LIMITS.maxFrameRate,
    bitrateMode: 'quantizer',
    avc: { format: 'avc' },
  }
  for (const codec of AVC_CODECS) {
    const config = { ...base, codec }
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config
    } catch {
      // try the next profile
    }
  }
  return null
}

function startMediaRecorder(stream: MediaStream): ClipSession {
  const chunks: Blob[] = []
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  const mimeType = candidates.find((type) => MediaRecorder.isTypeSupported(type))
  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: FALLBACK_BPS,
  })
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  recorder.start(1000)

  return {
    stop: () =>
      new Promise((resolve, reject) => {
        if (recorder.state === 'inactive') {
          resolve({ blob: new Blob(chunks, { type: 'video/webm' }), extension: 'webm' })
          return
        }
        recorder.onstop = () =>
          resolve({ blob: new Blob(chunks, { type: 'video/webm' }), extension: 'webm' })
        recorder.onerror = () => reject(new Error('The recording could not be saved'))
        recorder.stop()
      }),
  }
}
