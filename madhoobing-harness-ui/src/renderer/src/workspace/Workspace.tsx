// The workspace of a project: a rail with what needs you, the projects and the chats of each
// project, the chat, and one stage (Stage.tsx, F173): Work, Files, Changes and Browser in tabs, a
// pin to split the stage, and the Terminal. The user folds and moves the three parts. Each chat
// keeps its own stage. A chip in the chat names the tool that shows what the agent did.
//
// The rail switches like a messenger: a click, Cmd+1 to Cmd+9 for project 1 to 9, and
// Ctrl+Tab or Ctrl+Shift+Tab for the next or the previous chat. A project opens on its last
// chat, with the draft of that chat. The key of each project shows only while Cmd is held or
// the pointer is on the row, so it does not look like a count. Cmd K finds a project, a chat,
// a file or a folder (Search.tsx). The status bar shows the branch, what waits on the user,
// the folder of the chat and its agent.
//
// The chat is T3 Code (F175, T3Chat.tsx) or the Harness chat, by the setting "Chat". With T3
// Code, the rail lists the T3 Code threads of each project.
//
// Needs you lists what waits on the user in all projects (shared/needs.ts): the questions
// and permission requests of the chats and of the T3 Code threads (answered from here), the open
// plan reviews and question pages, and an agent that waits in its terminal. Each one opens in a
// panel of this workspace.
import { useEffect, useRef, useState } from 'react'
import type { Project } from '@shared/types'
import { agentName, toolRunning, type ChatView, type ToolItem } from '@shared/chat'
import { NEED_LABEL } from '@shared/needs'
import { TOOL_KEYS, goBack, onStage, pinTab, setTerminal, unpin, type Layout, type PanelId } from '@shared/layout'
import { foldPart, isFolded, type Parts } from '@shared/parts'
import { useStore } from '../store'
import { refreshChanges, session, showSide, sideShown, useSession } from '../editor/model'
import { askNew } from '../editor/entries'
import { ChangeCount, ChangesTool } from '../editor/Changes'
import { toggleList } from '../editor/Review'
import { toggleProblems } from '../editor/Problems'
import { Icon } from '../icons'
import { AgentIcon, ProjectIcon } from '../marks'
import { FilesPanel } from '../components/FilesPanel'
import { BrowserPanel } from '../components/BrowserPanel'
import { ChatPanel } from './ChatPanel'
import { TerminalPanel } from './TerminalPanel'
import { MOD, Stage } from './Stage'
import { WorkPanel } from './WorkPanel'
import { NewThread, T3Chat, T3Fallback } from './T3Chat'
import { TryIt } from './TryIt'
import { busy, layoutOf, openChat, reveal, runStartedAt, showChat, showTerminal, shownKey, statusText, useChats } from './chats'
import { toolState } from './Work'
import { projectMenuProps } from '../components/ProjectMenu'
import { foldersOf, loadT3, showFolder, shownThread, startT3, t3Active, threadStatus, threadsOf, useT3, waitOf } from './t3'
import { NEED_ICON, answersOf, openNeed, useNeeds } from './needs'
import './workspace.css'

/** How many waits the rail lists before "Show all". */
const NEEDS_SHOWN = 3

/** The chats of one project, in the order of the rail. */
export function chatsOf(views: Record<string, ChatView>, projectId: string): ChatView[] {
  return Object.values(views).filter((v) => v.projectId === projectId)
}

/** The chat that shows in a project: the last one the user opened, else the newest. */
export function shownChat(views: Record<string, ChatView>, current: Record<string, string>, projectId: string): ChatView | null {
  const own = chatsOf(views, projectId)
  return own.find((v) => v.key === current[projectId]) ?? own[own.length - 1] ?? null
}

/** The bar at the bottom: the branch of the project, what waits on the user, the folder of
 *  the chat, and its agent. */
