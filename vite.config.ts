import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'
import { buildContentSecurityPolicy } from './src/desktop/desktopSecurity.ts'

// Production builds (web + packaged Electron) get the strict CSP as a <meta> tag.
// Dev keeps the relaxed policy from index.html because React refresh injects an
// inline script. Electron main also sends the same policy as a response header.
function strictCspPlugin(): Plugin {
  return {
    name: 'strict-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/,
        `$1${buildContentSecurityPolicy()}$2`,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isWebBuild = mode === 'web'

  return {
    base: isWebBuild ? '/' : './',
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) {
              return 'react-vendor'
            }
            return 'vendor'
          },
        },
      },
    },
    plugins: [
      react(),
      strictCspPlugin(),
      ...(isWebBuild
        ? [
            VitePWA({
              devOptions: {
                enabled: false,
              },
              // Registration + the update prompt live in src/pwa/swUpdate.ts
              // (prompt-style flow with a notistack "Reload" toast).
              injectRegister: false,
              manifest: {
                background_color: '#020b18',
                description: 'Local FF7 Rebirth Steam save editor.',
                display: 'standalone',
                icons: [
                  {
                    src: 'icons/app-icon.png',
                    sizes: '512x512',
                    type: 'image/png',
                  },
                ],
                name: 'FF7 Rebirth Save Editor',
                short_name: 'Rebirth Save Editor',
                theme_color: '#020b18',
              },
              registerType: 'prompt',
              workbox: {
                cleanupOutdatedCaches: true,
                globPatterns: ['**/*.{js,css,html,ico,svg,png,webmanifest}'],
                navigateFallback: 'index.html',
                runtimeCaching: [
                  {
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'rebirth-game-assets',
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                      expiration: {
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                        maxEntries: 5000,
                      },
                    },
                    urlPattern: ({ url }) => url.pathname.includes('/game-assets/'),
                  },
                  {
                    // Font subsets are fetched on demand by unicode-range, so cache them
                    // as they are used instead of precaching every Japanese subset.
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'rebirth-fonts',
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                      expiration: {
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                        maxEntries: 300,
                      },
                    },
                    urlPattern: ({ url }) => url.pathname.endsWith('.woff2') || url.pathname.endsWith('.woff'),
                  },
                ],
              },
            }),
          ]
        : []),
    ],
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
      setupFiles: './src/test/setup.ts',
      // The fixture save is 23 MB and some scans walk all of it.
      testTimeout: 20_000,
    },
  }
})
