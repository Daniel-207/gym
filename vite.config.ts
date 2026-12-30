import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative Pfade, damit die App auch unter github.io/<repo>/ läuft.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      // Nur die lateinischen Schriftschnitte offline vorhalten.
      workbox: { globPatterns: ['**/*.{js,css,html}', '**/geist-latin-wght-normal*.woff2'] },
      manifest: {
        name: 'Gym',
        short_name: 'Gym',
        description: 'Trainingsfortschritt tracken',
        lang: 'de',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