function StatusBar({ project, chat, agent, waiting, keys }: { project: Project; chat: ChatView | null; agent: string | null; waiting: number; keys: React.ReactNode }): React.JSX.Element {
  const s = useSession(project.id)
  // The Files panel reads git each few seconds while it shows; the bar also reads it when
  // that panel is closed.
  useEffect(() => {
    void refreshChanges(s)
    const t = setInterval(() => !document.hidden && void refreshChanges(s), 10_000)
    return () => clearInterval(t)
  }, [s])
  const branch = s.changes?.repository ? s.changes.branch : ''
  const folder = chat?.cwd ?? project.path
  return (
    <footer className="mw-status" aria-label="Status">
      {branch && (
        <span title="The branch of this project">
          <Icon name="branch" size={12} /> {branch}
        </span>
      )}
      <span title="What waits on you in all projects">
        <Icon name="bell" size={12} /> {waiting === 0 ? 'Nothing waits' : `${waiting} waiting`}
      </span>
      <span className="mw-status-folder" title={folder}>{folder.slice(folder.lastIndexOf('/') + 1) || folder}</span>
      <span className="mw-end">{agent ?? (chat ? (chat.agent === 'codex' ? 'Codex' : 'Claude Code') : 'No chat')}</span>
      {keys}
    </footer>
  )
}

const isCommand = (i: ChatView['items'][number]): i is ToolItem => i.kind === 'tool' && (i.tool === 'execute' || !!i.term)

/** A clock that ticks each second while `on`. */
function useTick(on: boolean): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!on) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [on])
  return now
}

/** The right part of the head of the Terminal under the stage: the command of the agent and its
 *  state, and Hide. */
function TermBar({ chat, layout, onLayout }: { chat: ChatView | null; layout: Layout; onLayout: (l: Layout) => void }): React.JSX.Element {
  const last = chat?.items.filter(isCommand).at(-1)
  const working = !!chat && busy(chat)
  const running = !!last && toolRunning(last) && working
  const now = useTick(running)
  const started = last ? runStartedAt(last.id) : null
  return (
    <span className="mw-termbar">
      {last && (
        <span className="mw-runlabel" data-running={running || undefined} data-status={last.status}>
          <span className="mw-state-dot" />
          <code>{last.command || 'a command'}</code>
          <small>{running ? (started ? `Running ${Math.max(0, Math.round((now - started) / 1000))} s` : 'Running') : toolState(last, working, false)}</small>
        </span>
      )}
      <button className="mw-icon" aria-label="Hide the Terminal" title="Hide the Terminal (Ctrl+`)" onClick={() => onLayout(setTerminal(layout, false))}>
        <Icon name="down" size={14} />
      </button>
    </span>
  )
}

