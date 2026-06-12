import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isWebBuild = mode === 'web'

  return {
    base: isWebBuild ? '/' : './',
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('/react') || id.includes('/scheduler')) {
                return 'react-vendor'
              }

              if (id.includes('/@mui/') || id.includes('/@emotion/')) {
                return 'mui-vendor'
              }

              return 'vendor'
            }

            if (id.includes('/src/domain/rebirth/')) {
              return 'rebirth-domain'
            }

            if (id.includes('/src/components/EditorControls')) {
              return 'editor-controls'
            }
          },
        },
      },
    },
    plugins: [
      react(),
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
                globPatterns: ['**/*.{js,css,html,ico,svg,webmanifest}'],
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
    },
  }
})
