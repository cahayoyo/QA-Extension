import { defineConfig } from 'wxt'

export default defineConfig({
  // The QA browser is loaded by hand so the Linkreator login is already there;
  // a WXT-launched browser would open a second, signed-out copy.
  webExt: { disabled: true },
  dev: {
    server: {
      // Sub-pages are loaded by hand, so the dev server origin must not move:
      // the extension bakes it in, and a different port silently disconnects it.
      port: 3000,
      strictPort: true,
    },
  },
  vite: ({ command }) => ({
    // Manifest-sandboxed pages run on an opaque "null" origin and still fetch
    // their dev modules from the dev server; Vite's default CORS only allows
    // localhost origins, so preview frames stayed blank in dev mode.
    server:
      command === 'serve'
        ? {
            cors: {
              origin: [
                /^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/,
                'null',
              ],
            },
          }
        : undefined,
  }),
  manifest: {
    name: 'MEA Toolkit',
    description: 'disini moonrake disana moonrake',
    version: '1.6.5',
    permissions: [
      'storage',
      'unlimitedStorage',
      'activeTab',
      'sidePanel',
      'contextMenus',
      'webRequest',
      'scripting',
      'tabCapture',
      'desktopCapture',
      'offscreen',
      'downloads',
      'system.display',
      'declarativeNetRequestWithHostAccess',
    ],
    host_permissions: [
      '<all_urls>',
      'https://linkreator.id/*',
      'https://staging.linkreator.id/*',
      'https://api-sebari.linkreator.id/*',
      'https://api-sebari.staging.linkreator.id/*',
      'https://jarvis.smarketing.id/*',
      'https://sandbox.doku.com/*',
      'https://tiksmart.ai/*',
      'https://staging.tiksmart.ai/*',
      'https://api.mail.tm/*',
      'https://api.guerrillamail.com/*',
      'https://api.maildrop.cc/*',
      'https://dropmail.me/*',
    ],
    action: {
      default_title: 'MEA Toolkit',
    },
    web_accessible_resources: [
      // The device-preview overlay embeds this page to play a recorded clip.
      { resources: ['clip.html'], matches: ['<all_urls>'] },
    ],
  },
})
