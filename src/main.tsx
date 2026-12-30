import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { DataProvider } from './data.tsx'
import '@fontsource-variable/geist/wght.css'
import './styles.css'

// Bittet den Browser, die Daten nicht bei Speichermangel zu löschen.
navigator.storage?.persist?.().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode><DataProvider><App /></DataProvider></StrictMode>,
)
