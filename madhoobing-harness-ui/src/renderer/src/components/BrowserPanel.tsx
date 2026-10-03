import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { Project } from '@shared/types'

type Line = { level: string; text: string; source: string; line: number }

/** The viewport is a hole in the renderer. A native Chromium view sits over it, so the
 *  slot below has to report its rect on every layout change or the two drift apart.
 *  In the browser there is no native view: the slot holds a frame, and this panel is the
 *  frame's address bar, history and reload. */
export function BrowserPanel({ project }: { project: Project }): React.JSX.Element {
  const say = useStore((s) => s.say)
  const web = window.harness.platform === 'web'
  // A native view cannot be drawn under HTML, so while something is over the app the page
  // steps aside and comes back when it closes.
  const covered = useStore((s) => s.palette || s.creating || s.modal)
  const slot = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState('')
  const [typed, setTyped] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [showConsole, setShowConsole] = useState(true)
  /** The page's own zoom. The host holds it, so the keys, the wheel and a pinch on the page
   *  move this percent as well as the buttons do. */
  const [zoom, setZoom] = useState(1)
  const frame = useRef<HTMLIFrameElement>(null)
  const at = useRef('')
  const past = useRef<string[]>([])

  /** Where the frame is. Project pages and previews come from the content origin, another
   *  origin, so the frame's own location is closed to us: this is the url it was sent to,
   *  or the one the server saw it follow. */
  const shown = useRef('')

  /** The bar and the frame follow a url. The frame's src is set by hand: React setting it
   *  again would reload a page the frame reached by itself. */
  const land = (u: string, remember = true): void => {
    if (remember && at.current && u !== at.current) past.current.push(at.current)
    at.current = u
    setUrl(u)
    setTyped(u)
    const f = frame.current
    const full = new URL(u, location.href).href
    if (f && shown.current !== full) {
      f.src = u
      shown.current = full
    }
  }

  /** A link followed inside the frame: the server saw the frame ask for the page, and says
   *  where it went. */
  const followed = (): void => {
    void window.harness.preview.current().then((r) => {
      if (!r.ok || !r.data || r.data === at.current) return
      shown.current = new URL(r.data, location.href).href
      land(r.data)
    })
  }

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

  useEffect(() => window.harness.on('preview:url', (u: string) => land(u)), [])

  useEffect(() => {
    void window.harness.preview.zoom().then((r) => r.ok && setZoom(r.data))
    return window.harness.on('preview:zoom', (z: number) => setZoom(z))
  }, [])

  // The page can already be loaded before this panel exists - an agent handing a url over
  // opens it, then this mounts. Ask what is showing rather than assuming a default.
  useEffect(() => {
    void window.harness.preview.current().then((r) => {
      if (r.ok && r.data) land(r.data, false)
    })
  }, [])

  const go = (target: string): void => {
    const full = /^[a-z]+:\/\//i.test(target) || target.startsWith('file://') || target.startsWith('/') ? target : `http://${target}`
    setUrl(full)
    void window.harness.preview.navigate(full)
  }

  const back = (): void => {
    if (!web) return void window.harness.preview.back()
    const prev = past.current.pop()
    if (!prev) return
    land(prev, false)
    void window.harness.preview.navigate(prev)
  }

  const reload = (): void => {
    setLines([])
    if (!web) return void window.harness.preview.reload()
    const f = frame.current
    if (!f) return
    try {
      f.contentWindow!.location.reload()
    } catch {
      // Another origin: the frame's location is closed to us, so load its url again.
      f.src = at.current
    }
  }

  const errors = lines.filter((l) => l.level === 'error').length
  const warns = lines.filter((l) => l.level === 'warn').length

  return (
    <div className="br">
      <div className="br-bar">
        <button className="iconbtn" title="Back" onClick={back}>
          <Icon name="back" size={14} />
        </button>
        <button className="iconbtn" title="Reload" onClick={reload}>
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
        <div className="br-zoom">
          <button className="iconbtn" title="Zoom out" onClick={() => void window.harness.preview.zoom('out')}>
            <Icon name="minus" size={14} />
          </button>
          <button className="br-zoom-pct" title="Reset to 100%" onClick={() => void window.harness.preview.zoom('reset')}>
            {Math.round(zoom * 100)}%
          </button>
          <button className="iconbtn" title="Zoom in" onClick={() => void window.harness.preview.zoom('in')}>
            <Icon name="plus" size={14} />
          </button>
        </div>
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
        {/* The frame is laid out at the size the page sees and scaled to fill the slot, which
            is what a zoom is. The browser's own zoom (Cmd +, Ctrl + wheel) covers the whole app. */}
        {web && (
          <iframe
            ref={frame}
            title="Preview"
            onLoad={followed}
            style={{
              width: `${100 / zoom}%`,
              height: `${100 / zoom}%`,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
              border: 0,
              background: '#fff',
            }}
          />
        )}
        {!web && covered && (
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
