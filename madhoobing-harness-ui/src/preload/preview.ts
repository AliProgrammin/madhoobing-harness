// The preload of the Browser tab's page. It runs sandboxed in its own world, so the page
// cannot see it or call it. Cmd or Ctrl with the wheel, and a trackpad pinch, which Chromium
// hands to the page as a wheel with Ctrl held, zoom the page instead of scrolling it.
import { ipcRenderer } from 'electron'

window.addEventListener(
  'wheel',
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    ipcRenderer.send('preview:wheel', e.deltaY)
  },
  { capture: true, passive: false },
)
