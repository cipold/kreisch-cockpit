import Icons from 'unplugin-icons/vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative URLs: the build works in any folder of a web site.
  base: './',
  plugins: [
    svelte(),
    Icons({ compiler: 'svelte' }),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      workbox: {
        // The last three belong to the face detection.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,tflite,binarypb}'],
        maximumFileSizeToCacheInBytes: 7_000_000,
      },
      manifest: {
        name: 'Kreisch-Cockpit',
        short_name: 'Kreischen',
        description: 'Der Kreischwettbewerb: Wer ist am lautesten, höchsten und längsten?',
        lang: 'de',
        display: 'fullscreen',
        background_color: '#070b1f',
        theme_color: '#070b1f',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  // Some tests play dozens of whole games, which takes a while on a slow machine.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
})
