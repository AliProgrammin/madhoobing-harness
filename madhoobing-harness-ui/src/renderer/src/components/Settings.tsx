// The settings of the app, in one menu under the gear of the top bar. Each one is a choice that shows
// what it is now.
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../icons'
import { useStore } from '../store'
import { ChatSelect } from '../workspace/T3Chat'
import { useCover } from '../cover'
import './settings.css'

export function Settings(): React.JSX.Element {
  const { browserOutside, notifyFinished, set, warn } = useStore()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const web = window.harness.platform === 'web'
  useCover(open)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent): void => {
      if (!(e.target instanceof Node) || !box.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      box.current?.querySelector('button')?.focus()
    }
    addEventListener('mousedown', away, true)
    addEventListener('keydown', onKey, true)
    return () => {
      removeEventListener('mousedown', away, true)
      removeEventListener('keydown', onKey, true)
    }
  }, [open])
  return (
    <div className="settings" ref={box}>
      <button className="iconbtn" aria-label="Settings" title="Settings" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="gear" size={16} />
      </button>
      {open && (
        <div className="settings-menu" role="dialog" aria-label="Settings">
          {web ? (
            <form method="post" action="/logout">
              <button className="btn" type="submit"><Icon name="out" size={14} /> Sign out</button>
            </form>
          ) : (
            <>
              <label>
                Chat
                <ChatSelect />
              </label>
              <label>
                Web pages open in
                <select
                  value={browserOutside ? 'outside' : 'app'}
                  onChange={(e) => void window.harness.browser.setOutside(e.target.value === 'outside').then((r) => (r.ok ? set('browserOutside', r.data) : warn(r.error)))}
                >
                  <option value="app">The Browser tab</option>
                  <option value="outside">My own browser</option>
                </select>
              </label>
              <label>
                Notify me when an agent
                <select
                  value={notifyFinished ? 'both' : 'waits'}
                  onChange={(e) => void window.harness.notify.setFinished(e.target.value === 'both').then((r) => (r.ok ? set('notifyFinished', r.data) : warn(r.error)))}
                >
                  <option value="waits">waits for me</option>
                  <option value="both">waits or finishes</option>
                </select>
              </label>
            </>
          )}
        </div>
      )}
    </div>
  )
}
