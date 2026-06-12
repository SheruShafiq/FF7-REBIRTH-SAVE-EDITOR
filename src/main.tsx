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

import { initPwaUpdates } from './pwa/swUpdate'

const savedLanguage = localStorage.getItem('i18nextLng')
const initialLanguage = savedLanguage === 'ja' ? 'ja' : 'en'
document.documentElement.dir = 'ltr'
document.documentElement.lang = initialLanguage

initPwaUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
