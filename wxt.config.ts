import { defineConfig } from 'wxt'

export default defineConfig({
  manifest: {
    name: 'QA Linkreator',
    description: 'QA helper untuk Linkreator: rekam langkah, error, dan buat laporan bug.',
    version: '0.1.0',
    permissions: ['storage', 'activeTab', 'sidePanel', 'webRequest'],
    host_permissions: [
      'https://linkreator.id/*',
      'https://staging.linkreator.id/*',
      'https://api-sebari.linkreator.id/*',
    ],
    action: {
      default_title: 'QA Linkreator',
    },
  },
})
