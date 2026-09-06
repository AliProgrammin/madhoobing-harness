import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Icon } from '../icons'
import { useWindow } from '../window'
import { clean, markdown } from '../sanitize'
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

/** One artifact, drawn the way its format asks for: a page or a pdf in a frame, a Word or
 *  Excel file after the main process converted it, text as markdown, json or code, images
 *  and video as themselves. A format with no viewer says so and offers the OS. */
export function ArtifactViewer({ project, artifact }: { project: Project; artifact: Artifact }): React.JSX.Element {
  if (artifact.kind === 'design' || artifact.ext === '.pdf') return <Frame project={project} artifact={artifact} />
  if (OFFICE.has(artifact.ext)) return <Office project={project} artifact={artifact} />
  return <Plain project={project} artifact={artifact} />
}

function Frame({ project, artifact }: { project: Project; artifact: Artifact }): React.JSX.Element {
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
  if (err) return <Refused what={err} />
  if (!url) return <></>
  // A page from the project runs in its own opaque origin: it can draw, and it cannot
  // reach this window or the bridge. A pdf is drawn by Chromium's own viewer.
  return artifact.kind === 'design' ? (
    <iframe className="frame" src={url} title={artifact.name} sandbox="allow-scripts" />
  ) : (
    <iframe className="frame" src={url} title={artifact.name} />
  )
}

function Office({ project, artifact }: { project: Project; artifact: Artifact }): React.JSX.Element {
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
      <div className="scroll fill" style={{ padding: '20px 30px' }}>
        <div className="doc" dangerouslySetInnerHTML={{ __html: clean(doc.html) }} />
      </div>
    )
  return <Sheets sheets={doc.sheets} />
}

/** A column's letter, the way the sheet itself names it: A to Z, then AA. */
function letter(i: number): string {
  let s = ''
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s
  return s
}

function Sheets({ sheets }: { sheets: { name: string; rows: string[][] }[] }): React.JSX.Element {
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
      <div className="scroll fill" style={{ overflowX: 'auto', padding: '14px 16px 30px' }}>
        <table className="sheet">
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

function Plain({ project, artifact }: { project: Project; artifact: Artifact }): React.JSX.Element {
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
  if (artifact.kind === 'image')
    return (
      <div className="scroll fill" style={{ display: 'grid', placeItems: 'center', padding: 24, background: 'var(--sunken)' }}>
        <img src={got.url} alt={artifact.name} style={{ maxWidth: '100%', borderRadius: 8 }} />
      </div>
    )
  if (artifact.kind === 'video')
    return (
      <div className="fill" style={{ display: 'grid', placeItems: 'center', padding: 24, background: 'var(--sunken)' }}>
        <video key={got.url} src={got.url} controls style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }} />
      </div>
    )
  if (got.text !== null) return <Text text={got.text} artifact={artifact} />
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

function Text({ text, artifact }: { text: string; artifact: Artifact }): React.JSX.Element {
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
      <div className="scroll fill" style={{ padding: '20px 30px' }}>
        <div className="doc" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    )
  return <Code lines={shown} total={lines.length} onAll={() => setAll(true)} />
}

/** Lines with a gutter, windowed: a long line wraps in place, so its height is how many
 *  rows it takes at the pane's width, in the font's own character width. */
function Code({ lines, total, onAll }: { lines: string[]; total: number; onAll: () => void }): React.JSX.Element {
  const [charW, setCharW] = useState(7.2)
  const count = useCallback(() => lines.length, [lines])
  const heightOf = useCallback(
    (i: number, width: number) => Math.max(1, Math.ceil(lines[i].length / Math.max(1, Math.floor((width - GUTTER) / charW)))) * LINE,
    [lines, charW],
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
    <div className="scroll fill code" ref={ref}>
      <div style={{ height: win.top }} />
      {lines.slice(win.start, win.end).map((l, i) => (
        <div key={win.start + i}>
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
