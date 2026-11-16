import { defineConfig } from 'wxt'

export default defineConfig({
  manifest: {
    name: 'QA Jarvis Extension',
    description: 'colak colek moonraker',
    version: '1.0.2',
    permissions: [
      'storage',
      'unlimitedStorage',
      'activeTab',
      'sidePanel',
      'webRequest',
      'scripting',
      'tabCapture',
      'desktopCapture',
      'offscreen',
      'downloads',
      'system.display',
    ],
    host_permissions: [
      '<all_urls>',
      'https://linkreator.id/*',
      'https://staging.linkreator.id/*',
      'https://api-sebari.linkreator.id/*',
      'https://api-sebari.staging.linkreator.id/*',
      'https://jarvis.smarketing.id/*',
    ],
    action: {
      default_title: 'QA Jarvis Extension',
    },
  },
})
