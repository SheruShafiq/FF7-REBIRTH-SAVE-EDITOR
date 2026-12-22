import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'
import { GA_MEASUREMENT_ID } from './src/analytics/config.ts'
import { buildWebContentSecurityPolicy } from './src/analytics/csp.ts'
import { buildContentSecurityPolicy } from './src/desktop/desktopSecurity.ts'

const appVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version

// Production builds (web + packaged Electron) get the strict CSP as a <meta> tag.
// Dev keeps the relaxed policy from index.html because React refresh injects an
// inline script. Electron main also sends the same policy as a response header.
//
// The policy is mode-aware: only `--mode web` with a Google Analytics id set
// (src/analytics/config.ts) gets the gtag.js origins added. Every other mode,
// the desktop build above all, keeps the strict policy unchanged.
function strictCspPlugin(mode: string): Plugin {
  const policy = mode === 'web' ? buildWebContentSecurityPolicy(GA_MEASUREMENT_ID) : buildContentSecurityPolicy()

  return {
    name: 'strict-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/,
        `$1${policy}$2`,
      )
    },
  }
}

const REMOTE_ANALYTICS_HOSTS = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com/i

// The desktop renderer can write save files through the Electron bridge, so it
// must never contain remote analytics code. This fails the desktop build if a
// Google Analytics host ends up anywhere in its output (JS, CSS or HTML).
function desktopNoRemoteAnalyticsPlugin(): Plugin {
  return {
    name: 'desktop-no-remote-analytics',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        const text = output.type === 'chunk' ? output.code : typeof output.source === 'string' ? output.source : ''
        if (REMOTE_ANALYTICS_HOSTS.test(text)) {
          this.error(`Desktop build must not contain remote analytics code, but ${fileName} references a Google Analytics host.`)
        }
      }
    },
  }
}

// The licences of the code in the bundle travel with it, on the website and in the desktop app.
function noticesPlugin(): Plugin {
  return {
    name: 'third-party-notices',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        fileName: 'THIRD_PARTY_NOTICES.txt',
        source: readFileSync(new URL('./THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8'),
        type: 'asset',
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isWebBuild = mode === 'web'

  return {
    base: isWebBuild ? '/' : './',
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Font styles stay with their importer, so the Japanese ones load on demand.
            if (!id.includes('node_modules') || id.includes('@fontsource')) return undefined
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
      strictCspPlugin(mode),
      noticesPlugin(),
      ...(mode === 'desktop' ? [desktopNoRemoteAnalyticsPlugin()] : []),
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
                globPatterns: ['**/*.{js,css,html,ico,png,webmanifest}'],
                globIgnores: ['**/japaneseFont-*'],
                navigateFallback: 'index.html',
                runtimeCaching: [
                  {
                    // Art has no hash in its name: show the stored copy at once and fetch a
                    // replacement for the next time.
                    handler: 'StaleWhileRevalidate',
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
                    // Same-origin only: the worker must never cache or answer third-party
                    // requests (the web build's analytics script and hits go straight to the network).
                    urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.includes('/game-assets/'),
                  },
                  {
                    // Font subsets are fetched on demand by unicode-range, and the Japanese
                    // font styles only for Japanese, so cache them as they are used.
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
                    urlPattern: ({ sameOrigin, url }) => sameOrigin && /\.woff2?$|\/japaneseFont-/.test(url.pathname),
                  },
                ],
              },
            }),
          ]
        : []),
    ],
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'electron/**/*.test.ts'],
      setupFiles: './src/test/setup.ts',
      // The fixture save is 23 MB and some scans walk all of it.
      testTimeout: 20_000,
    },
  }
})
