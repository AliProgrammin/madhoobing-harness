// F175: the chat column with T3 Code. While Harness installs or starts T3 Code, a line says so;
// then the thread of the project shows in a <webview>, signed in, with the T3 Code sidebar
// hidden (the rail of Harness lists the threads). A click on a file link in a reply opens the
// Files panel at the line (preload/t3-guest.ts), and a web link opens where the user chose. The
// label says that T3 Code is a third-party chat; Harness shows no T3 logo. F169: a line under the
// label shows the folders of the chats of the project, with Add a folder.
import { useEffect, useRef, useState } from 'react'
import { CHAT_LABEL, T3_NOTE, chatFrom, folderOfFile, type ChatSetting, type PagePlace, type T3Agent } from '@shared/t3'
import type { PassedKey } from '@shared/rail'
import type { Project } from '@shared/types'
import { Icon } from '../icons'
import { CAPTAIN } from '@shared/captain'
import { useStore } from '../store'
import { AgentIcon } from '../marks'
import { openInFiles, openPage, relPath, reveal, showChat, useChats } from './chats'
import { addFolder, autoThread, clearAuto, foldersOf, newThread, removeFolder, setCurrentFromPage, showFolder, shownThread, startT3, useT3 } from './t3'

const MB = (n: number): string => (n / 1_048_576).toFixed(0)

/** The address of a thread page: `/<environment>/<thread>`. */
function threadOfUrl(url: string): string | null {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    return parts.length === 2 ? decodeURIComponent(parts[1]) : null
  } catch {
    return null
  }
}

