import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './fonts.css'
import './index.css'
import { App } from './App'
import { startSaving, takeInvite } from './db/cloud'

/** A new version loads at a quiet moment: never during a workout, the setup, a sign-in or a question on screen. */
let waiting = false
const reloadWhenQuiet = () => {
  if (waiting && !document.querySelector('[data-busy], [role=dialog]') && !document.activeElement?.matches('input, textarea, select')) location.reload()
}
setInterval(reloadWhenQuiet, 5000)
// Also noticed when the new version was already on its way while this page was opening: registerSW misses that.
if ('serviceWorker' in navigator) {
  let had = !!navigator.serviceWorker.controller // the very first visit is not an update
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { waiting = true; reloadWhenQuiet() } had = true })
}

// New versions install by themselves, also on phones that never fully close the app.
registerSW({
  immediate: true,
  onNeedReload: () => { waiting = true; reloadWhenQuiet() },
  onRegisteredSW: (_url, r) => document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) void r?.update().catch(() => {}) }),
})
takeInvite()
addEventListener('hashchange', takeInvite)
startSaving()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
