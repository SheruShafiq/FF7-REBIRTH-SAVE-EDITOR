import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/m-plus-1p/400.css'
import '@fontsource/m-plus-1p/500.css'
import '@fontsource/m-plus-1p/700.css'
import './components/ui/tokens.css'
import './components/ui/ui.css'
import './layouts/layout.css'
import './index.css'
import './i18n'
import App from './App.tsx'

import { initAnalytics } from './analytics'
import { initPwaUpdates } from './pwa/swUpdate'

function readStoredLanguage(): string | null {
  // Storage can throw (blocked site data, sandboxed iframes, private modes).
  try {
    return window.localStorage.getItem('i18nextLng')
  } catch {
    return null
  }
}

const savedLanguage = readStoredLanguage()
const initialLanguage = savedLanguage === 'ja' ? 'ja' : 'en'
document.documentElement.dir = 'ltr'
document.documentElement.lang = initialLanguage

// Consent-gated and web-only; a no-op on desktop, in dev and before the user agrees.
initAnalytics()
initPwaUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
