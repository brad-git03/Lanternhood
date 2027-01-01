import { resolve } from 'node:path';
import pkg from './package.json';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
// Dev-only endpoints for previews/weapon-generator.html, previews/monster-editor.html, and previews/map-editor.html.
import { monsterEditor } from './tools/vite-monster-editor.mjs';
import { weaponSheetGenerator } from './tools/vite-weapon-generator.mjs';
import { characterAlignmentLibrary } from './tools/vite-character-alignment.mjs';
import { vharokReference } from './tools/vite-vharok-reference';
import { mapEditor } from './tools/vite-map-editor.mjs';
import { webpAssets } from './tools/vite-webp-assets.mjs';
import { desktopPatchManifest } from './tools/vite-desktop-manifest.mjs';

import { cloudflare } from "@cloudflare/vite-plugin";

const appVersion = process.env.ANDROID_VERSION_NAME || pkg.version || '0.1.0';
const buildDate = new Date().toISOString().slice(0, 10);

export default defineConfig(({ mode }) => {
  const isNative = mode === 'capacitor' || mode === 'desktop';

  const rollupInput: Record<string, string> = isNative
    ? { main: resolve(__dirname, 'index.html') }
    : {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin/index.html'),
      };

  return {
  base: '/',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  environments: {
    client: {
      build: {
        assetsInlineLimit: 0,
        rollupOptions: {
          input: rollupInput,
          output: {
            manualChunks(id) {
              if (id.includes('node_modules/phaser')) return 'phaser';
              if (id.includes('node_modules/@supabase/')) return 'supabase';
              if (id.includes('node_modules/chart.js')) return 'admin-charts';
              if (id.includes('/src/sim/') || id.includes('\\src\\sim\\')) return 'game-sim';
            },
          },
        },
      },
    },
  },
  plugins: [
    weaponSheetGenerator(),
    characterAlignmentLibrary(),
    monsterEditor(),
    vharokReference(),
    mapEditor(),
    webpAssets(),
    desktopPatchManifest(appVersion),
    ...(isNative
      ? [
          {
            name: 'stub-pwa-register-for-native',
            resolveId(id: string) {
              if (id === 'virtual:pwa-register') return '\0virtual:pwa-register';
            },
            load(id: string) {
              if (id === '\0virtual:pwa-register') {
                return 'export function registerSW() { return () => Promise.resolve(); }';
              }
            },
          },
        ]
      : [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: [
              'icons/favicon-32.png',
              'icons/apple-touch-icon.png',
            ],
            manifest: {
              name: 'The Last Lantern',
              short_name: 'Last Lantern',
              description: 'Crypt combat, town building, and dungeon expedition RPG.',
              theme_color: '#090b12',
              background_color: '#090b12',
              display: 'standalone',
              orientation: 'any',
              scope: '/',
              start_url: '/',
              icons: [
                {
                  src: '/icons/icon-192.png',
                  sizes: '192x192',
                  type: 'image/png',
                  purpose: 'any',
                },
                {
                  src: '/icons/icon-512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'any',
                },
                {
                  src: '/icons/icon-512-maskable.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'maskable',
                },
              ],
            },
            workbox: {
              // Precache JS/CSS/manifest only; serve HTML NetworkFirst so deploys never boot a stale shell.
              globPatterns: ['**/*.{js,css,webmanifest}'],
              navigateFallback: null,
              maximumFileSizeToCacheInBytes: 7 * 1024 * 1024,
              skipWaiting: true,
              clientsClaim: true,
              cleanupOutdatedCaches: true,
              runtimeCaching: [
                {
                  urlPattern: ({ request, url }) =>
                    request.mode === 'navigate' && !url.pathname.startsWith('/admin'),
                  handler: 'NetworkFirst',
                  options: {
                    cacheName: 'app-shell-nav',
                    networkTimeoutSeconds: 4,
                    cacheableResponse: {
                      statuses: [200],
                    },
                  },
                },
                {
                  urlPattern: /\/assets\/.*\.(?:png|jpg|jpeg|webp|svg|mp3|ogg|wav|json)$/i,
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'game-assets-cache-v3',
                    expiration: {
                      maxEntries: 5000,
                      maxAgeSeconds: 30 * 24 * 60 * 60,
                    },
                    cacheableResponse: {
                      statuses: [0, 200],
                    },
                  },
                },
                {
                  urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'google-fonts-cache',
                    expiration: {
                      maxEntries: 10,
                      maxAgeSeconds: 365 * 24 * 60 * 60,
                    },
                    cacheableResponse: {
                      statuses: [0, 200],
                    },
                  },
                },
              ],
            },
          }),
          ...(mode === 'test' ? [] : [cloudflare()]),
        ]),
  ],
  };
});
