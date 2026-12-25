// The list on the left: what needs you, then the projects with their chats. The user folds a project
// or Needs you, moves a project, and renames or archives a chat (right-click). A project shows its
// five last chats, and each chat that needs a look. A chat that ended while it was not on the screen
// says "New answer" until it opens.
import { useEffect, useRef, useState } from 'react'
import { agentName, type ChatView } from '@shared/chat'
import { NEED_LABEL, type Need } from '@shared/needs'
import { CAPTAIN } from '@shared/captain'
import { NEEDS, mostUrgent } from '@shared/rail'
import type { T3Thread } from '@shared/t3'
import type { Project } from '@shared/types'
import { menuProps } from '../components/ProjectMenu'
import { ago } from '../editor/model'
import { Icon } from '../icons'
import { AgentIcon, ProjectIcon } from '../marks'
import { useStore } from '../store'
import { chatsOf, openChat, showChat, shownChat, statusText, useChats } from './chats'
import { NEED_ICON, answersOf, openNeed } from './needs'
import { chatState, firstChats, fold, listed, moveProject, renameChat, useRail } from './rail'
import { newThread, shownThread, threadsOf, useT3 } from './t3'
import { NewThread } from './T3Chat'
import { CaptainRow } from './Captain'

/** How many waits the list has before "Show all". */
const NEEDS_SHOWN = 3
const DRAG = 'application/x-harness-project'

/** The full name shows under the pointer only when the row cuts it. */
const nameWhenCut = (e: React.MouseEvent<HTMLElement>): void => {
  const el = e.currentTarget
  el.title = el.scrollWidth > el.clientWidth ? (el.firstChild?.textContent ?? '') : ''
}

/** One tick each minute, for "5 min ago". */
function useMinute(): void {
  const [, set] = useState(0)
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), 60_000)
    return () => clearInterval(t)
  }, [])
}

/** Fold or show the chats of all projects, in the head of the list. */
export function FoldAll(): React.JSX.Element {
  const projects = useStore((s) => s.projects)
  const folded = useRail((s) => s.folded)
  const all = projects.length > 0 && projects.every((p) => folded.includes(p.id))
  const label = all ? 'Show the chats of all projects' : 'Fold all projects'
  return (
    <button className="mw-icon" aria-label={label} title={label} onClick={() => fold(projects.map((p) => p.id), !all)}>
      <Icon name={all ? 'openall' : 'foldall'} size={14} />
    </button>
  )
}

