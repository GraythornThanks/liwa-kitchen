import fs from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const pkgJson = JSON.parse(fs.readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as {
  version?: string
}
const gradleText = fs.existsSync(resolve(__dirname, 'android/app/build.gradle'))
  ? fs.readFileSync(resolve(__dirname, 'android/app/build.gradle'), 'utf8')
  : ''
const gradleCodeMatch = gradleText.match(/versionCode\s+(\d+)/)
const APP_VERSION = pkgJson.version || '1.0.0'
const APP_VERSION_CODE = gradleCodeMatch ? Number(gradleCodeMatch[1]) : 1

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_VERSION_CODE__: JSON.stringify(APP_VERSION_CODE),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: process.env.CAPACITOR_BUILD === '1',
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192.png', 'pwa-512.png'],
      manifest: {
        name: '李娃厨房',
        short_name: '李娃厨房',
        description: '私房菜本、备菜分碗跟做与好友聚餐点菜助手',
        theme_color: '#1F4C9A',
        background_color: '#E9EDE6',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        lang: 'zh-CN',
        icons: [
          {
            src: '/pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        // Display-font slices load on demand by unicode-range; cache them as they are used
        globIgnores: ['**/zcool-*'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/downloads\//],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/zcool-.*\.woff2?$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'display-font',
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/cookbook-d6gsehp09c929ba9c\.service\.tcloudbase\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'kitchen-sync-api',
              networkTimeoutSeconds: 5,
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24,
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5174,
  },
})
