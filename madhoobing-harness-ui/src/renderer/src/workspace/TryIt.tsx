// The Try it steps of a slice beside the Browser (D250, D251). The user checks a slice by trying it, so
// its steps, what must be true, and its evidence (screenshots, videos and logs) show next to the running
// app. A link in the steps opens in the Browser. All of it follows the slice file.
import { useEffect, useMemo, useState } from 'react'
import type { Project } from '@shared/types'
import { textProof, tryView, type ProofFile } from '@shared/tryit'
import { workState } from '@shared/work'
import { useStore } from '../store'
import { Icon } from '../icons'
import { markdown } from '../sanitize'
import { openInFiles, openPage, stopTrying } from './chats'

/** One evidence file: a picture or a video shows, a log shows its text. */
function Proof({ projectId, file }: { projectId: string; file: ProofFile }): React.JSX.Element {
  const [shown, setShown] = useState<{ url: string; text: string | null } | null>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let live = true
    setShown(null)
    setMissing(false)
    void window.harness.files.read(projectId, file.path).then((r) => {
      if (!live) return
      if (r.ok) setShown({ url: r.data.url, text: r.data.text })
      else setMissing(true)
    })
    return () => {
      live = false
    }
  }, [projectId, file.path])
  const text = textProof(file.path) ? shown?.text : null
  return (
    <li className="mw-proof" data-kind={file.kind}>
      <div className="mw-row">
        <button className="mw-proof-path" title={`Open ${file.path} in Files`} disabled={missing} onClick={() => openInFiles(projectId, file.path)}>
          <Icon name="file" size={12} /> {file.path.slice(file.path.lastIndexOf('/') + 1)}
        </button>
      </div>
      {file.shows && <small>{file.shows}</small>}
      {missing ? (
        <small className="mw-proof-missing">The file is not on the disk: {file.path}</small>
      ) : shown && file.kind === 'image' ? (
        <img src={shown.url} alt={file.shows || file.path} />
      ) : shown && file.kind === 'video' ? (
        <video src={shown.url} controls preload="metadata" />
      ) : text ? (
        <pre>{text.length > 6000 ? `${text.slice(0, 6000)}\n...` : text}</pre>
      ) : null}
    </li>
  )
}

export function TryIt({ project, id }: { project: Project; id: string }): React.JSX.Element {
  const item = useStore((s) => s.states[project.id]?.work.find((w) => w.id === id) ?? null)
  const view = useMemo(() => tryView(item?.body ?? ''), [item?.body])
  // A link in the steps opens in the Browser beside them.
  const follow = (e: React.MouseEvent): void => {
    const a = (e.target as HTMLElement).closest('a')
    if (!a) return
    e.preventDefault()
    const href = a.getAttribute('href') ?? ''
    if (/^https?:\/\//i.test(href)) void openPage(project.id, href)
  }
  return (
    <aside className="mw-try" aria-label={`Try it${item ? `: ${item.title}` : ''}`} data-id={id}>
      <div className="mw-try-head">
        <Icon name="eye" size={14} />
        <b>Try it</b>
        {item && <small className="mw-try-state">{workState(item)}</small>}
        <button className="mw-try-close mw-end" aria-label="Close Try it" title="Close Try it" onClick={() => stopTrying(project.id)}>
          <Icon name="x" size={14} />
        </button>
      </div>
      {!item ? (
        <p className="mw-try-none">This slice is not in the project any more.</p>
      ) : (
        <div className="mw-try-body">
          <h3>{item.title}</h3>
          <button className="mw-try-file" onClick={() => openInFiles(project.id, item.path)}>
            <Icon name="file" size={12} /> Open the slice in Files
          </button>
          {view.steps && (
            <section>
              <h4>Steps</h4>
              <div className="mw-try-steps" onClick={follow} dangerouslySetInnerHTML={{ __html: markdown(view.steps) }} />
            </section>
          )}
          {view.examples && (
            <section>
              <h4>Examples to try</h4>
              <div className="mw-try-steps" onClick={follow} dangerouslySetInnerHTML={{ __html: markdown(view.examples) }} />
            </section>
          )}
          {!view.steps && !view.examples && <p className="mw-try-none">This slice has no steps to try yet.</p>}
          {view.doneWhen.length > 0 && (
            <section>
              <h4>Done when</h4>
              <ul className="mw-try-done">
                {view.doneWhen.map((d, i) => (
                  <li key={i} data-checked={d.checked || undefined}>
                    <span className="mw-try-box" aria-label={d.checked ? 'Done' : 'Not done yet'}>
                      {d.checked && <Icon name="check" size={10} width={2.6} />}
                    </span>
                    <span>{d.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h4>Evidence</h4>
            {view.files.length > 0 && (
              <ul className="mw-try-proof">
                {view.files.map((f) => <Proof key={f.path} projectId={project.id} file={f} />)}
              </ul>
            )}
            {view.notes.length > 0 && <ul className="mw-try-notes">{view.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
            {!view.files.length && !view.notes.length && <p className="mw-try-none">No evidence yet. The agent adds it when it checks the slice.</p>}
          </section>
        </div>
      )}
    </aside>
  )
}
