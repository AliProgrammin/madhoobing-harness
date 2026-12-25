// The archived chats of one project, with a way back for each.
import { useEffect, useRef, useState } from 'react'
import type { T3Archived } from '@shared/t3'
import { useCover } from '../cover'
import { ago } from '../editor/model'
import { AgentIcon, ProjectIcon } from '../marks'
import { useStore } from '../store'
import { projectOf } from '../workspace/Captain'
import { unarchiveChat } from '../workspace/rail'
import './project-menu.css'

export function ArchivedChats(): React.JSX.Element | null {
  const { archivedOf, set } = useStore()
  const project = projectOf(archivedOf)
  const [chats, setChats] = useState<T3Archived[] | null>(null)
  const [error, setError] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useCover(!!project)
  useEffect(() => {
    setChats(null)
    setError('')
    if (!archivedOf) return
    box.current?.querySelector<HTMLButtonElement>('.pdel-keep')?.focus()
    let live = true
    void window.harness.t3.archived(archivedOf).then((r) => live && (r.ok ? setChats(r.data) : setError(r.error)))
    return () => {
      live = false
    }
  }, [archivedOf])
  if (!project) return null
  const close = (): void => set('archivedOf', null)
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="pdel" role="dialog" aria-modal="true" aria-label={`Archived chats of ${project.name}`} ref={box}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.stopPropagation()
          close()
        }}
      >
        <h2><ProjectIcon id={project.id} size={20} /> Archived chats of {project.name}</h2>
        {error && <p className="pdel-error" role="alert">{error}</p>}
        {!error && !chats && <p>Reading the chats...</p>}
        {chats && !chats.length && <p>No chat is in the archive. To put one there, right-click it in the list.</p>}
        {chats && chats.length > 0 && (
          <ul className="parch">
            {chats.map((c) => (
              <li key={c.id}>
                <AgentIcon agent={c.agent} />
                <span title={c.title}>{c.title}</span>
                <small>{ago(c.updatedAt)}</small>
                <button className="btn btn-sm" onClick={() => (close(), void unarchiveChat(project.id, c.id))}>Put it back</button>
              </li>
            ))}
          </ul>
        )}
        <footer>
          <button className="btn pdel-keep" onClick={close}>Close</button>
        </footer>
      </div>
    </div>
  )
}
