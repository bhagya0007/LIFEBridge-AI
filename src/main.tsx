import { createRoot } from 'react-dom/client'
import { hasCoreFirebaseConfig, isGeminiReady } from './config.ts'
import { App } from './App.tsx'
import './style.css'

const root = document.getElementById('root')
if (root) createRoot(root).render(<App />)

// QA and local App Check debug bootstrap are dev-server-only. Production builds exclude this branch.
if (import.meta.env.DEV) {
  if (
    hasCoreFirebaseConfig(import.meta.env) &&
    isGeminiReady(import.meta.env, true, window.location.hostname)
  ) {
    void import('./gemini.ts').then(({ ensureAppCheckDebugReady }) => ensureAppCheckDebugReady())
  }
  window.addEventListener('keydown', (e) => {
    if (
      !e.altKey ||
      e.key.toLowerCase() !== 'q' ||
      document.querySelector('#qa-control') ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    )
      return
    void import('./quality.ts').then(({ enableCheck }) => enableCheck())
  })
}