export function T3Chat({ project }: { project: Project }): React.JSX.Element {
  const snap = useT3((s) => s.snap)
  const error = useT3((s) => s.error)
  const status = snap?.status
  const thread = shownThread(snap, project.id)
  const [page, setPage] = useState<{ thread: string; url: string } | { thread: string; error: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const view = useRef<HTMLElement | null>(null)
  const ready = status?.state === 'ready'
  const auto = useT3((s) => s.auto[project.id])

  // F177: a project with no thread gets one when it opens, so the composer is ready. The page
  // asks once; after a failure, New chat stays.
  useEffect(() => {
    if (!ready) return
    if (thread) clearAuto(project.id)
    else if (!auto) void autoThread(project.id)
  }, [ready, project.id, !!thread, auto])

  // The address of the thread, signed in. A new thread or a restart of the server asks again.
  useEffect(() => {
    if (!ready || !thread) return
    let live = true
    void window.harness.t3.page(thread.id).then((r) => {
      if (live) setPage(r.ok ? { thread: thread.id, url: r.data } : { thread: thread.id, error: r.error })
    })
    return () => {
      live = false
    }
  }, [ready, thread?.id, status?.origin, attempt])

  // A file link in a reply opens the Files panel. A move to another thread inside T3 Code makes
  // that thread the one of the project.
  useEffect(() => {
    const el = view.current
    if (!el) return
    const onMessage = (e: Event): void => {
      const m = e as Event & { channel: string; args: unknown[] }
      if (m.channel === 't3:key') return void window.dispatchEvent(new KeyboardEvent('keydown', { ...(m.args[0] as PassedKey), bubbles: true, cancelable: true }))
      if (m.channel === 't3:web') {
        const { url, place } = m.args[0] as { url: string; place: PagePlace }
        return void openPage(project.id, url, place)
      }
      const link = m.args?.[0] as { path?: string; line?: number | null } | undefined
      if (m.channel === 't3:file' && typeof link?.path === 'string') openLink(project.id, link.path, link.line ?? null)
    }
    const onNavigate = (e: Event): void => {
      const id = threadOfUrl((e as Event & { url: string }).url)
      if (id) setCurrentFromPage(project.id, id)
    }
    el.addEventListener('ipc-message', onMessage)
    el.addEventListener('did-navigate-in-page', onNavigate)
    return () => {
      el.removeEventListener('ipc-message', onMessage)
      el.removeEventListener('did-navigate-in-page', onNavigate)
    }
  }, [project.id, page && 'url' in page ? page.url : null])

  const label = (
    <div className="t3-label" title="T3 Code is made by T3 Tools Inc. Harness runs its official build. Not affiliated with T3 Tools.">
      <span>{T3_NOTE}</span>
      {status?.version && <small>{status.version}</small>}
    </div>
  )

  let body: React.ReactNode
  if (!status || status.state === 'off' || status.state === 'starting') {
    body = (
      <p className="t3-wait" role="status">
        Starting T3 Code. The first start can take half a minute.
      </p>
    )
  } else if (status.state === 'installing') {
    const p = status.progress
    const pct = p && p.total ? Math.floor((p.received * 100) / p.total) : 0
    body = (
      <div className="t3-wait" role="status">
        <p>
          Installing T3 Code {status.version} once: {p ? `${MB(p.received)} of ${MB(p.total)} MB` : 'starting the download'}.
        </p>
        <progress max={100} value={pct} aria-label="Download of T3 Code" />
      </div>
    )
  } else if (!thread && auto !== 'failed') {
    body = (
      <p className="t3-wait" role="status">
        Starting a chat in {project.name}.
      </p>
    )
  } else if (!thread) {
    body = (
      <div className="mw-empty mw-center">
        <b>No T3 Code thread in {project.name} yet</b>
        <p>Start a thread. It runs in this project folder with full access: the agent edits files and runs commands without a question.</p>
        {error && <p className="mw-error" role="alert">{error}</p>}
        <div className="mw-row mw-wrap mw-start-chat">
          <button className="mw-primary" onClick={() => void newThread(project.id)}>
            <Icon name="plus" size={14} /> New chat
          </button>
        </div>
      </div>
    )
  } else if (page && page.thread === thread.id && 'error' in page) {
    body = (
      <div className="t3-wait" role="alert">
        <p>The thread did not open: {page.error}</p>
        <button className="mw-button" onClick={() => (setPage(null), setAttempt((a) => a + 1))}>
          Try again
        </button>
      </div>
    )
  } else if (page && page.thread === thread.id && 'url' in page) {
    // A web link of T3 Code asks for a new window. Without `allowpopups` Electron drops the click before the
    // main process sees it; with it, main/index.ts refuses the window and opens the page where the user chose.
    // React sets the attribute only from a text.
    const popups = { allowpopups: 'true' } as object
    body = <webview ref={view as never} src={page.url} partition="persist:harness-t3" title={`T3 Code: ${thread.title}`} {...popups} />
  } else {
    body = (
      <p className="t3-wait" role="status">
        Opening {thread.title}.
      </p>
    )
  }

  return (
    <div className="t3-chat" data-state={status?.state ?? 'off'}>
      {ready && thread && project.id !== CAPTAIN ? <Folders project={project}>{label}</Folders> : label}
      {body}
    </div>
  )
}

/** F169: a file link in a reply opens the Files panel. A file of an added folder opens in that
 *  folder. */
function openLink(projectId: string, file: string, line: number | null): void {
  if (relPath(projectId, file) !== null) {
    showFolder(projectId, null)
    return openInFiles(projectId, file, line)
  }
  const hit = folderOfFile(foldersOf(useT3.getState().snap, projectId), file)
  if (!hit) {
    // The captain names files of each project. The file opens in its own project.
    const owner = useStore.getState().projects.find((p) => relPath(p.id, file) !== null)
    return owner && void useStore.getState().openFile(relPath(owner.id, file)!, owner.id, line ?? undefined)
  }
  showFolder(projectId, hit.id)
  useStore.getState().set('pendingFile', line ? { path: hit.rel, line } : { path: hit.rel })
  reveal(projectId, 'files')
}

/** F169: the folders of the chats of a project, in one row with the label: the project, each folder that
 *  the user added, and Add a folder. The agent of each thread of the project can read and change
 *  them all. */
function Folders({ project, children }: { project: Project; children: React.ReactNode }): React.JSX.Element {
  const folders = useT3((s) => foldersOf(s.snap, project.id))
  const error = useT3((s) => s.error)
  const projects = useStore((s) => s.projects)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)
  const others = projects.filter((p) => p.id !== project.id && !folders.some((f) => f.id === p.id))

  useEffect(() => {
    if (!open) return
    const close = (e: Event): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])

  const add = async (from: { project: string } | 'pick'): Promise<void> => {
    setOpen(false)
    setBusy(true)
    await addFolder(project.id, from)
    setBusy(false)
  }
  const note = `The agent of each chat in ${project.name} can read and change these folders.`
  return (
    <div className="t3-folders" ref={box}>
      <div className="t3-folder-row" role="list" aria-label={`Folders of the chats in ${project.name}`} title={note}>
        <Icon name="folder" size={12} />
        <span className="t3-folder" role="listitem" data-folder={project.id}>
          {project.name}
        </span>
        {folders.map((f) => (
          <span key={f.id} className="t3-folder" role="listitem" data-folder={f.id} title={f.path}>
            {f.name}
            <button className="t3-folder-x" aria-label={`Remove ${f.name} from the chats of ${project.name}`} title={`Remove ${f.name} from the chats of ${project.name}`} onClick={() => void removeFolder(project.id, f.id)}>
              <Icon name="x" size={10} />
            </button>
          </span>
        ))}
        <button className="t3-folder-add" aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen(!open)}>
          <Icon name="plus" size={11} /> {busy ? 'Adding' : 'Add a folder'}
        </button>
        {children}
      </div>
      {open && (
        <div className="mw-agent-menu t3-folder-menu" role="menu" aria-label="Add a folder to the chats">
          <p className="mw-agent-note">{note}</p>
          {others.map((p) => (
            <button key={p.id} role="menuitem" title={p.path} onClick={() => void add({ project: p.id })}>
              <span>{p.name}</span>
              <small className="mw-agent-note">Project in Harness</small>
            </button>
          ))}
          <button role="menuitem" onClick={() => void add('pick')}>
            <span>Choose a folder</span>
            <small className="mw-agent-note">A folder on this Mac, from the folder dialog</small>
          </button>
        </div>
      )}
      {error && !open && <p className="mw-error t3-folder-error" role="alert">{error}</p>}
    </div>
  )
}

