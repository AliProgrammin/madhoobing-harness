// Right-click on a project: open it, show it in Finder, see its archived chats, move it up or down,
// take it off the list, or delete it. Right-click on a chat: rename it or archive it.
// "Remove from the list" keeps the folder and has an Undo. "Delete" moves the folder to the Trash,
// and first says what only that folder holds.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCover } from '../cover'
import { ProjectIcon } from '../marks'
import { useStore } from '../store'
import { CAPTAIN } from '@shared/captain'
import { newCaptainChat, projectOf } from '../workspace/Captain'
import { archiveChat, moveProject, useRail } from '../workspace/rail'
import { t3Active, threadStatus, useT3 } from '../workspace/t3'
import { openChat, useChats } from '../workspace/chats'
import type { DeletePlan, Project } from '../../../shared/types'
import './project-menu.css'

/** For the row of a project or of a chat: a right-click, Shift+F10 or the menu key opens the menu. */
export function menuProps(id: string, chat?: string): Pick<React.HTMLAttributes<HTMLElement>, 'onContextMenu'> {
  if (window.harness.platform === 'web') return {}
  return {
    onContextMenu: (e) => {
      e.preventDefault()
      const from = e.currentTarget
      const r = from.getBoundingClientRect()
      // The keyboard gives no place, so the menu opens under the row.
      const keys = e.clientX === 0 && e.clientY === 0
      useStore.getState().set('projectMenu', { id, chat, x: keys ? r.left + 24 : e.clientX, y: keys ? r.bottom : e.clientY, from })
    },
  }
}

/** The project left the list. The next one opens, when it was the one on the screen. */
async function leave(project: Project): Promise<void> {
  const { projects, openId, open, close, load } = useStore.getState()
  if (openId === project.id) {
    const at = projects.findIndex((p) => p.id === project.id)
    const next = projects[at + 1] ?? projects[at - 1]
    if (next) await open(next.id)
    else close()
  }
  await load()
}

async function removeProject(project: Project): Promise<void> {
  const { say, warn } = useStore.getState()
  const r = await window.harness.projects.remove(project.id)
  if (!r.ok) return warn(r.error)
  await leave(project)
  say(`${project.name} is off the list. Its files stay.`, {
    label: 'Undo',
    run: () => void window.harness.projects.restore(project.id).then((back) => (back.ok ? useStore.getState().load() : warn(back.error))),
  })
}

export function ProjectMenu(): React.JSX.Element | null {
  const { projectMenu: menu, deleting, projects } = useStore()
  const target = projectOf(menu?.id)
  const doomed = projects.find((p) => p.id === deleting)
  useCover(!!target || !!doomed)
  if (doomed) return <DeleteDialog key={doomed.id} project={doomed} />
  if (!menu || !target) return null
  return <Items key={`${menu.id}:${menu.chat}:${menu.x}:${menu.y}`} project={target} menu={menu} />
}

interface Item {
  label: string
  danger?: boolean
  line?: boolean
  /** Why it cannot run now. */
  off?: string
  run: () => void
}

function chatItems(project: Project, id: string): Item[] {
  const t = useT3.getState().snap?.threads.find((x) => x.id === id)
  if (!t) return []
  const works = ['working', 'waiting'].includes(threadStatus(t, t.wait).dot)
  return [
    { label: 'Open', run: () => openChat(project.id, `t3:${id}`) },
    { label: 'Rename', run: () => useRail.setState({ renaming: id }) },
    { label: 'Archive', line: true, off: works ? 'The agent works in this chat. Archive it when the agent is done.' : undefined, run: () => void archiveChat(project.id, t) },
  ]
}

function projectItems(project: Project): Item[] {
  const { set, open, projects } = useStore.getState()
  if (project.id === CAPTAIN)
    return [
      { label: 'New chat', run: () => void newCaptainChat() },
      { label: 'Archived chats', run: () => set('archivedOf', CAPTAIN) },
    ]
  const at = projects.findIndex((p) => p.id === project.id)
  const [up, down] = [projects[at - 1], projects[at + 1]]
  return [
    { label: 'Open', run: () => void open(project.id) },
    { label: window.harness.platform === 'darwin' ? 'Show in Finder' : 'Show the folder', run: () => void window.harness.projects.reveal(project.id) },
    ...(t3Active(useChats.getState().chatView, useT3.getState().snap) ? [{ label: 'Archived chats', run: () => set('archivedOf', project.id) }] : []),
    ...(up ? [{ label: 'Move up', line: true, run: () => void moveProject(project.id, up.id, 'before') }] : []),
    ...(down ? [{ label: 'Move down', line: !up, run: () => void moveProject(project.id, down.id, 'after') }] : []),
    { label: 'Remove from the list', line: true, run: () => void removeProject(project) },
    { label: 'Delete project...', danger: true, run: () => set('deleting', project.id) },
  ]
}

