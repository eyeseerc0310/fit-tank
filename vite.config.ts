import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// Built for GitHub Pages at /fit-tank/ (override with BASE=/ for other hosts).
export default defineConfig(({ mode }) => ({
  base: mode === 'development' ? '/' : (process.env.BASE ?? '/fit-tank/'),
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/icon-180.png'],
      manifest: {
        name: 'Fit Tank',
        short_name: 'Fit Tank',
        description: 'Get lean and strong: At Home, Gym and Bouldering workouts plus food tracking.',
        theme_color: '#0b0b0c',
        background_color: '#0b0b0c',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: { environment: 'node' },
}));
