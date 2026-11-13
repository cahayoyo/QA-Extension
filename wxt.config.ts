import { defineConfig } from 'wxt'

export default defineConfig({
  manifest: {
    name: 'QA Linkreator',
    description: 'QA helper for Linkreator: record steps, errors, and generate bug reports.',
    version: '0.1.0',
    permissions: [
      'storage',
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
      'https://linkreator.id/*',
      'https://staging.linkreator.id/*',
      'https://api-sebari.linkreator.id/*',
      'https://api-sebari.staging.linkreator.id/*',
    ],
    action: {
      default_title: 'QA Linkreator',
    },
  },
})
