import '@fontsource/bagel-fat-one/latin-400.css'
import '@fontsource/bagel-fat-one/latin-ext-400.css'
import '@fontsource/jost/500.css'
import '@fontsource/jost/600.css'
import './styles/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