/** The keys of the stage, as in the mock. */
function KeysLegend({ onClose }: { onClose: () => void }): React.JSX.Element {
  const mod = MOD()
  const rows: [string, string][] = [
    [`${mod}+P`, 'Go to a file'],
    [`${mod}+N`, 'Make a new file'],
    [`${mod}+Shift+F`, 'Search in all files'],
    [`${mod}+Shift+E`, 'Show Files'],
    ['Ctrl+Shift+G', 'Show Changes'],
    ['F7, Shift+F7', 'Go to the next or the previous change'],
    [`${mod}+B`, 'Hide or show the list beside a file'],
    ['Alt+1 - Alt+4', 'Show Work, Files, Changes or Browser'],
    ['Esc', 'Go back after the stage moved'],
    ['Ctrl+`', 'Open or close the Terminal'],
    [`${mod}+\\`, 'Pin this tool. The stage splits in two.'],
    [`${mod}+.`, 'Hide or show the chat'],
    [`${mod}+L`, 'Go to the chat box'],
    [`${mod}+1 - ${mod}+9`, 'Open project 1 to 9'],
  ]
  return (
    <div className="mw-legend" role="dialog" aria-label="Keys">
      <h4>
        <Icon name="keys" size={14} /> Keys
        <button className="mw-icon mw-end" aria-label="Close the keys" title="Close (Esc)" onClick={onClose}>
          <Icon name="x" size={13} />
        </button>
      </h4>
      <dl>
        {rows.map(([k, what]) => (
          <div key={k}>
            <dt><kbd className="mw-kbd">{k}</kbd></dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function Workspace({ project }: { project: Project }): React.JSX.Element {
  const projects = useStore((s) => s.projects)
  const states = useStore((s) => s.states)
  const mac = window.harness.platform === 'darwin'
  // Cmd (Ctrl off a Mac) is held: the rail shows the key of each project.
  const [holding, setHolding] = useState(false)
  const [legend, setLegend] = useState(false)
  const legendRef = useRef(legend)
  legendRef.current = legend
  const [allNeeds, setAllNeeds] = useState(false)
  const { views, current, errors, layouts, focus, chatView, parts: chosen } = useChats()
  const web = window.harness.platform === 'web'
  // The chats run on the computer of the user. In a browser the agents work in the terminal.
  const parts: Parts = web ? { ...chosen, chatTab: 'terminal' } : chosen
  const shown = shownChat(views, current, project.id)
  const trying = useChats((s) => s.trying[project.id] ?? null)
  // F175: T3 Code in the chat column, when the setting says so and it can run here.
  const t3snap = useT3((s) => s.snap)
  const t3answered = useT3((s) => s.answered)
  const t3error = useT3((s) => s.error)
  const t3on = t3Active(chatView, t3snap)
  const t3wanted = !web && (chatView ?? t3snap?.status.defaultChat) === 't3'
  const t3thread = t3on ? shownThread(t3snap, project.id) : null
  // F169: the Files and Changes panels show the project, or a folder that the user added to its
  // chats. A folder that is a Harness project opens as that project.
  const t3folders = t3on ? foldersOf(t3snap, project.id) : []
  const pickedFolder = useT3((s) => s.folderOf[project.id])
  const folder = t3folders.find((f) => f.id === pickedFolder) ?? null
  const toolProject: Project = !folder
    ? project
    : (projects.find((p) => p.id === folder.id) ?? { id: folder.id, name: folder.name, path: folder.path, addedAt: 0 })
  const folderBar = t3folders.length ? (
    <label className="mw-folder-switch" title="The folder that this panel shows: the project, or a folder that you added to its chats">
      <Icon name="folder" size={12} /> Folder
      <select aria-label="Folder" value={folder?.id ?? ''} onChange={(e) => showFolder(project.id, e.target.value || null)}>
        <option value="">{project.name} (this project)</option>
        {t3folders.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  ) : null
  const needs = useNeeds()
  const layoutKey = shownKey({ views, current }, project.id)
  const layout = layoutOf({ layouts }, layoutKey)
  const setLayout = (next: Layout): void => useChats.getState().setLayout(layoutKey, next)
  const setFocus = (id: PanelId): void => useChats.setState({ focus: id })

  // The app's browser is a native view over the window. The Browser panel shows it; until
  // then it must not cover this workspace.
  useEffect(() => {
    void window.harness.preview.hide()
    if (!web) void useChats.getState().load()
    if (!web && !useT3.getState().snap) void loadT3()
  }, [web])

  // T3 Code installs and starts when the chat is T3 Code; each new project becomes a project of
  // T3 Code.
  useEffect(() => {
    if (t3wanted) void startT3()
  }, [t3wanted, projects.length])

  // A link names a file or a tool before or after this workspace mounts: it opens once.
  useEffect(() => {
    const show = (): void => {
      const { pendingTool: tool, set } = useStore.getState()
      if (!tool) return
      set('pendingTool', null)
      reveal(project.id, tool)
    }
    show()
    const unsub = useStore.subscribe((s, before) => {
      if (s.openId !== project.id) return
      if (s.pendingFile && s.pendingFile !== before.pendingFile) reveal(project.id, 'files')
      if (s.pendingTool && s.pendingTool !== before.pendingTool) show()
    })
    const off = window.harness.on('preview:open', ({ projectId: pid }: { projectId: string }) => {
      if (!pid || pid === 'default' || pid === project.id) reveal(project.id, 'browser')
    })
    return () => {
      unsub()
      off()
    }
  }, [project.id])

  // The chat on the screen gets no notification for its own questions.
  const viewingKey = t3on ? null : (shown?.key ?? null)
  const viewingThread = t3on && parts.chatTab === 'chat' ? (t3thread?.id ?? null) : null
  useEffect(() => {
    if (web) return
    void window.harness.chat.viewing(viewingKey)
    return () => void window.harness.chat.viewing(null)
  }, [web, viewingKey])
  useEffect(() => {
    if (web || !viewingThread) return
    void window.harness.t3.viewing(viewingThread)
    return () => void window.harness.t3.viewing(null)
  }, [web, viewingThread])

  // The keys of the rail and of the stage. Cmd+K and the keys of the text boxes stay as they
  // are. Escape closes the keys window, else it goes back after the stage moved. A terminal and
  // an editor keep their own Escape.
  useEffect(() => {
    const stage = () => {
      const s = useChats.getState()
      const key = shownKey(s, project.id)
      return { s, key, now: layoutOf(s, key) }
    }
    const onCapture = (e: KeyboardEvent): void => {
      if (useStore.getState().covers) return
      const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
      const target = e.target instanceof HTMLElement ? e.target : null
      if (e.key === 'Escape') {
        if (target?.closest?.('.xterm,.cm-editor,.menu,.tree-name')) return
        if (legendRef.current) {
          e.preventDefault()
          e.stopPropagation()
          return setLegend(false)
        }
        const { s, key, now } = stage()
        if (!now.back) return
        e.preventDefault()
        e.stopPropagation()
        if (target?.matches?.('input,textarea')) target.blur()
        s.setLayout(key, goBack(now))
        return
      }
      // Ctrl+` opens or closes the Terminal, also from inside it.
      if (e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'Backquote') {
        e.preventDefault()
        e.stopPropagation()
        const { s, key, now } = stage()
        if (s.parts.chatTab === 'terminal') return showChat()
        const open = now.terminal === 'closed' || isFolded(s.parts, 'stage')
        if (open) return reveal(project.id, 'terminal')
        s.setLayout(key, setTerminal(now, false))
        useChats.setState({ focus: 'chat' })
        return
      }
      if (!mod || e.altKey || e.shiftKey) return
      if (e.key === '\\') {
        e.preventDefault()
        e.stopPropagation()
        const { s, key, now } = stage()
        s.setLayout(key, now.pin ? unpin(now) : pinTab(now))
      } else if (e.key === '.') {
        e.preventDefault()
        e.stopPropagation()
        const { parts: p, setParts } = useChats.getState()
        setParts(foldPart(p, 'chat', !isFolded(p, 'chat')))
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault()
        e.stopPropagation()
        showChat()
        requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.mw-prompt')?.focus())
      }
    }
    /** The keys of VS Code, from each place of the project. True when the key had one. */
    const vscode = (e: KeyboardEvent, mod: boolean): boolean => {
      if (e.defaultPrevented || e.altKey) return false
      // Off a Mac, Ctrl+P and Ctrl+B belong to the shell while the terminal has the focus.
      if (!mac && e.target instanceof Element && e.target.closest('.xterm')) return false
      const tool = session(toolProject.id)
      const { s, now } = stage()
      const open = (id: 'files' | 'changes'): boolean => onStage(now, id) && !isFolded(s.parts, 'stage')
      const k = e.key.toLowerCase()
      if (mod && k === 'p') useStore.getState().set('palette', true)
      else if (mod && e.shiftKey && k === 'f') {
        reveal(project.id, 'files')
        showSide(tool, 'search')
      } else if (mod && e.shiftKey && k === 'e') {
        reveal(project.id, 'files')
        showSide(tool, 'explorer')
      } else if (mod && !e.shiftKey && k === 'n') {
        reveal(project.id, 'files')
        askNew(tool, 'file', tool.at)
      } else if (mod && !e.shiftKey && k === 'j') {
        reveal(project.id, 'files')
        toggleProblems(tool)
      } else if (mod && !e.shiftKey && k === 'b') {
        if (open('changes') && (s.focus === 'changes' || !open('files'))) toggleList(tool)
        else if (open('files')) showSide(tool, sideShown(tool) ? null : 'explorer')
        else s.setParts(foldPart(s.parts, 'rail', !isFolded(s.parts, 'rail')))
      } else if (e.ctrlKey && !e.metaKey && e.shiftKey && k === 'g') {
        reveal(project.id, 'changes')
        requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.cg-msg')?.focus())
      } else if (e.key === 'F7' && !e.metaKey && !e.ctrlKey && !open('changes')) reveal(project.id, 'changes')
      else return false
      e.preventDefault()
      return true
    }
    const onKey = (e: KeyboardEvent): void => {
      const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
      if (!useStore.getState().covers && vscode(e, mod)) return
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1] ?? (/^[1-9]$/.test(e.key) ? e.key : null)
      const tool = /^Digit([1-4])$/.exec(e.code)?.[1]
      const typing = e.target instanceof Element && !!e.target.closest('input,textarea,select,[contenteditable],.xterm')
      if (e.altKey && !e.metaKey && !e.ctrlKey && tool) {
        if (typing) return
        e.preventDefault()
        reveal(project.id, TOOL_KEYS[Number(tool) - 1])
      } else if (!typing && !mod && !e.altKey && e.key === '?') {
        e.preventDefault()
        setLegend((v) => !v)
      } else if (mod && !e.altKey && !e.shiftKey && digit) {
        const target = projects[Number(digit) - 1]
        if (!target) return
        e.preventDefault()
        if (target.id !== useStore.getState().openId) void useStore.getState().open(target.id)
      } else if (e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Tab') {
        e.preventDefault()
        const { views: all, current: now } = useChats.getState()
        const order = projects.flatMap((p) => chatsOf(all, p.id))
        if (!order.length) return
        const openId = useStore.getState().openId ?? ''
        const at = order.findIndex((v) => v.key === shownChat(all, now, openId)?.key)
        const next = order[(at + (e.shiftKey ? -1 : 1) + order.length) % order.length]
        openChat(next.projectId, next.key)
      }
    }
    window.addEventListener('keydown', onCapture, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onCapture, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [projects, project.id, toolProject.id, mac])

  useEffect(() => {
    const hold = (e: KeyboardEvent): void => setHolding(mac ? e.metaKey : e.ctrlKey)
    const off = (): void => setHolding(false)
    window.addEventListener('keydown', hold)
    window.addEventListener('keyup', hold)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', hold)
      window.removeEventListener('keyup', hold)
      window.removeEventListener('blur', off)
    }
  }, [mac])

  /** The Harness chat of the project, or the offer to start one. */
  const harnessChat = (): React.ReactNode =>
    shown ? (
      <ChatPanel key={shown.key} view={shown} onTerminal={() => showTerminal(project.id, 'project')} />
    ) : (
      <div className="mw-launch">
        <h2>Start a chat</h2>
        <p>Choose an agent for this project.</p>
        {errors[project.id] && <p className="mw-error" role="alert">{errors[project.id]}</p>}
        <div className="mw-start-chat">
          <button onClick={() => void useChats.getState().create(project.id, 'claude')}>
            <Icon name="comment" size={16} /> Start a Claude chat <Icon name="chev" size={14} />
          </button>
          <button onClick={() => void useChats.getState().create(project.id, 'codex')}>
            <Icon name="term" size={16} /> Start a Codex chat <Icon name="chev" size={14} />
          </button>
        </div>
      </div>
    )

  /** The tool of each panel. */
  const render = (id: PanelId): React.ReactNode => {
    switch (id) {
      case 'chat':
        if (web) return null
        // F175: T3 Code, else the Harness chat. When the setting is T3 Code and T3 Code cannot
        // run here or failed, a line over the Harness chat says why.
        if (t3on) return <T3Chat project={project} />
        if (!t3wanted) return harnessChat()
        return (
          <div className="mw-chat-fallback">
            <T3Fallback />
            {harnessChat()}
          </div>
        )
      case 'terminal':
        return <TerminalPanel project={project} chat={shown} bar={parts.chatTab === 'terminal' ? undefined : <TermBar chat={shown} layout={layout} onLayout={setLayout} />} />
      case 'files':
        return (
          <div className="mw-folder-tool">
            {folderBar}
            <FilesPanel key={toolProject.id} project={toolProject} handy={folder ? undefined : states[project.id]?.handy} shown={onStage(layout, 'files') && !isFolded(parts, 'stage')} />
          </div>
        )
      case 'changes':
        return (
          <div className="mw-folder-tool">
            {folderBar}
            <ChangesTool key={toolProject.id} project={toolProject} />
          </div>
        )
      case 'browser':
        return (
          <div className="mw-browser" data-trying={trying ? true : undefined}>
            <BrowserPanel project={project} />
            {trying && <TryIt key={trying} project={project} id={trying} />}
          </div>
        )
      case 'work':
        return <WorkPanel project={project} onFiles={() => reveal(project.id, 'files')} />
    }
  }

  const rail = (
    <>
        <div className="mw-label">
          Needs you {needs.length > 0 && <span className="mw-counter" aria-label={`${needs.length} things wait on you`}>{needs.length}</span>}
        </div>
        {needs.length === 0 ? (
          <p className="mw-quiet">No requests right now.</p>
        ) : (
          <div className="mw-needs" role="list">
            {(allNeeds ? needs : needs.slice(0, NEEDS_SHOWN)).map((n) => {
              // F175: the choices of a T3 Code wait answer it from here, as the thread does. The
              // choices of a terminal question do too.
              const answers = answersOf(n)
              const item = (
                <button key={n.id} role={answers.length ? undefined : 'listitem'} className="mw-need" data-kind={n.kind} onClick={() => void openNeed(n)}>
                  <Icon name={NEED_ICON[n.kind]} size={14} />
                  <span className="mw-need-text">
                    <span className="mw-need-meta">{n.project} · {n.label ?? NEED_LABEL[n.kind]}</span>
                    <b>{n.head}</b>
                    <small>{n.why}</small>
                    {n.choices.length > 0 && !answers.length && (
                      <span className="mw-need-choices">
                        {n.choices.slice(0, 4).map((c) => <span key={c} className="mw-chip">{c}</span>)}
                        {n.choices.length > 4 && <span className="mw-chip">and {n.choices.length - 4} more</span>}
                      </span>
                    )}
                  </span>
                </button>
              )
              if (!answers.length) return item
              return (
                <div key={n.id} role="listitem" className="mw-need-item" data-kind={n.kind}>
                  {item}
                  <div className="mw-need-answer" role="group" aria-label={`Answer: ${n.head}`}>
                    {answers.map((c) => (
                      <button key={c.id} className="mw-chip" data-primary={c.id === 'accept' || undefined} onClick={() => void c.run()}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
            {needs.length > NEEDS_SHOWN && (
              <button className="mw-needs-more" aria-expanded={allNeeds} onClick={() => setAllNeeds(!allNeeds)}>
                {allNeeds ? 'Show fewer' : `Show ${needs.length - NEEDS_SHOWN} more`}
              </button>
            )}
            {t3error && <p className="mw-error" role="alert">{t3error}</p>}
          </div>
        )}
        <nav className="mw-projects">
          {projects.map((p, i) => {
            const own = chatsOf(views, p.id)
            const open = p.id === project.id
            const last = shownChat(views, current, p.id)
            return (
              <div key={p.id} className="mw-group">
                <button
                  className="mw-project"
                  aria-current={open || undefined}
                  title={i < 9 ? `${p.name} (${mac ? 'Cmd' : 'Ctrl'}+${i + 1})` : p.name}
                  onClick={() => !open && void useStore.getState().open(p.id)}
                  {...projectMenuProps(p.id)}
                >
                  <ProjectIcon id={p.id} />
                  <span className="mw-project-name">{p.name}</span>
                  {i < 9 && <kbd className="mw-key" aria-hidden="true">{mac ? '⌘' : 'Ctrl+'}{i + 1}</kbd>}
                </button>
                {t3on &&
                  // A thread with no message is only an open composer: it shows while it is on the screen.
                  threadsOf(t3snap, p.id).filter((t) => t.status !== 'idle' || (open && t.id === t3thread?.id)).map((t) => {
                    const st = threadStatus(t, waitOf({ answered: t3answered }, t))
                    return (
                      <button
                        key={t.id}
                        className="mw-session"
                        data-thread={t.id}
                        aria-current={(open && t.id === t3thread?.id) || undefined}
                        onClick={() => openChat(p.id, `t3:${t.id}`)}
                      >
                        <span className="mw-session-mark">
                          <AgentIcon agent={t.agent} />
                          <span className="mw-session-dot" data-status={st.dot} />
                        </span>
                        <span className="mw-session-text">
                          {t.title}
                          <small>{t.agent} · {st.text}</small>
                        </span>
                      </button>
                    )
                  })}
                {open && t3on && <NewThread projectId={project.id} />}
                {!t3on && own.map((c) => (
                  <button
                    key={c.key}
                    className="mw-session"
                    aria-current={(open && c.key === last?.key) || undefined}
                    onClick={() => openChat(p.id, c.key)}
                  >
                    <span className="mw-session-mark">
                      <AgentIcon agent={agentName(c)} />
                      <span className="mw-session-dot" data-status={c.ask ? 'waiting' : c.status} />
                    </span>
                    <span className="mw-session-text">
                      {c.title}
                      <small>{statusText(c)}</small>
                    </span>
                  </button>
                ))}
                {open && own.length > 0 && !web && !t3on && (
                  <>
                    <button className="mw-session mw-new" onClick={() => void useChats.getState().create(project.id, 'claude')}>
                      <Icon name="plus" size={13} /> New Claude chat
                    </button>
                    <button className="mw-session mw-new" onClick={() => void useChats.getState().create(project.id, 'codex')}>
                      <Icon name="plus" size={13} /> New Codex chat
                    </button>
                  </>
                )}
              </div>
            )
          })}
        </nav>
    </>
  )

  return (
    <div className="mw" data-keys={holding || undefined}>
      <main className="mw-main">
        <Stage
          layout={layout}
          onLayout={setLayout}
          parts={parts}
          onParts={useChats.getState().setParts}
          rail={rail}
          chats={!web}
          waiting={needs.length}
          focus={focus}
          onFocus={setFocus}
          render={render}
          badge={(id) => (id === 'changes' ? <ChangeCount id={toolProject.id} /> : null)}
        />
        {legend && <KeysLegend onClose={() => setLegend(false)} />}
      </main>
      <StatusBar project={project} chat={shown} agent={t3on ? `T3 Code${t3thread ? ` · ${t3thread.agent}` : ''}` : null} waiting={needs.length} keys={
        <button className="mw-keys" aria-pressed={legend} aria-expanded={legend} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setLegend(!legend)}>
          <Icon name="keys" size={13} /> Keys
        </button>
      } />
    </div>
  )
}
