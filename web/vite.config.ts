import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const offlineVersion = new Date().toISOString()

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'offline-asset-manifest',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'offline-build', content: offlineVersion }, injectTo: 'head' }]
    },
    generateBundle(_, bundle) {
      const assets = Object.keys(bundle).filter(name => name !== 'index.html').map(name => `/${name}`)
      this.emitFile({
        type: 'asset', fileName: 'offline-manifest.json',
        source: JSON.stringify({ version: offlineVersion, assets: [
          '/', ...assets, '/manifest.json', '/favicon.svg', '/icon-192.png', '/icon-512.png',
          '/apple-touch-icon.png', '/illustrations.html', '/audio/hello-reference.wav',
        ] }),
      })
    },
  }],
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
    __BUILD_HASH__: JSON.stringify(Math.random().toString(36).slice(2, 8)),
  },
  server: { host: true },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: true,
  },
})
