import './desktop/oldSettings'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts'
import './components/ui/tokens.css'
import './components/ui/ui.css'
import './layouts/layout.css'
import './index.css'
import './i18n'
import App from './App.tsx'

import { initAnalytics } from './analytics'
import { initPwaUpdates } from './pwa/swUpdate'

// Consent-gated and web-only; a no-op on desktop, in dev and before the user agrees.
initAnalytics()
initPwaUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
