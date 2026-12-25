// F175: the preload of the T3 Code page in the chat column. It runs sandboxed in its own world,
// so the page cannot see it or call it. A click on a file link in a reply of the agent opens the
// Files panel of Harness at the line, in place of the T3 Code file panel. A Cmd or Ctrl click
// keeps T3 Code's own behavior.
//
// Brittle: T3 Code 0.1.16 renders a file link as an anchor with `data-markdown-copy` (or the
// class `chat-markdown-file-link`) and the path in its href. That is not a public API. When it
// changes, a click does what T3 Code does, and nothing else breaks.
import { ipcRenderer } from 'electron'
import { fileLink } from '../shared/t3.js'

window.addEventListener(
  'click',
  (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element | null)?.closest?.('a[data-markdown-copy],a.chat-markdown-file-link')
    const href = a?.getAttribute('href')
    const link = href ? fileLink(href) : null
    if (!link) return
    e.preventDefault()
    e.stopImmediatePropagation()
    ipcRenderer.sendToHost('t3:file', link)
  },
  true,
)
