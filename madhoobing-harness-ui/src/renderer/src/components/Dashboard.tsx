// The home page: what waits for the user on the left, and one row for each project on the right. Or one
// board with the slices of all projects.
import { Fragment, useEffect, useRef, useState } from 'react'
import { menuProps } from './ProjectMenu'
import { useCover } from '../cover'
import { useStore } from '../store'
import { Icon } from '../icons'
import { AgentIcon, ProjectIcon } from '../marks'
import { GROUPS, agentsNow, groupsOf, rank, summary, workNow, type AgentNow, type Group } from '../home'
import { openChat, openPane, useChats } from '../workspace/chats'
import { useRail } from '../workspace/rail'
import { openCaptain, useCaptain, useCaptainState } from '../workspace/Captain'
import { NEED_ICON, answersOf, openNeed, useChatState, useNeeds, useThreads } from '../workspace/needs'
import { NEED_LABEL, type Need, type NeedKind } from '@shared/needs'
import type { Project, ProjectState, UninstallPlan } from '@shared/types'
import './project-menu.css'

const home = (p: string): string => p.replace(/^\/Users\/[^/]+/, '~')

/** Take the harness out of a project. The dialog shows the real list of files first. They go to the
 *  Trash. */
function RemoveDialog({ project, onClose }: { project: Project; onClose: () => void }): React.JSX.Element {
  const { load, say } = useStore.getState()
  const [plan, setPlan] = useState<UninstallPlan | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useCover()
  useEffect(() => {
    box.current?.querySelector('button')?.focus()
    void window.harness.projects.uninstallPlan(project.id).then((r) => (r.ok ? setPlan(r.data) : setError(r.error)))
  }, [project.id])
  const run = async (): Promise<void> => {
    setBusy(true)
    const r = await window.harness.projects.uninstall(project.id)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    say(`The harness of ${project.name} is in the Trash`)
    onClose()
    await load()
  }
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="pdel" role="alertdialog" aria-modal="true" aria-label={`Remove the harness from ${project.name}`} ref={box}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.stopPropagation()
          if (!busy) onClose()
        }}
      >
        <h2><ProjectIcon id={project.id} size={20} /> Remove the harness from {project.name}?</h2>
        <p>The harness goes to the Trash with its slices, so you can put it back. Your code and your documents stay, and the project leaves this list.</p>
        {!plan && !error && <p>Looking at the files...</p>}
        {plan && !plan.blocked && (
          <ul className="pdel-facts pdel-files">
            {plan.remove.map((f) => <li key={f}>{f}</li>)}
            {plan.keep.map((f) => <li key={f} data-keep>stays: {f}</li>)}
          </ul>
        )}
        {(error || plan?.blocked) && <p className="pdel-error" role="alert">{error || plan?.blocked}</p>}
        <footer>
          <button className="btn" disabled={busy} onClick={onClose}>Keep it</button>
          <button className="btn pdel-go" disabled={busy || !plan || !!plan.blocked} onClick={() => void run()}>{busy ? 'Removing...' : 'Move to Trash'}</button>
        </footer>
      </div>
    </div>
  )
}

const OPEN_NEED: Record<NeedKind, string> = {
  'agent-question': 'Open the chat',
  'agent-permission': 'Open the chat',
  plan: 'Review',
  questions: 'Answer',
  single: 'Answer',
  terminal: 'Open the terminal',
}

/** How many waits show before "Show N more". */
const NEEDS_SHOWN = 3
/** How many answers of one question fit beside it. A longer list is in the chat. */
const ANSWERS_SHOWN = 3