function NeedRow({ n }: { n: Need }): React.JSX.Element {
  // The choices of a chat or of a question in a terminal answer it from here, as the chat does.
  const answers = answersOf(n)
  const item = (
    <button role={answers.length ? undefined : 'listitem'} className="mw-need" data-kind={n.kind} onClick={() => void openNeed(n)}>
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
    <div role="listitem" className="mw-need-item" data-kind={n.kind}>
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
}

function NeedsYou({ needs }: { needs: Need[] }): React.JSX.Element {
  const [all, setAll] = useState(false)
  const folded = useRail((s) => s.folded.includes(NEEDS))
  const error = useT3((s) => s.error)
  return (
    <>
      <button className="mw-label" aria-expanded={!folded} title={folded ? 'Show what needs you' : 'Fold what needs you'} onClick={() => fold([NEEDS], !folded)}>
        <span className="mw-arrow" data-open={!folded || undefined}><Icon name="chev" size={11} /></span>
        Needs you
        {needs.length > 0 && <span className="mw-counter" aria-label={`${needs.length} things wait on you`}>{needs.length}</span>}
      </button>
      {!folded && needs.length === 0 && <p className="mw-quiet">No requests right now.</p>}
      {!folded && needs.length > 0 && (
        <div className="mw-needs" role="list">
          {(all ? needs : needs.slice(0, NEEDS_SHOWN)).map((n) => <NeedRow key={n.id} n={n} />)}
          {needs.length > NEEDS_SHOWN && (
            <button className="mw-needs-more" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show ${needs.length - NEEDS_SHOWN} more`}
            </button>
          )}
          {error && <p className="mw-error" role="alert">{error}</p>}
        </div>
      )}
    </>
  )
}

function Rename({ t }: { t: T3Thread }): React.JSX.Element {
  const [name, setName] = useState(t.title)
  // Enter and Escape close the box, and that takes the focus away: only the first one counts.
  const done = useRef(false)
  const end = (keep: boolean): void => {
    if (done.current) return
    done.current = true
    if (keep && name.trim() && name.trim() !== t.title) void renameChat(t.id, name)
    else useRail.setState({ renaming: null })
  }
  return (
    <input
      className="mw-rename"
      aria-label={`New name of ${t.title}`}
      autoFocus
      value={name}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => end(true)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') end(true)
        else if (e.key === 'Escape') end(false)
      }}
    />
  )
}

/** `plan` is what the project of this chat has for the user, when the chat made it. */
export function ChatRow({ t, projectId, current, plan }: { t: T3Thread; projectId: string; current: boolean; plan?: string | null }): React.JSX.Element {
  const answered = useT3((s) => s.answered)
  const news = useRail((s) => s.news)
  const renaming = useRail((s) => s.renaming === t.id)
  const st = chatState(t, answered, news)
  const when = ago(t.updatedAt)
  const mark = (
    <span className="mw-session-mark" title={t.agent}>
      <AgentIcon agent={t.agent} />
      {st.dot !== 'ready' && <span className="mw-session-dot" data-status={st.dot} />}
    </span>
  )
  if (renaming) return <div className="mw-session" data-thread={t.id}>{mark}<Rename t={t} /></div>
  return (
    <button
      className="mw-session"
      data-thread={t.id}
      aria-current={current || undefined}
      onClick={() => openChat(projectId, `t3:${t.id}`)}
      onKeyDown={(e) => {
        if (e.key !== 'F2') return
        e.preventDefault()
        useRail.setState({ renaming: t.id })
      }}
      {...menuProps(projectId, t.id)}
    >
      {mark}
      <span className="mw-session-text" onMouseEnter={nameWhenCut}>
        {t.title}
        <small data-new={st.dot === 'new' || undefined}>
          {plan && ['ready', 'new'].includes(st.dot) ? <b>{plan}</b> : t.captain ? `${st.dot === 'ready' && t.status !== 'idle' ? when : st.text}, from the captain` : st.dot === 'new' ? `${st.text}, ${when}` : st.dot === 'ready' && t.status !== 'idle' ? when : st.text}
        </small>
      </span>
    </button>
  )
}

/** The reserve chat of the app: one row for each of its chats. */
function HarnessChats({ project, open, web, views, current }: { project: Project; open: boolean; web: boolean; views: Record<string, ChatView>; current: Record<string, string> }): React.JSX.Element {
  const own = chatsOf(views, project.id)
  const last = shownChat(views, current, project.id)
  return (
    <>
      {own.map((c) => (
        <button key={c.key} className="mw-session" aria-current={(open && c.key === last?.key) || undefined} onClick={() => openChat(project.id, c.key)}>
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
      {open && own.length > 0 && !web && (['claude', 'codex'] as const).map((a) => (
        <button key={a} className="mw-session mw-new" onClick={() => void useChats.getState().create(project.id, a)}>
          <Icon name="plus" size={13} /> New {a === 'claude' ? 'Claude' : 'Codex'} chat
        </button>
      ))}
    </>
  )
}

function ProjectGroup({ project: p, needs, at, open, t3on, web, mac }: { project: Project; needs: Need[]; at: number; open: boolean; t3on: boolean; web: boolean; mac: boolean }): React.JSX.Element {
  const snap = useT3((s) => s.snap)
  const answered = useT3((s) => s.answered)
  const { views, current } = useChats()
  const news = useRail((s) => s.news)
  const folded = useRail((s) => s.folded.includes(p.id))
  const [all, setAll] = useState(false)
  const [drop, setDrop] = useState<'before' | 'after' | null>(null)
  const shownId = open && t3on ? (shownThread(snap, p.id)?.id ?? null) : null
  const threads = t3on ? listed(threadsOf(snap, p.id), shownId) : []
  const first = firstChats(threads, news, shownId)
  // The last chat of the captain in this project made the plan that waits.
  const waits = needs.find((n) => n.projectId === p.id && ['plan', 'questions', 'single'].includes(n.kind))
  const planner = waits && [...threads].filter((t) => t.captain).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.id
  const plan = waits && (waits.kind === 'plan' || waits.open ? 'Has a plan for you' : 'Has questions for you')
  const count = t3on ? threads.length : chatsOf(views, p.id).length
  const dot = t3on
    ? mostUrgent(threads.map((t) => chatState(t, answered, news).dot).filter((d, i) => d !== 'failed' || i === 0))
    : mostUrgent(chatsOf(views, p.id).map((c) => (c.ask ? 'waiting' : c.status)))
  const side = (e: React.DragEvent<HTMLElement>): 'before' | 'after' => {
    const box = e.currentTarget.getBoundingClientRect()
    return e.clientY < box.top + box.height / 2 ? 'before' : 'after'
  }
  const what = folded ? 'Show' : 'Fold'
  return (
    <div className="mw-group" data-folded={folded || undefined}>
      <div
        className="mw-project-row"
        aria-current={open || undefined}
        data-drop={drop ?? undefined}
        draggable={!web}
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG, p.id)
          e.dataTransfer.effectAllowed = 'move'
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(DRAG)) return
          e.preventDefault()
          setDrop(side(e))
        }}
        onDragLeave={() => setDrop(null)}
        onDrop={(e) => {
          e.preventDefault()
          setDrop(null)
          const id = e.dataTransfer.getData(DRAG)
          if (id && id !== p.id) void moveProject(id, p.id, side(e))
        }}
        {...menuProps(p.id)}
      >
        <button className="mw-arrow" data-open={!folded || undefined} aria-expanded={!folded} aria-label={`${what} the chats of ${p.name}`} title={`${what} the chats of ${p.name}`} onClick={() => fold([p.id], !folded)}>
          <Icon name="chev" size={12} />
        </button>
        <button
          className="mw-project"
          aria-current={open || undefined}
          title={at < 9 ? `${p.name} (${mac ? 'Cmd' : 'Ctrl'}+${at + 1})` : p.name}
          onClick={() => {
            if (open) return fold([p.id], !folded)
            fold([p.id], false)
            void useStore.getState().open(p.id)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            fold([p.id], e.key === 'ArrowLeft')
          }}
        >
          <ProjectIcon id={p.id} />
          <span className="mw-project-name">{p.name}</span>
          {at < 9 && <kbd className="mw-key" aria-hidden="true">{mac ? '⌘' : 'Ctrl+'}{at + 1}</kbd>}
        </button>
        {folded && count > 0 && (
          <span className="mw-sum" title={`${count} ${count === 1 ? 'chat' : 'chats'}`}>
            {dot && <span className="mw-session-dot" data-status={dot} />}
            {count}
          </span>
        )}
        {t3on && (
          <button
            className="mw-icon mw-plus"
            aria-label={`New chat in ${p.name}`}
            title={`New chat in ${p.name}`}
            onClick={() => {
              fold([p.id], false)
              showChat()
              void newThread(p.id)
              if (!open) void useStore.getState().open(p.id)
            }}
          >
            <Icon name="plus" size={13} />
          </button>
        )}
      </div>
      {!folded && t3on && (
        <>
          {(all ? threads : first).map((t) => <ChatRow key={t.id} t={t} projectId={p.id} current={t.id === shownId} plan={t.id === planner ? plan : null} />)}
          {threads.length > first.length && (
            <button className="mw-session mw-new mw-more" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show ${threads.length - first.length} more`}
            </button>
          )}
          {open && <NewThread projectId={p.id} />}
        </>
      )}
      {!folded && !t3on && <HarnessChats project={p} open={open} web={web} views={views} current={current} />}
    </div>
  )
}

export function ProjectList({ project, needs, t3on }: { project: Project; needs: Need[]; t3on: boolean }): React.JSX.Element {
  const projects = useStore((s) => s.projects)
  const { platform } = window.harness
  useMinute()
  return (
    <>
      {t3on && <CaptainRow open={project.id === CAPTAIN} />}
      <NeedsYou needs={needs} />
      <nav className="mw-projects">
        {projects.map((p, i) => <ProjectGroup key={p.id} project={p} needs={needs} at={i} open={p.id === project.id} t3on={t3on} web={platform === 'web'} mac={platform === 'darwin'} />)}
      </nav>
    </>
  )
}