/** F168: New chat in the rail, on the default agent, and an arrow beside it that opens the choice
 *  of agents: Claude, Codex, OpenCode and Cursor. An agent that cannot start now shows why. The
 *  choice reads the agents again, so a sign-in shows at once. */
const NO_AGENTS: T3Agent[] = []

export function NewThread({ projectId }: { projectId: string }): React.JSX.Element {
  const agents = useT3((s) => s.snap?.agents ?? NO_AGENTS)
  const error = useT3((s) => s.error)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: Event): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])

  const toggle = (): void => {
    if (!open) void startT3()
    setOpen(!open)
  }
  return (
    <div className="mw-new-thread" ref={box}>
      <div className="mw-new-row">
        <button className="mw-session mw-new" onClick={() => (showChat(), void newThread(projectId))}>
          <Icon name="plus" size={13} /> New chat
        </button>
        <button className="mw-icon mw-new-pick" aria-label="Pick the agent of a new chat" title="Pick the agent of a new chat" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
          <Icon name="down" size={12} />
        </button>
      </div>
      {open && (
        <div className="mw-agent-menu" role="menu" aria-label="New chat with">
          {agents.length === 0 && <p className="mw-agent-note">Reading the agents of T3 Code.</p>}
          {agents.map((a) => (
            <button
              key={a.id}
              role="menuitem"
              disabled={!a.ready}
              title={a.note ?? `A new chat with ${a.label}`}
              onClick={() => {
                setOpen(false)
                showChat()
                void newThread(projectId, a.id)
              }}
            >
              <span className="mw-agent-name"><AgentIcon agent={a.label} size={13} />{a.label}</span>
              {a.note && <small className="mw-agent-note">{a.note}</small>}
            </button>
          ))}
        </div>
      )}
      {error && !open && <p className="mw-error mw-new-error" role="alert">{error}</p>}
    </div>
  )
}

/** The line over the Harness chat when the setting is T3 Code and T3 Code cannot run: why, and
 *  Try again after a failure. */
export function T3Fallback(): React.JSX.Element | null {
  const status = useT3((s) => s.snap?.status)
  if (!status || (status.state !== 'failed' && status.state !== 'unsupported')) return null
  return (
    <div className="t3-fallback" role="status">
      <Icon name="warn" size={13} />
      <span>{status.state === 'unsupported' ? status.message : `T3 Code did not start: ${status.message} This is the Harness chat for now.`}</span>
      {status.state === 'failed' && (
        <button className="mw-ghost mw-small mw-end" onClick={() => void startT3()}>
          Try again
        </button>
      )}
    </div>
  )
}

/** The setting "Chat": T3 Code or the Harness chat. */
export function ChatSelect({ className }: { className?: string }): React.JSX.Element {
  const stored = useChats((s) => s.chatView)
  const fallback = useT3((s) => s.snap?.status.defaultChat ?? 'harness')
  const value: ChatSetting = stored ?? fallback
  return (
      <select className={className} aria-label="Chat" value={value} onChange={(e) => useChats.getState().setChatView(chatFrom(e.target.value) ?? 'harness')}>
        {(['t3', 'harness'] as ChatSetting[]).map((v) => (
          <option key={v} value={v}>
            {CHAT_LABEL[v]}
          </option>
        ))}
      </select>
  )
}
