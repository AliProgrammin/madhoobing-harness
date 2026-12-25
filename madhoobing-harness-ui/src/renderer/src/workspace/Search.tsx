// Cmd K, on the home page and in a project: find a project, a chat or a slice of any project, a folder or
// a file of the open project, or an action, and open it from the keyboard. Arrow keys pick, Enter opens,
// Escape closes.
import { useEffect, useMemo, useRef, useState } from 'react'
import { agentName } from '@shared/chat'
import { PANEL_LABEL, TOOLS, type ToolId } from '@shared/layout'
import { workState } from '@shared/work'
import { useStore } from '../store'
import { Icon } from '../icons'
import { AgentIcon, ProjectIcon } from '../marks'
import { useCover } from '../cover'
import { openChat, openInFiles, reveal, useChats } from './chats'
import { curDoc, session } from '../editor/model'
import { search, type Hit } from './find'
import { useCaptain } from './Captain'
import { t3Active, useT3 } from './t3'

const ICONS = { project: 'folder', chat: 'comment', slice: 'rows', action: 'bolt', folder: 'folder', file: 'file' }

function HitIcon({ hit }: { hit: Hit }): React.JSX.Element {
  if (hit.kind === 'project') return <ProjectIcon id={hit.projectId} size={18} />
  if (hit.kind === 'chat' && hit.agent) return <AgentIcon agent={hit.agent} size={16} />
  return <Icon name={ICONS[hit.kind]} size={14} />
}

/** The actions of the app, with those of an open project. */
function actionsOf(projectId: string | null): { id: string; label: string; run: () => unknown }[] {
  const { set, close, addProject, scanProjects } = useStore.getState()
  const show = (id: ToolId | 'terminal'): { id: string; label: string; run: () => unknown } => ({ id, label: `Show ${PANEL_LABEL[id]}`, run: () => reveal(projectId!, id) })
  return [
    ...(projectId ? [...TOOLS.map(show), show('terminal'), { id: 'home', label: 'Show all projects', run: close }] : []),
    { id: 'create', label: 'Create a project', run: () => set('creating', true) },
    { id: 'add', label: 'Add a project folder', run: addProject },
    { id: 'scan', label: 'Scan a folder for projects', run: scanProjects },
  ]
}

/** Open what a hit names. */
export async function openHit(hit: Hit, projectId: string | null = null): Promise<void> {
  const store = useStore.getState()
  if (hit.kind === 'action') return void actionsOf(projectId).find((a) => a.id === hit.id)?.run()
  if (hit.kind === 'chat') return openChat(hit.projectId, hit.id)
  if (hit.projectId !== store.openId) await store.open(hit.projectId)
  if (hit.kind === 'slice') return openInFiles(hit.projectId, hit.id)
  if (hit.kind === 'file') return store.openFile(hit.id, hit.projectId)
  if (hit.kind === 'folder') {
    store.set('pendingFolder', hit.id)
    reveal(hit.projectId, 'files')
  }
}

export function Search({ projectId }: { projectId: string | null }): React.JSX.Element {
  const projects = useStore((s) => s.projects)
  const states = useStore((s) => s.states)
  const views = useChats((s) => s.views)
  const chatView = useChats((s) => s.chatView)
  const t3snap = useT3((s) => s.snap)
  const captain = useCaptain()
  const [query, setQuery] = useState('')
  const [sel, setSel] = useState(0)
  const [files, setFiles] = useState<string[]>([])
  const list = useRef<HTMLDivElement>(null)
  useCover()

  // The files of the open project, read each time the search opens.
  useEffect(() => {
    if (!projectId) return setFiles([])
    let live = true
    void window.harness.files.list(projectId).then((r) => {
      if (live && r.ok) setFiles(r.data.paths)
    })
    return () => {
      live = false
    }
  }, [projectId])

  const hits = useMemo(
    () => {
      // The same chats as the rail: a thread with no message is only an open composer.
      const chats = t3Active(chatView, t3snap)
        ? (t3snap?.threads ?? []).flatMap((t) => (t.projectId && t.status !== 'idle' ? [{ key: `t3:${t.id}`, projectId: t.projectId, title: t.title, agent: t.agent }] : []))
        : Object.values(views).map((c) => ({ ...c, agent: agentName(c) }))
      const slices = projects.flatMap((p) => (states[p.id]?.work ?? []).map((w) => ({ path: w.path, projectId: p.id, title: w.title, state: workState(w) })))
      const open = projectId ? session(projectId) : null
      const recent = open?.recent.filter((p) => p !== curDoc(open)?.path) ?? []
      return search({ projects: captain ? [captain, ...projects] : projects, chats, slices, actions: actionsOf(projectId), projectId, files, recent }, query)
    },
    [projects, captain?.path, states, views, chatView, t3snap, projectId, files, query],
  )
  const at = Math.min(sel, Math.max(hits.length - 1, 0))

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const close = (): void => useStore.getState().set('palette', false)
  const run = (hit: Hit | undefined): void => {
    if (!hit) return
    close()
    void openHit(hit, projectId)
  }

  return (
    <div className="mw-veil" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="mw-search" role="dialog" aria-label="Search">
        <label className="mw-search-input">
          <Icon name="search" size={15} />
          <input
            autoFocus
            value={query}
            placeholder={projectId ? 'Search files, chats, work and projects' : 'Search chats, work and projects'}
            aria-controls="mw-hits"
            aria-activedescendant={hits[at] ? `mw-hit-${at}` : undefined}
            onChange={(e) => {
              setQuery(e.target.value)
              setSel(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                if (hits.length) setSel((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length)
              } else if (e.key === 'Enter') {
                e.preventDefault()
                run(hits[at])
              }
            }}
          />
          <span className="mw-kbd">Esc</span>
        </label>
        <div className="mw-hits" id="mw-hits" role="listbox" ref={list}>
          {hits.length === 0 ? (
            <p className="mw-quiet">Nothing matches "{query}".</p>
          ) : (
            hits.map((h, i) => (
              <button
                key={`${h.kind}:${h.projectId}:${h.id}`}
                id={`mw-hit-${i}`}
                role="option"
                aria-selected={i === at}
                className="mw-hit"
                tabIndex={-1}
                onMouseMove={() => i !== at && setSel(i)}
                onClick={() => run(h)}
              >
                <span className="mw-hit-mark"><HitIcon hit={h} /></span>
                <span className="mw-hit-label">{h.label}</span>
                <small className="mw-hit-sub">{h.sub}</small>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
