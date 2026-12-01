import { defineConfig } from 'wxt'

export default defineConfig({
  manifest: {
    name: 'MEA Toolkit',
    description: 'QA toolkit for Linkreator: capture, generate, and report bugs.',
    version: '1.2.13',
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
    ],
    action: {
      default_title: 'MEA Toolkit',
    },
  },
})
