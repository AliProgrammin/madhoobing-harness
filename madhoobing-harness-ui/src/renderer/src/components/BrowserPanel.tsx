import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { Project } from '@shared/types'

type Line = { level: string; text: string; source: string; line: number }

/** The viewport is a hole in the renderer. A native Chromium view sits over it, so the
 *  slot below has to report its rect on every layout change or the two drift apart. */
export function BrowserPanel({ project }: { project: Project }): React.JSX.Element {
  const say = useStore((s) => s.say)
  // A native view cannot be drawn under HTML, so while something is over the app the page
  // steps aside and comes back when it closes.
  const covered = useStore((s) => s.palette || s.creating || s.modal)
  const slot = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState('')
  const [typed, setTyped] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [showConsole, setShowConsole] = useState(true)

  useEffect(() => {
    const place = (): void => {
      const el = slot.current
      if (!el || covered) return
      const r = el.getBoundingClientRect()
      void window.harness.preview.show({ x: r.x, y: r.y, width: r.width, height: r.height }, '')
    }
    if (covered) void window.harness.preview.hide()
    else place()
    const ro = new ResizeObserver(place)
    if (slot.current) ro.observe(slot.current)
    window.addEventListener('resize', place)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', place)
      void window.harness.preview.hide()
    }
  }, [showConsole, covered])

  useEffect(() => {
    const pull = async (): Promise<void> => {
      const r = await window.harness.preview.console()
      if (r.ok) setLines(r.data)
    }
    void pull()
    return window.harness.on('preview:console', () => void pull())
  }, [])

  useEffect(() => window.harness.on('preview:url', (u: string) => { setUrl(u); setTyped(u) }), [])

  // The page can already be loaded before this panel exists - an agent handing a url over
  // opens it, then this mounts. Ask what is showing rather than assuming a default.
  useEffect(() => {
    void window.harness.preview.current().then((r) => {
      if (r.ok && r.data) {
        setUrl(r.data)
        setTyped(r.data)
      }
    })
  }, [])

  const go = (target: string): void => {
    const full = /^[a-z]+:\/\//i.test(target) || target.startsWith('file://') ? target : `http://${target}`
    setUrl(full)
    void window.harness.preview.navigate(full)
  }

  const errors = lines.filter((l) => l.level === 'error').length
  const warns = lines.filter((l) => l.level === 'warn').length

  return (
    <div className="br">
      <div className="br-bar">
        <button className="iconbtn" title="Back" onClick={() => void window.harness.preview.back()}>
          <Icon name="back" size={14} />
        </button>
        <button
          className="iconbtn"
          title="Reload"
          onClick={() => {
            setLines([])
            void window.harness.preview.reload()
          }}
        >
          <Icon name="reload" size={14} />
        </button>
        <form
          className="url"
          onSubmit={(e) => {
            e.preventDefault()
            go(typed)
          }}
          style={{ display: 'flex' }}
        >
          <Icon name="lock" size={11} />
          <input
            value={typed}
            placeholder="Type a url, or hand one over from an agent"
            onChange={(e) => setTyped(e.target.value)}
            spellCheck={false}
            style={{
              flex: 1,
              background: 'none',
              border: 0,
              outline: 'none',
              font: '12px var(--f-mono)',
              color: 'var(--text-2)',
            }}
          />
        </form>
        <button
          className="btn btn-sm"
          title="Hand the console to the agent"
          onClick={() => {
            const text = lines
              .filter((l) => l.level === 'error' || l.level === 'warn')
              .map((l) => `${l.level}: ${l.text}${l.source ? ` (${l.source}:${l.line})` : ''}`)
              .join('\n')
            void navigator.clipboard.writeText(text || 'The console is clean.')
            say(errors + warns ? `${errors + warns} lines copied for the agent` : 'Console is clean')
          }}
        >
          <Icon name="send" size={12} />
          Send errors
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => void window.harness.preview.devtools()}>
          Devtools
        </button>
      </div>

      <div className="br-view" ref={slot}>
        {/* In the browser there is no native view to lay over this slot: the page is a
            plain frame here, and F021 makes it a full browser tab. */}
        {window.harness.platform === 'web' && url && !covered && (
          <iframe src={url} title="Preview" style={{ width: '100%', height: '100%', border: 0, background: '#fff' }} />
        )}
        {covered && (
          <div className="br-paused">
            <span className="dim3" style={{ fontSize: 12 }}>
              The page is behind this. It comes back when you close it.
            </span>
          </div>
        )}
      </div>

      {showConsole ? (
        <div className="br-console">
          <div className="cons-head">
            <span className="chip">Console</span>
            <span className="dim3" style={{ fontSize: 11.5 }}>
              {errors} error{errors === 1 ? '' : 's'} · {warns} warning{warns === 1 ? '' : 's'}
            </span>
            <div className="spacer" />
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setLines([])
                void window.harness.preview.clear()
              }}
            >
              Clear
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setShowConsole(false)}>
              Hide
            </button>
          </div>
          <div className="cons-body scroll">
            {lines.length ? (
              lines.map((l, i) => (
                <div className="cons-line" key={i}>
                  <span className={`lvl ${l.level === 'error' ? 'err' : l.level === 'warn' ? 'warn' : 'info'}`}>
                    {l.level}
                  </span>
                  <span>
                    {l.text}
                    {l.source ? ` — ${l.source}:${l.line}` : ''}
                  </span>
                </div>
              ))
            ) : (
              <div className="dim3">
                Nothing logged since the last load. Point the bar at {project.name}&apos;s app and drive it.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="dock-foot" style={{ borderTop: '1px solid var(--line)' }}>
          <button className="btn btn-sm btn-ghost" onClick={() => setShowConsole(true)}>
            Show console{errors ? ` · ${errors} errors` : ''}
          </button>
        </div>
      )}
    </div>
  )
}
