// A file that is not text, in its own look: a picture, a video, a PDF, a Word or an Excel file, and an
// HTML file as a page. The buttons and Cmd +, Cmd - and Cmd 0 zoom it. With the Office editor, a deck, a
// sheet and a document open there.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { stepZoom, zoomKey, type ZoomMove } from '@shared/zoom'
import type { Project } from '@shared/types'
import { CUTS, OFFICE } from '@shared/office'
import { ArtifactViewer, zoomable, type Artifact } from '../components/ArtifactViewer'
import { Icon } from '../icons'
import { useStore } from '../store'
import { Ic } from './bits'
import { keepTab, openAsText, type Doc, type Session } from './model'
import { OfficeView, useOffice } from './OfficeView'

/** An HTML file can show as a page too. */
export const PAGE = /\.html?$/i
const IMAGE = /\.(png|jpe?g|gif|webp|svg|avif|ico)$/i
const VIDEO = /\.(mp4|webm|mov|m4v)$/i
const DOCUMENT = /\.(pdf|docx|xlsx)$/i

export const canReveal = (): boolean => window.harness.platform !== 'web'
const size = (n: number): string => (n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`)

/** `active` is true while this file has the keys: its side of the editor is the last one used. */
export function Viewer({ s, doc, project, group, active }: { s: Session; doc: Doc; project: Project; group: number; active: boolean }): React.JSX.Element {
  const editor = useOffice()
  const [cutting, setCutting] = useState(false)
  const office = OFFICE.test(doc.name) || cutting
  const page = PAGE.test(doc.name)
  const seen = !doc.binary && (page || IMAGE.test(doc.name) || VIDEO.test(doc.name) || DOCUMENT.test(doc.name))
  const artifact = useMemo<Artifact>(
    () => ({
      name: doc.name,
      path: doc.path,
      ext: doc.ext.toLowerCase(),
      mtime: doc.stamp ?? 0,
      kind: page ? 'design' : IMAGE.test(doc.name) ? 'image' : VIDEO.test(doc.name) ? 'video' : 'other',
    }),
    [doc.name, doc.path, doc.ext, doc.stamp, page],
  )
  const zooms = seen && !(office && editor) && zoomable(artifact)
  const [zoom, setZoom] = useState(1)
  const zoomBy = useCallback((move: ZoomMove) => setZoom((z) => stepZoom(z, move)), [])

  // In the desktop app the menu owns these keys, so the main process sends them here while the
  // file shows. In a browser this handler takes them before the page zooms.
  useEffect(() => {
    if (!zooms || !active) return
    if (window.harness.platform !== 'web') {
      void window.harness.files.zoomKeys(true)
      const off = window.harness.on('artifact:zoom', (move: ZoomMove) => zoomBy(move))
      return () => {
        off()
        void window.harness.files.zoomKeys(false)
      }
    }
    // Before the keys of the workspace, and only the zoom key of this system.
    const mac = /Mac|iP/.test(navigator.platform)
    const onKey = (e: KeyboardEvent): void => {
      if (!(mac ? e.metaKey : e.ctrlKey) || e.altKey) return
      const move = zoomKey(e.key)
      if (!move) return
      e.preventDefault()
      zoomBy(move)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [zooms, active, zoomBy])

  const open = (): void => void window.harness.files.open(project.id, doc.path)
  if (office && editor !== false)
    return (
      <div className="g-state viewer">
        <div className="vbar">
          <span>{size(doc.size)}</span>
          <div className="acts">
            {cutting && <button className="btn btn-sm" onClick={() => setCutting(false)}>Back to the video</button>}
            <button className="btn btn-sm" onClick={open}>Open in its own app</button>
          </div>
        </div>
        {editor && <OfficeView folder={project.id} path={doc.path} name={doc.name} place={group} onUse={() => keepTab(s, doc.path)} />}
      </div>
    )
  if (!seen)
    return (
      <div className="g-state viewer">
        <div className="state">
          <div className="state-glyph">
            <Ic name="file" size={20} />
          </div>
          <h3>{doc.name} is not text</h3>
          <p>{`${doc.ext.replace('.', '').toUpperCase() || 'A file'}, ${size(doc.size)}. Open it in the app that owns it. It stays where it is on disk.`}</p>
          <div className="state-acts">
            <button className="btn btn-primary" onClick={open}>Open in its own app</button>
            {canReveal() && <button className="btn" onClick={() => void window.harness.files.reveal(project.id, doc.path)}>Reveal in Finder</button>}
            <button className="btn btn-ghost" onClick={() => void openAsText(s, doc.path)}>Open as text anyway</button>
          </div>
        </div>
      </div>
    )
  return (
    <div className="g-state viewer">
      <div className="vbar">
        <span>{doc.dirty ? 'The page as it was at the last save' : size(doc.size)}</span>
        <div className="acts">
          {zooms && (
            <div className="br-zoom">
              <button className="iconbtn" title="Zoom out (Cmd -)" aria-label="Zoom out" onClick={() => zoomBy('out')}><Icon name="minus" size={14} /></button>
              <button className="br-zoom-pct" title="Back to 100% (Cmd 0)" onClick={() => zoomBy('reset')}>{Math.round(zoom * 100)}%</button>
              <button className="iconbtn" title="Zoom in (Cmd +)" aria-label="Zoom in" onClick={() => zoomBy('in')}><Icon name="plus" size={14} /></button>
            </div>
          )}
          {editor && CUTS.test(doc.name) && <button className="btn btn-sm" title="Cut parts out, or join it with other videos. The result is a new file." onClick={() => setCutting(true)}>Cut or join</button>}
          {page && (
            <button className="btn btn-sm" title="Open this page in the browser" onClick={() => void openPageFile(project, doc)}>
              <Icon name="globe" size={12} /> Open in the browser
            </button>
          )}
          <button className="btn btn-sm" onClick={open}>Open in its own app</button>
        </div>
      </div>
      <ArtifactViewer key={`${doc.path}:${doc.stamp ?? 0}`} project={project} artifact={artifact} zoom={zoom} onZoom={zoomBy} />
    </div>
  )
}

/** The page in the Browser tab, or in the default browser of the user. */
async function openPageFile(project: Project, doc: Doc): Promise<void> {
  const { openInBrowser, warn } = useStore.getState()
  const r = await window.harness.files.read(project.id, doc.path)
  if (!r.ok) return warn(r.error)
  await openInBrowser(r.data.url, project.id)
}
