import { browser } from 'wxt/browser'
import type { VideoClip } from '../../utils/types'

// Loaded in an iframe by the device-preview overlay. The clip is a blob URL in
// the extension origin, so the page itself cannot play it but this page can.
void browser.storage.session.get('qa:video-clip').then((stored) => {
  const clip = stored['qa:video-clip'] as VideoClip | undefined
  const video = document.querySelector('video')
  if (!video || !clip?.url) return
  video.src = clip.url
})
