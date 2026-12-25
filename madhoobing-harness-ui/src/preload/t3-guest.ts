// F175: the preload of the T3 Code page in the chat column. It runs sandboxed in its own world,
// so the page cannot see it or call it. A click on a file link in a reply of the agent opens the
// Files panel of Harness at the line, in place of the T3 Code file panel. A Cmd or Ctrl click
// keeps T3 Code's own behavior. The keys of the app that have no use in a text box (shared/rail.ts)
// go to the app, so that they work also while the user types in the chat.
//
// Brittle: T3 Code 0.1.16 renders a file link as an anchor with `data-markdown-copy` (or the
// class `chat-markdown-file-link`) and the path in its href. That is not a public API. When it
// changes, a click does what T3 Code does, and nothing else breaks.
import { ipcRenderer } from 'electron'
import { appKey } from '../shared/rail.js'
import { fileLink } from '../shared/t3.js'

window.addEventListener(
  'click',
  (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element | null)?.closest?.('a[data-markdown-copy],a.chat-markdown-file-link')
    const href = a?.getAttribute('href')
    // A link to another chat is a path that starts as the path of this one does. T3 Code opens it.
    const link = href && !href.startsWith(`/${location.pathname.split('/')[1]}/`) ? fileLink(href) : null
    if (!link) return
    e.preventDefault()
    e.stopImmediatePropagation()
    ipcRenderer.sendToHost('t3:file', link)
  },
  true,
)

window.addEventListener(
  'keydown',
  (e) => {
    const { key, code, metaKey, ctrlKey, altKey, shiftKey } = e
    const k = { key, code, metaKey, ctrlKey, altKey, shiftKey }
    if (!e.isTrusted || !appKey(k, process.platform === 'darwin')) return
    e.preventDefault()
    e.stopImmediatePropagation()
    ipcRenderer.sendToHost('t3:key', k)
  },
  true,
)
