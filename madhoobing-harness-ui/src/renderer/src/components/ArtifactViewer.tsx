import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../icons'
import { useWindow } from '../window'
import { clean, markdown } from '../sanitize'
import { FRAME_ZOOM, anchorScroll, spotShift, stepZoom, wheelStep, zoomKey, type ZoomMove } from '@shared/zoom'
import type { Artifact, OfficeDoc, Project } from '@shared/types'

const KB = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`)
const MARKDOWN = /\.(md|markdown)$/i
const OFFICE = new Set(['.docx', '.xlsx'])
/** Rows an Excel sheet shows before you ask for the rest. */
const ROWS = 500
/** Lines a text file shows before you ask for the rest. */
const LINES = 5000
/** A code line's height and the gutter before it, from `.code` in styles.css. */
const LINE = 12 * 1.7
const GUTTER = 54

/** A pdf keeps the zoom of Chromium's own viewer. Every other artifact zooms in the viewer. */
export const zoomable = (artifact: Artifact): boolean => artifact.ext !== '.pdf'

/** Where a zoom keeps still, in window coordinates. */
type Point = { x: number; y: number }

/** One artifact, drawn the way its format asks for: a page or a pdf in a frame, a Word or
 *  Excel file after the main process converted it, text as markdown, json or code, images
 *  and video as themselves. A format with no viewer says so and offers the OS.
 *
 *  `zoom` is the artifact's own zoom; the panel holds it, and `onZoom` asks it to move. A Cmd
 *  or Ctrl wheel and a pinch zoom here, and keep the point under the pointer still. A button
 *  or a key keeps the middle still. The scroll box that zooms carries `data-zoom-scroll`; a
 *  framed page zooms itself, when the viewer posts it the factor. */
export function ArtifactViewer({
  project,
  artifact,
  zoom,
  onZoom,
}: {
  project: Project
  artifact: Artifact
  zoom: number
  onZoom: (move: ZoomMove) => void
}): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const anchor = useRef<Point | null>(null)
  const shown = useRef(zoom)
  /** The element under the anchor, and where in it, read from the layout before the zoom. */
  const spot = useRef<{ el: Element; fx: number; fy: number } | null>(null)
  const pinch = useRef({ pending: 0, at: 0 })
  const zooms = zoomable(artifact)

  /** A Cmd or Ctrl wheel or a pinch, in steps; a pause starts a new gesture. */
  const wheel = useCallback(
    (deltaY: number, at: Point) => {
      const now = Date.now()
      const r = wheelStep(now - pinch.current.at > 300 ? 0 : pinch.current.pending, deltaY)
      pinch.current = { pending: r.pending, at: now }
      if (!r.step || stepZoom(zoom, r.step) === zoom) return
      anchor.current = at
      onZoom(r.step)
    },
    [zoom, onZoom],
  )

  useEffect(() => {
    const el = host.current
    if (!el || !zooms) return
    // Not React's onWheel: that one is passive, and the page must not zoom or scroll too.
    const on = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      wheel(e.deltaY, { x: e.clientX, y: e.clientY })
    }
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [zooms, wheel])

  // The render that brings a new zoom is the last moment the old layout is on screen, so the
  // element under the anchor is read here. Text wraps again at the new zoom, and the element
  // is what the anchor must follow.
  if (zoom !== shown.current && !spot.current) {
    const box = host.current?.querySelector<HTMLElement>('[data-zoom-scroll]')
    const r = box?.getBoundingClientRect()
    const at = anchor.current ?? (r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null)
    const el = at && document.elementFromPoint(at.x, at.y)
    if (box && el && el !== box && box.contains(el)) {
      const e = el.getBoundingClientRect()
      spot.current = { el, fx: e.width ? (at.x - e.x) / e.width : 0, fy: e.height ? (at.y - e.y) / e.height : 0 }
    }
  }

  // After the content took its new size: scroll so the anchor stays where it was.
  useLayoutEffect(() => {
    const from = shown.current
    const at = anchor.current
    const was = spot.current
    shown.current = zoom
    anchor.current = null
    spot.current = null
    const el = host.current
    if (from === zoom || !el) return
    const frame = el.querySelector('iframe')
    const box = frame ?? el.querySelector<HTMLElement>('[data-zoom-scroll]')
    if (!box) return
    const r = box.getBoundingClientRect()
    const x = at ? at.x - r.left : r.width / 2
    const y = at ? at.y - r.top : r.height / 2
    if (frame) return frame.contentWindow?.postMessage({ type: FRAME_ZOOM, zoom, x, y }, '*')
    if (was?.el.isConnected) {
      const d = spotShift(was.el.getBoundingClientRect(), was.fx, was.fy, { x: r.x + x, y: r.y + y })
      box.scrollLeft += d.x
      box.scrollTop += d.y
      return
    }
    box.scrollLeft = anchorScroll(box.scrollLeft, x, from, zoom)
    box.scrollTop = anchorScroll(box.scrollTop, y, from, zoom)
  }, [zoom])

  return (
    <div ref={host} className="fill" style={{ display: 'flex', minHeight: 0 }}>
      {artifact.kind === 'design' || artifact.ext === '.pdf' ? (
        <Frame project={project} artifact={artifact} zoom={zoom} onWheel={wheel} onZoom={onZoom} />
      ) : OFFICE.has(artifact.ext) ? (
        <Office project={project} artifact={artifact} zoom={zoom} />
      ) : (
        <Plain project={project} artifact={artifact} zoom={zoom} onZoom={onZoom} />
      )}
    </div>
  )
}

function Frame({
  project,
  artifact,
  zoom,
  onWheel,
  onZoom,
}: {
  project: Project
  artifact: Artifact
  zoom: number
  onWheel: (deltaY: number, at: Point) => void
  onZoom: (move: ZoomMove) => void
}): React.JSX.Element {
  const ref = useRef<HTMLIFrameElement>(null)
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    setUrl('')
    void window.harness.files.frame(project.id, artifact.path).then((r) => {
      if (!live) return
      if (r.ok) setUrl(r.data)
      else setErr(r.error)
    })
    return () => {
      live = false
    }
  }, [project.id, artifact.path])
  // The page's script sends its Cmd or Ctrl wheel, its pinch and its zoom keys here. Only
  // this frame's own window counts: its origin is opaque, so the source is the check.
  useEffect(() => {
    const got = (e: MessageEvent): void => {
      const f = ref.current
      const d = e.data
      if (!f || e.source !== f.contentWindow || d?.type !== FRAME_ZOOM) return
      if (typeof d.key === 'string') {
        const move = zoomKey(d.key)
        if (move) onZoom(move)
        return
      }
      if (![d.wheel, d.x, d.y].every(Number.isFinite)) return
      const r = f.getBoundingClientRect()
      onWheel(d.wheel, { x: r.left + d.x, y: r.top + d.y })
    }
    window.addEventListener('message', got)
    return () => window.removeEventListener('message', got)
  }, [onWheel, onZoom])
  if (err) return <Refused what={err} />
  if (!url) return <></>
  // A page from the project runs in its own opaque origin: it can draw, and it cannot
  // reach this window or the bridge. A reload starts it at 100%, so it hears the zoom again.
  // A pdf is drawn by Chromium's own viewer.
  return artifact.kind === 'design' ? (
    <iframe
      ref={ref}
      className="frame"
      src={url}
      title={artifact.name}
      sandbox="allow-scripts"
      onLoad={(e) => e.currentTarget.contentWindow?.postMessage({ type: FRAME_ZOOM, zoom, x: 0, y: 0 }, '*')}
    />
  ) : (
    <iframe className="frame" src={url} title={artifact.name} />
  )
}

function Office({ project, artifact, zoom }: { project: Project; artifact: Artifact; zoom: number }): React.JSX.Element {
  const [doc, setDoc] = useState<OfficeDoc | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    setDoc(null)
    void window.harness.files.office(project.id, artifact.path).then((r) => {
      if (!live) return
      if (r.ok) setDoc(r.data)
      else setErr(r.error)
    })
    return () => {
      live = false
    }
  }, [project.id, artifact.path])
  if (err) return <Refused what={err} />
  if (!doc) return <></>
  if (doc.kind === 'docx')
    return (
      <div className="scroll fill" data-zoom-scroll style={{ padding: '20px 30px' }}>
        <div className="doc" style={{ zoom }} dangerouslySetInnerHTML={{ __html: clean(doc.html) }} />
      </div>
    )
  return <Sheets sheets={doc.sheets} zoom={zoom} />
}

/** A column's letter, the way the sheet itself names it: A to Z, then AA. */
function letter(i: number): string {
  let s = ''
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s
  return s
}

function Sheets({ sheets, zoom }: { sheets: { name: string; rows: string[][] }[]; zoom: number }): React.JSX.Element {
  const [tab, setTab] = useState(0)
  const [all, setAll] = useState(false)
  const sheet = sheets[tab] ?? sheets[0]
  const rows = all ? sheet.rows : sheet.rows.slice(0, ROWS)
  const cols = Math.max(1, ...sheet.rows.map((r) => r.length))
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {sheets.length > 1 && (
        <div className="sheet-tabs">
          <div className="seg">
            {sheets.map((s, i) => (
              <button
                key={s.name}
                aria-pressed={i === tab}
                onClick={() => {
                  setTab(i)
                  setAll(false)
                }}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="scroll fill" data-zoom-scroll style={{ overflowX: 'auto', padding: '14px 16px 30px' }}>
        <table className="sheet" style={{ zoom }}>
          <thead>
            <tr>
              <th />
              {Array.from({ length: cols }, (_, c) => <th key={c}>{letter(c)}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <th>{i + 1}</th>
                {Array.from({ length: cols }, (_, c) => <td key={c}>{r[c] ?? ''}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!all && sheet.rows.length > ROWS && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
            <span className="dim3" style={{ fontSize: 12 }}>
              First {ROWS} of {sheet.rows.length} rows
            </span>
            <button className="btn btn-sm" onClick={() => setAll(true)}>
              Show all {sheet.rows.length} rows
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Plain({
  project,
  artifact,
  zoom,
  onZoom,
}: {
  project: Project
  artifact: Artifact
  zoom: number
  onZoom: (move: ZoomMove) => void
}): React.JSX.Element {
  const [got, setGot] = useState<{ text: string | null; url: string } | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    setGot(null)
    void window.harness.files.read(project.id, artifact.path).then((r) => {
      if (!live) return
      if (r.ok) setGot(r.data)
      else setErr(r.error)
    })
    return () => {
      live = false
    }
  }, [project.id, artifact.path])
  if (err) return <Refused what={err} />
  if (!got) return <></>
  if (artifact.kind === 'image' || artifact.kind === 'video')
    return <Media kind={artifact.kind} url={got.url} name={artifact.name} zoom={zoom} onZoom={onZoom} />
  if (got.text !== null) return <Text text={got.text} artifact={artifact} zoom={zoom} />
  return (
    <div className="empty" style={{ marginTop: 60 }}>
      <div className="empty-glyph">
        <Icon name="file" size={20} />
      </div>
      <h3>{artifact.name}</h3>
      <p>
        {artifact.ext.slice(1) || 'This file'} · {KB(artifact.size)}. No viewer for it here yet: open it in
        the app that owns it, and it stays where it is on disk.
      </p>
      <button className="btn btn-sm" onClick={() => void window.harness.files.open(project.id, artifact.path)}>
        Open elsewhere
      </button>
    </div>
  )
}

/** The space around an image or a video, on each side. */
const PAD = 24

/** An image or a video. At 100% it fits the pane: an image fits its width, a video the whole
 *  pane, and neither grows past its own size. The zoom scales that fit. A zoomed image moves
 *  with a drag, and a double click sets it back to fit. */
function Media({
  kind,
  url,
  name,
  zoom,
  onZoom,
}: {
  kind: 'image' | 'video'
  url: string
  name: string
  zoom: number
  onZoom: (move: ZoomMove) => void
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState<{ w: number; h: number } | null>(null)
  const [pane, setPane] = useState({ w: 0, h: 0 })
  const [dragging, setDragging] = useState(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setPane({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const room = { w: Math.max(1, pane.w - 2 * PAD), h: Math.max(1, pane.h - 2 * PAD) }
  const fit = own && pane.w ? Math.min(1, room.w / own.w, kind === 'video' ? room.h / own.h : 1) : 0
  const size = own && fit ? { width: own.w * fit * zoom, height: own.h * fit * zoom } : null
  const pans = kind === 'image' && !!size && (size.width > room.w + 0.5 || size.height > room.h + 0.5)

  const drag = (e: React.MouseEvent): void => {
    const el = box.current
    if (!pans || !el || e.button !== 0) return
    e.preventDefault()
    let x = e.clientX
    let y = e.clientY
    setDragging(true)
    const move = (m: MouseEvent): void => {
      el.scrollLeft -= m.clientX - x
      el.scrollTop -= m.clientY - y
      x = m.clientX
      y = m.clientY
    }
    const up = (): void => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      setDragging(false)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // Before its size is known, the file shows as it did before zoom: no wider than the pane.
  const style: React.CSSProperties = size
    ? { ...size, maxWidth: 'none', borderRadius: 8, flex: 'none' }
    : { maxWidth: '100%', maxHeight: kind === 'video' ? '100%' : undefined, borderRadius: 8 }
  return (
    <div ref={box} className="scroll fill" data-zoom-scroll style={{ background: 'var(--sunken)' }}>
      <div
        style={{
          display: 'grid',
          placeItems: 'center',
          boxSizing: 'border-box',
          padding: PAD,
          minWidth: '100%',
          minHeight: '100%',
          width: 'max-content',
        }}
      >
        {kind === 'image' ? (
          <img
            src={url}
            alt={name}
            draggable={false}
            onLoad={(e) => setOwn({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onMouseDown={drag}
            onDoubleClick={() => onZoom('reset')}
            style={{ ...style, cursor: pans ? (dragging ? 'grabbing' : 'grab') : undefined }}
          />
        ) : (
          <video
            key={url}
            src={url}
            controls
            onLoadedMetadata={(e) => setOwn({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })}
            style={style}
          />
        )}
      </div>
    </div>
  )
}

function Text({ text, artifact, zoom }: { text: string; artifact: Artifact; zoom: number }): React.JSX.Element {
  const html = useMemo(() => (MARKDOWN.test(artifact.name) ? markdown(text) : ''), [text, artifact.name])
  const lines = useMemo(() => {
    if (MARKDOWN.test(artifact.name)) return []
    if (artifact.ext === '.json')
      try {
        return JSON.stringify(JSON.parse(text), null, 2).split('\n')
      } catch {
        /* not json after all: shown as it is */
      }
    return text.split('\n')
  }, [text, artifact.ext, artifact.name])
  const [all, setAll] = useState(false)
  const shown = useMemo(() => (all || lines.length <= LINES ? lines : lines.slice(0, LINES)), [lines, all])
  if (html)
    return (
      <div className="scroll fill" data-zoom-scroll style={{ padding: '20px 30px' }}>
        <div className="doc" style={{ zoom }} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    )
  return <Code lines={shown} total={lines.length} zoom={zoom} onAll={() => setAll(true)} />
}

/** Lines with a gutter, windowed: a long line wraps in place, so its height is how many
 *  rows it takes at the pane's width, in the font's own character width. Each line is zoomed
 *  on its own, so it lays out in `width / zoom` of its own pixels and stands `zoom` times as
 *  tall; the spacers count the same. */
function Code({ lines, total, zoom, onAll }: { lines: string[]; total: number; zoom: number; onAll: () => void }): React.JSX.Element {
  const [charW, setCharW] = useState(7.2)
  const count = useCallback(() => lines.length, [lines])
  const heightOf = useCallback(
    (i: number, width: number) =>
      Math.max(1, Math.ceil(lines[i].length / Math.max(1, Math.floor((width / zoom - GUTTER) / charW)))) * LINE * zoom,
    [lines, charW, zoom],
  )
  const { ref, win } = useWindow(count, heightOf)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const cs = getComputedStyle(el)
    const c = document.createElement('canvas').getContext('2d')!
    c.font = `${cs.fontSize} ${cs.fontFamily}`
    setCharW(c.measureText('0').width)
  }, [ref])
  return (
    <div className="scroll fill code" data-zoom-scroll ref={ref}>
      <div style={{ height: win.top }} />
      {lines.slice(win.start, win.end).map((l, i) => (
        <div key={win.start + i} style={{ zoom }}>
          <span>{win.start + i + 1}</span>
          <span>{l}</span>
        </div>
      ))}
      <div style={{ height: win.bottom }} />
      {lines.length < total && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <span className="dim3" style={{ fontSize: 12 }}>
            First {lines.length} of {total} lines
          </span>
          <button className="btn btn-sm" onClick={onAll}>
            Show all {total} lines
          </button>
        </div>
      )}
    </div>
  )
}

function Refused({ what }: { what: string }): React.JSX.Element {
  return (
    <div className="empty" style={{ marginTop: 60 }}>
      <div className="empty-glyph">
        <Icon name="file" size={20} />
      </div>
      <h3>Could not open it</h3>
      <p>{what}</p>
    </div>
  )
}