function Items({ project, menu }: { project: Project; menu: { chat?: string; x: number; y: number; from: HTMLElement } }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const { set } = useStore.getState()
  const [items] = useState(() => (menu.chat ? chatItems(project, menu.chat) : projectItems(project)))
  const [at, setAt] = useState({ left: menu.x, top: menu.y })
  const close = (): void => set('projectMenu', null)
  useLayoutEffect(() => {
    const box = ref.current!.getBoundingClientRect()
    setAt({ left: Math.max(8, Math.min(menu.x, innerWidth - box.width - 8)), top: Math.max(8, Math.min(menu.y, innerHeight - box.height - 8)) })
    ref.current!.querySelector('button')?.focus()
  }, [])
  useEffect(() => {
    const away = (e: MouseEvent): void => {
      if (!(e.target instanceof Node) || !ref.current?.contains(e.target)) close()
    }
    // A click in the page of the chat never reaches this window: it only takes the focus.
    addEventListener('mousedown', away, true)
    addEventListener('blur', close)
    return () => {
      removeEventListener('mousedown', away, true)
      removeEventListener('blur', close)
    }
  }, [])
  return (
    <div className="pmenu" role="menu" aria-label={project.name} ref={ref} style={at} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        const all = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:enabled')]
        const i = all.indexOf(document.activeElement as HTMLButtonElement)
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus()
        } else if (e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault()
          e.stopPropagation()
          close()
          menu.from.focus()
        }
      }}
    >
      {items.map((it) => (
        <React.Fragment key={it.label}>
          {it.line && <div className="pmenu-line" role="separator" />}
          <button role="menuitem" data-danger={it.danger || undefined} disabled={!!it.off} title={it.off} onClick={() => {
            close()
            it.run()
          }}>{it.label}</button>
        </React.Fragment>
      ))}
    </div>
  )
}

function DeleteDialog({ project }: { project: Project }): React.JSX.Element {
  const { set, say } = useStore.getState()
  const [plan, setPlan] = useState<DeletePlan | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const close = (): void => set('deleting', null)
  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>('.pdel-keep')?.focus()
    void window.harness.projects.deletePlan(project.id).then((r) => (r.ok ? setPlan(r.data) : setError(r.error)))
  }, [project.id])
  const run = async (): Promise<void> => {
    setBusy(true)
    const r = await window.harness.projects.delete(project.id)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    close()
    await leave(project)
    say(`${project.name} is in the Trash. You can put it back from there.`)
  }
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && !busy && close()}>
      <div className="pdel" role="alertdialog" aria-modal="true" aria-label={`Delete ${project.name}`} ref={box}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.stopPropagation()
          if (!busy) close()
        }}
      >
        <h2><ProjectIcon id={project.id} size={20} /> Move {project.name} to the Trash?</h2>
        <p>The folder with all its files leaves your projects. You can put it back from the Trash.</p>
        <code>{project.path}</code>
        {!plan && !error && <p className="pdel-quiet">Looking for work that is only here...</p>}
        {plan && !plan.blocked && plan.facts.length > 0 && (
          <ul className="pdel-facts">{plan.facts.map((f) => <li key={f}>{f}</li>)}</ul>
        )}
        {(error || plan?.blocked) && <p className="pdel-error" role="alert">{error || plan?.blocked}</p>}
        <footer>
          <button className="btn pdel-keep" disabled={busy} onClick={close}>Keep it</button>
          <button className="btn pdel-go" disabled={busy || !plan || !!plan.blocked} onClick={() => void run()}>{busy ? 'Moving...' : 'Move to Trash'}</button>
        </footer>
      </div>
    </div>
  )
}
