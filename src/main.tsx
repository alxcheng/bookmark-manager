import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { boot, useApp } from './store/app'
import { saveNodes, saveSettings } from './store/persist'
import { refracts } from './components/LiquidGlass'
import './styles/theme.css'

document.documentElement.classList.toggle('refract', refracts)

let timer = 0
useApp.subscribe((s, p) => {
  if (!s.ready || !p.ready) return
  if (s.nodes !== p.nodes) {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => saveNodes(useApp.getState().nodes), 200)
  }
  if (s.settings !== p.settings) saveSettings(s.settings)
})
window.addEventListener('pagehide', () => {
  if (useApp.getState().ready) saveNodes(useApp.getState().nodes)
})

boot()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
