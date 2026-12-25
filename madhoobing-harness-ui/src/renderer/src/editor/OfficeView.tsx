// A deck, a sheet, a document or a video in the Office editor (core/office.ts). The user points at a part
// and writes what must change. The chat that is open in the project does it in the real file, and the page
// follows the file.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { OfficePage } from '@shared/office'
import { askMessage, officeMessage } from '@shared/office'
import { useStore } from '../store'
import { askOpenChat } from '../workspace/chats'

let known: Promise<boolean> | null = null

/** True when this app has the editor. Null until the main process said so. */
export function useOffice(): boolean | null {
  const [has, setHas] = useState<boolean | null>(null)
  useEffect(() => {
    known ??= window.harness.files.canEdit().then((r) => r.ok && r.data)
    void known.then(setHas)
  }, [])
  return has
}

/* A page keeps its place, its selection and a half typed cell while the user looks at another file: its
   frame moves out of the view, and not out of the window. `moveBefore` moves a frame with no reload. */
interface Kept {
  frame: HTMLIFrameElement
  page: OfficePage
  /** Set while the page does not show: it closes after 5 minutes. */
  timer?: ReturnType<typeof setTimeout>
}
const kept = new Map<string, Kept>()
const MOST = 4
let away: HTMLElement | null = null

function move(to: HTMLElement, frame: HTMLIFrameElement): void {
  if (frame.isConnected && 'moveBefore' in to) (to.moveBefore as (n: Node, c: null) => void)(frame, null)
  else to.append(frame)
}

function drop(key: string): void {
  const k = kept.get(key)
  if (!k) return
  clearTimeout(k.timer)
  k.frame.remove()
  kept.delete(key)
}

function rest(key: string): void {
  const k = kept.get(key)
  if (!k) return
  if (!away) {
    away = document.createElement('div')
    away.className = 'office-away'
    document.body.append(away)
  }
  // It keeps its size, so that nothing in it moves.
  const { offsetWidth, offsetHeight } = k.frame
  Object.assign(k.frame.style, { width: `${offsetWidth}px`, height: `${offsetHeight}px` })
  move(away, k.frame)
  k.timer = setTimeout(() => drop(key), 5 * 60_000)
  // The one that waits longest goes first.
  kept.delete(key)
  kept.set(key, k)
  const waiting = [...kept].filter(([, x]) => x.timer)
  for (const [old] of waiting.slice(0, Math.max(0, waiting.length - MOST))) drop(old)
}

/** `place` is the side of the editor: the same file can show on both. `onUse`: the user works in the page. */
export function OfficeView({ folder, path, name, place, onUse }: { folder: string; path: string; name: string; place: number; onUse: () => void }): React.JSX.Element {
  const key = `${folder}:${place}:${path}`
  const box = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState<OfficePage | null>(() => kept.get(key)?.page ?? null)
  const [error, setError] = useState<string | null>(null)
  const use = useRef(onUse)
  use.current = onUse

  useEffect(() => {
    if (page || error) return
    let live = true
    void window.harness.files.edit(folder, path).then((r) => {
      if (!live) return
      if (r.ok) setPage(r.data)
      else setError(r.error)
    })
    return () => {
      live = false
    }
  }, [folder, path, page, error])

  useLayoutEffect(() => {
    if (!page || !box.current) return
    let k = kept.get(key)
    if (k) {
      clearTimeout(k.timer)
      k.timer = undefined
      k.frame.removeAttribute('style')
    } else {
      const frame = document.createElement('iframe')
      frame.className = 'frame'
      frame.title = name
      frame.allow = 'clipboard-read; clipboard-write; fullscreen'
      frame.src = page.url
      kept.set(key, (k = { frame, page }))
    }
    move(box.current, k.frame)
    return () => rest(key)
  }, [key, page, name])

  useEffect(() => {
    if (!page) return
    const frame = (): HTMLIFrameElement | undefined => kept.get(key)?.frame
    const onMessage = async (e: MessageEvent): Promise<void> => {
      const el = frame()
      if (!el || e.source !== el.contentWindow || e.origin !== new URL(page.url).origin) return
      const m = officeMessage(e.data)
      if (m?.type === 'key') el.dispatchEvent(new KeyboardEvent('keydown', { ...m, bubbles: true, cancelable: true }))
      // A click in the page is a click in this side of the editor, and it closes an open menu.
      if (m?.type === 'focus') {
        for (const type of ['pointerdown', 'mousedown']) el.dispatchEvent(new MouseEvent(type, { bubbles: true }))
        use.current()
      }
      if (m?.type !== 'ask') return
      const failed = await askOpenChat(useStore.getState().openId ?? folder, askMessage(m, page.tool))
      el.contentWindow?.postMessage({ source: 'office-host', type: 'asked', ...(failed ? { error: failed } : {}) }, e.origin)
    }
    const listen = (e: MessageEvent): void => void onMessage(e)
    window.addEventListener('message', listen)
    const off = window.harness.on('office:stopped', () => {
      for (const old of [...kept.keys()]) drop(old)
      setPage(null)
      setError('The editor stopped. What you changed before is in the file.')
    })
    return () => {
      window.removeEventListener('message', listen)
      off()
    }
  }, [key, page, folder])

  return (
    <div className="office" ref={box}>
      {error && (
        <div className="state">
          <h3>{name} does not show</h3>
          <p>{error}</p>
          <div className="state-acts">
            <button className="btn btn-primary" onClick={() => setError(null)}>Open it again</button>
          </div>
        </div>
      )}
    </div>
  )
}
