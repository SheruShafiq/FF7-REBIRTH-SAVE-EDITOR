import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import App from './App.tsx'

const savedLanguage = localStorage.getItem('i18nextLng')
const initialLanguage = savedLanguage === 'ja' ? 'ja' : 'en'
document.documentElement.dir = 'ltr'
document.documentElement.lang = initialLanguage

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
