/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Relative base: the same build works at any address, including a GitHub Pages sub-folder.
export default defineConfig(({ mode }) => {
  const service = loadEnv(mode, import.meta.dirname).VITE_SERVICE ?? ''
  /** The finished site only runs its own code and only talks to the saving service. */
  const rules = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    `connect-src 'self'${service ? ` ${new URL(service).origin}` : ''}`, "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'",
  ].join('; ')
  return {
  base: './',
  plugins: [
    { name: 'rules', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: rules }, injectTo: 'head-prepend' }] },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'The Steel Factory',
        short_name: 'Steel Factory',
        description: 'Where iron turns muscle into steel. A one-year training program.',
        theme_color: '#0d0f11',
        background_color: '#0d0f11',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], cleanupOutdatedCaches: true },
    }),
  ],
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts'] },
  }
})
