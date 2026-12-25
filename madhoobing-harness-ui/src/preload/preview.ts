// The preload of the Browser tab's page. It runs sandboxed in its own world, so the page
// cannot see it or call it. Cmd or Ctrl with the wheel zooms the page in steps instead of
// scrolling it. A trackpad pinch magnifies the spot under the fingers and leaves the zoom
// level alone, as in a browser (D189).
import { ipcRenderer } from 'electron'

// Chromium hands a pinch to the page as a wheel with ctrlKey set and no key down. So a Ctrl
// wheel is a wheel while this page saw the Control key go down.
let control = false
const key = (e: KeyboardEvent): void => {
  if (e.key === 'Control') control = e.type === 'keydown'
}
window.addEventListener('keydown', key, true)
window.addEventListener('keyup', key, true)
window.addEventListener('blur', () => (control = false))

window.addEventListener(
  'wheel',
  (e) => {
    // A pinch: not stopped here, so Chromium magnifies the page itself.
    if (!e.metaKey && !(e.ctrlKey && control)) return
    e.preventDefault()
    ipcRenderer.send('preview:wheel', e.deltaY)
  },
  { capture: true, passive: false },
)