/** What waits on the user in all projects, in the words of each question. */
function NeedsList({ needs }: { needs: Need[] }): React.JSX.Element | null {
  const [all, setAll] = useState(false)
  if (!needs.length) return null
  return (
    <section className="hneeds" aria-label="Needs you">
      <h2>Needs you <span className="count">{needs.length}</span></h2>
      <ul>
        {(all ? needs : needs.slice(0, NEEDS_SHOWN)).map((n) => {
          const answers = answersOf(n)
          return (
            <li key={n.id} className="hneed" data-kind={n.kind}>
              <button className="hneed-text" onClick={() => void openNeed(n)}>
                <ProjectIcon id={n.projectId} size={24} />
                <span>
                  <small>{n.project} · {n.label ?? NEED_LABEL[n.kind]}</small>
                  <b>{n.head}</b>
                  <small>{n.why}</small>
                </span>
              </button>
              <span className="hneed-act">
                {answers.length > 0 && answers.length <= ANSWERS_SHOWN ? (
                  answers.map((a) => (
                    <button key={a.id} className="btn btn-sm" onClick={() => void a.run()}>{a.label}</button>
                  ))
                ) : (
                  <button className="btn btn-sm" onClick={() => void openNeed(n)}>{n.open ?? OPEN_NEED[n.kind]}</button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      {needs.length > NEEDS_SHOWN && (
        <button className="hneeds-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show ${needs.length - NEEDS_SHOWN} more`}
        </button>
      )}
    </section>
  )
}

/** What a project needs from the user, on its row. One chip opens the first thing. The list on the left
 *  has them all. */
function NeedChip({ project, state, needs }: { project: Project; state?: ProjectState; needs: Need[] }): React.JSX.Element | null {
  if (state?.old)
    return (
      <button className="need-pill" title="This project has the old harness. See what the move does." onClick={(e) => {
        e.stopPropagation()
        useStore.getState().set('moving', project.id)
      }}>
        <Icon name="reload" size={11} /> Old harness - move it
      </button>
    )
  const [first] = needs
  if (!first) return null
  return (
    <button className="need-pill" title={first.head} onClick={(e) => {
      e.stopPropagation()
      void openNeed(first)
    }}>
      <Icon name={NEED_ICON[first.kind]} size={11} />
      {needs.length > 1 ? `${needs.length} wait for you` : first.label ?? NEED_LABEL[first.kind]}
    </button>
  )
}

const DOES: Record<AgentNow['state'], string> = { working: 'works on', waiting: 'waits for you in', failed: 'stopped by an error in', new: 'has a new answer in' }

/** How many slices the preview of a project lists. */
const PREVIEW = 5

/** One project, one row: what its agents do, the slice that counts now, and what needs a look. A
 *  click opens the project. The arrow shows its open slices. */
function Lane({ project, state, agents, needs }: { project: Project; state?: ProjectState; agents: AgentNow[]; needs: Need[] }): React.JSX.Element {
  const { openLane, set, open } = useStore()
  const [removing, setRemoving] = useState(false)
  const isOpen = openLane === project.id
  const groups = groupsOf(state)
  const now = workNow(state)
  const first = agents[0]
  const listed = [...groups['Waits for you'], ...groups['In progress'], ...groups['To do']]
  const web = window.harness.platform === 'web'

  return (
    <div className="lane" data-open={isOpen}>
      <div className="lane-head" tabIndex={-1} onClick={() => void open(project.id)} {...menuProps(project.id)}>
        <ProjectIcon id={project.id} size={24} />
        {/* The click goes up to the row. The button is for the keyboard. */}
        <button className="lane-name" title={project.name}>{project.name}</button>
        <span className="lane-now">
          {first && (
            <button className="lane-agent" data-state={first.state} title={`Open ${first.title}`} onClick={(e) => {
              e.stopPropagation()
              if (first.chat) openChat(project.id, first.chat)
              else void open(project.id).then(() => openPane(project.id, first.pane))
            }}>
              <AgentIcon agent={first.agent} />
              <span>{first.agent} {DOES[first.state]} {first.title}</span>
              {agents.length > 1 && <i>and {agents.length - 1} more</i>}
            </button>
          )}
          {!state?.old && (
            <span className="lane-work" title={now.title}>
              {state?.error ? state.error : !state ? 'Reading...' : (
                <>
                  <b>{now.word}</b>
                  {now.title && <span>{now.title}</span>}
                </>
              )}
            </span>
          )}
        </span>
        <span className="lane-need"><NeedChip project={project} state={state} needs={needs} /></span>
        <span className="lane-count">
          {groups['To do'].length > 0 && <span>{groups['To do'].length} to do</span>}
          {groups.Later.length > 0 && <small>{groups.Later.length} later</small>}
        </span>
        <button
          className="lane-more"
          aria-expanded={isOpen}
          aria-label={`${isOpen ? 'Hide' : 'Show'} the open slices of ${project.name}`}
          title={`${isOpen ? 'Hide' : 'Show'} the open slices`}
          onClick={(e) => {
            e.stopPropagation()
            set('openLane', isOpen ? null : project.id)
          }}
        >
          <Icon name="chev" size={14} />
        </button>
      </div>

      {isOpen && (
        <div className="lane-drawer">
          {listed.length ? (
            <ul className="lane-slices">
              {listed.slice(0, PREVIEW).map((i) => (
                <li key={i.id}>
                  <small>{GROUPS.find((g) => groups[g].includes(i))}</small>
                  <span>{i.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lane-none">
              {state?.old ? 'The work shows here after the move.' : state?.error ?? (groups.Later.length ? `No open slice. ${groups.Later.length} for later.` : 'No open slice.')}
            </p>
          )}
          {listed.length > PREVIEW && (
            <button className="lane-all" onClick={() => void open(project.id)}>Open the project to see all {listed.length}</button>
          )}
          <div className="drawer-actions">
            <button className="btn btn-sm btn-primary" onClick={() => void open(project.id)}>Open project</button>
            {!web && (
              <button
                className="btn btn-sm btn-ghost"
                title="Copy the path of the folder"
                onClick={() => {
                  void navigator.clipboard.writeText(project.path)
                  useStore.getState().say('Path copied')
                }}
              >
                <span className="mono">{home(project.path)}</span>
              </button>
            )}
            <div className="spacer" />
            {!web && state && !state.old && !state.error && <button className="btn btn-sm btn-ghost" onClick={() => setRemoving(true)}>Remove the harness</button>}
          </div>
          {removing && <RemoveDialog project={project} onClose={() => setRemoving(false)} />}
        </div>
      )}
    </div>
  )
}

/** The captain, above the projects. */
function CaptainLane({ needs }: { needs: Need[] }): React.JSX.Element | null {
  const captain = useCaptain()
  const st = useCaptainState(needs)
  if (!captain) return null
  return (
    <div className="lane">
      <div className="lane-head lane-captain" tabIndex={-1} onClick={() => void openCaptain()} {...menuProps(captain.id)}>
        <ProjectIcon id={captain.id} size={24} />
        <button className="lane-name">Captain</button>
        <span className="lane-now" data-state={st?.dot}>{st ? st.text : 'Tell it what you want, and it sends the work to the right projects.'}</span>
      </div>
    </div>
  )
}

export function Dashboard(): React.JSX.Element {
  const { projects, states, view, set, addProject, scanProjects } = useStore()
  const needs = useNeeds()
  const threads = useThreads()
  const views = useChats((s) => s.views)
  const news = useRail((s) => s.news)
  useChatState()

  if (!projects.length)
    return (
      <div className="empty" style={{ marginTop: 90 }}>
        <div className="empty-glyph">
          <Icon name="folder" size={20} />
        </div>
        <h3>No projects yet</h3>
        <p>
          Create a new project, or add a folder that already has the harness (a <code>.harness</code> folder).
        </p>
        <div className="empty-acts">
          <button className="btn btn-primary" onClick={() => set('creating', true)}>
            <Icon name="plus" size={12} />
            Create a project
          </button>
          <button className="btn" onClick={() => void addProject()}>
            <Icon name="folder" size={12} />
            Add a project folder
          </button>
          <button className="btn btn-ghost" onClick={() => void scanProjects()}>Scan a folder for projects</button>
        </div>
      </div>
    )

  const rows = projects.map((p) => ({ p, state: states[p.id], agents: agentsNow(p.id, states[p.id], Object.values(views), threads, news), needs: needs.filter((n) => n.projectId === p.id) }))
  const count = (g: Group): number => rows.reduce((n, r) => n + groupsOf(r.state)[g].length, 0)
  const agentsIn = (state: AgentNow['state']): number => rows.reduce((n, r) => n + r.agents.filter((a) => a.state === state).length, 0)

  return (
    <div className="dash scroll" data-view={view}>
      <p className="dash-sum" role="status">
        {summary(needs.length, agentsIn('working'), count('In progress'), count('To do'), agentsIn('new')).map((part, i) => (
          <span key={i} data-wait={(i === 0 && needs.length > 0) || undefined}>{part}</span>
        ))}
      </p>
      <NeedsList needs={needs} />
      <section className="hprojects" aria-label="Projects">
        <header>
          <h2>Projects <span className="count">{projects.length}</span></h2>
          <div className="seg" role="group" aria-label="Layout">
            {([['lanes', 'List', 'rows'], ['board', 'One board', 'board']] as const).map(([v, label, icon]) => (
              <button key={v} aria-pressed={view === v} onClick={() => set('view', v)}>
                <Icon name={icon} size={12} />
                {label}
              </button>
            ))}
          </div>
        </header>
        {view === 'lanes' ? (
          <div className="lanes">
            <CaptainLane needs={needs} />
            {[...rows].sort((a, b) => rank(a.state, a.agents) - rank(b.state, b.agents)).map((r) => <Lane key={r.p.id} project={r.p} state={r.state} agents={r.agents} needs={r.needs} />)}
          </div>
        ) : (
          <CrossBoard projects={projects} />
        )}
      </section>
    </div>
  )
}

/** How many cards of one project a column shows, so that no project fills the board. */
const CARDS = 3

/** The slices of all projects in one board. A click on a card opens its project. */
function CrossBoard({ projects }: { projects: Project[] }): React.JSX.Element {
  const { states, open } = useStore()
  const all = projects.map((p) => ({ p, groups: groupsOf(states[p.id]) }))
  return (
    <div className="board">
      {GROUPS.map((g) => {
        const own = all.filter(({ groups }) => groups[g].length)
        return (
          <div className="col" key={g}>
            <div className="col-head">
              <span className="col-title">{g}</span>
              <span className="count">{own.reduce((n, o) => n + o.groups[g].length, 0)}</span>
            </div>
            {own.map(({ p, groups }) => (
              <Fragment key={p.id}>
                {groups[g].slice(0, CARDS).map((i) => (
                  <button className="hcard" key={i.id} onClick={() => void open(p.id)}>
                    <span className="hcard-project">
                      <ProjectIcon id={p.id} size={14} />
                      {p.name}
                    </span>
                    {i.title}
                  </button>
                ))}
                {groups[g].length > CARDS && (
                  <button className="hcard-more" onClick={() => void open(p.id)}>{groups[g].length - CARDS} more in {p.name}</button>
                )}
              </Fragment>
            ))}
            {!own.length && <p className="col-none">Nothing here</p>}
          </div>
        )
      })}
    </div>
  )
}
