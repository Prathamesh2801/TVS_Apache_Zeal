import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { router } from './routes'
import './index.css'

createRoot(document.getElementById('root')).render(<RouterProvider router={router} />)

// Double-tap anywhere (except on controls) toggles fullscreen: kiosk tablets/TVs have no browser
// UI for it. Own tap timing instead of `dblclick`, so it works however the browser handles zoom.
let lastTap = 0
document.addEventListener('pointerup', (e) => {
  if (e.target.closest('input, button, a, select, textarea')) return
  if (e.timeStamp - lastTap > 300) {
    lastTap = e.timeStamp
    return
  }
  lastTap = 0
  const toggle = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
  toggle?.catch(() => {}) // e.g. unsupported (iOS Safari): ignore
})
