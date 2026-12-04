import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { Skills } from './Skills'
import { Backups } from './Backups'
import { UpdateHarness } from './UpdateHarness'
import { markSeen, unseen } from '../ready'
import { hasQuestions, planOutsidePage, questionLabel, questionsOf, waitsOnYou } from '@shared/attention'
import type { AgentState, Board, Project, ProjectState, Where } from '@shared/types'

const LABEL: Record<AgentState, string> = {
  working: 'Working',
  blocked: 'Blocked',
  idle: 'Idle',
  done: 'Done',
  unknown: 'No agent',
}
const DOT: Record<AgentState, string> = {
  working: 'dot-work',
  blocked: 'dot-wait',
  idle: 'dot-idle',
  done: 'dot-work',
  unknown: 'dot-idle',
}

const total = (b: Board): number => b.todo + b.prog + b.review + b.done

const home = (p: string): string => p.replace(/^\/Users\/[^/]+/, '~')
/** The lane already says the project's name, so the line under it says where that name
 *  lives. Half the string was the name repeated, which is what pushed it off the end. */
const parentOf = (p: string): string => home(p).split('/').slice(0, -1).join('/') || '/'
/** Trim from the front. The end of a path is what tells two projects apart, and CSS
 *  ellipsis only ever eats the end - reversing the text direction to fix that reorders
 *  the leading ~ to the wrong side. */
const fromRight = (text: string, max = 32): string =>
  text.length <= max ? text : '…' + text.slice(-(max - 1))

export function Bar({ board }: { board: Board }): React.JSX.Element {
  const t = Math.max(total(board), 1)
  const seg = (n: number, cls: string, label: string): React.JSX.Element | null =>
    n ? <i key={cls} className={cls} style={{ flex: n / t }} title={`${n} ${label}`} /> : null
  return (
    <div className="bar">
      {seg(board.done, 's-done', 'done')}
      {seg(board.review, 's-review', 'in review')}
      {seg(board.prog, 's-prog', 'building')}
      {seg(board.todo, 's-todo', 'to do')}
    </div>
  )
}

/** Removing a project is two different things, and conflating them is how work gets lost.
 *  Forgetting drops it from this app. Removing the harness deletes the board, the memory
 *  and the artifacts - so it asks first, against the real list of files. */
function RemoveDialog({ project, onClose }: { project: Project; onClose: () => void }): React.JSX.Element {
  const { load, say, warn } = useStore()
  const [plan, setPlan] = useState<{ remove: string[]; keep: string[] } | null>(null)
  // A plan that never arrives would leave the button disabled and the dialog looking hung,
  // so the reason it did not arrive takes its place.
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.harness.projects.uninstallPlan(project.id).then((r) => {
      if (r.ok) setPlan(r.data)
      else setFailed(r.error)
    })
  }, [project.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, busy])

  return (
    <div className="veil" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="palette" style={{ width: 'min(620px, 92vw)' }} role="dialog" aria-label="Remove project">
        <div className="pal-input" style={{ gap: 10 }}>
          <Icon name="x" size={15} />
          <b style={{ flex: 1, fontSize: 14.5 }}>Remove {project.name}</b>
          <span className="kbd">esc</span>
        </div>

        <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* On the web the list is the projects folder itself, so there is nothing to forget. */}
          {window.harness.platform !== 'web' && (
          <div className="lav" style={{ alignItems: 'flex-start' }}>
            <span className="lav-body">
              <div className="lav-title">Forget it here</div>
              <div className="dim3" style={{ fontSize: 12, marginTop: 3 }}>
                Drops it from this app. Every file stays exactly where it is.
              </div>
            </span>
            <button
              className="btn btn-sm"
              disabled={busy}
              onClick={async () => {
                await window.harness.projects.remove(project.id)
                say(`Forgot ${project.name}`)
                onClose()
                await load()
              }}
            >
              Forget
            </button>
          </div>
          )}

          <div className="lav" style={{ alignItems: 'flex-start', borderColor: '#FF5C5C40' }}>
            <span className="lav-body">
              <div className="lav-title" style={{ color: 'var(--fail)' }}>Remove the harness</div>
              <div className="dim3" style={{ fontSize: 12, marginTop: 3 }}>
                Deletes what the harness put there, so opening it again gets a current one.
                The board, <code style={{ fontFamily: 'var(--f-mono)' }}>memory.md</code> and any
                artifacts go with it.
              </div>
            </span>
            <button
              className="btn btn-sm"
              disabled={busy || !plan}
              style={{ borderColor: '#FF5C5C70', color: 'var(--fail)' }}
              onClick={async () => {
                setBusy(true)
                const r = await window.harness.projects.uninstall(project.id)
                setBusy(false)
                r.ok ? say(`Harness removed from ${project.name}`) : warn(r.error)
                onClose()
                await load()
              }}
            >
              {busy ? 'Removing…' : 'Remove'}
            </button>
          </div>

          {!plan && !failed && <div className="dim3" style={{ fontSize: 12 }}>Working out what it would take…</div>}

          {failed && (
            <div className="dim3" style={{ fontSize: 12, color: 'var(--fail)' }}>
              Could not work out what removing takes: {failed}
            </div>
          )}

          {plan && (
            <div>
              <div className="stat-k" style={{ marginBottom: 7 }}>What removing takes ({plan.remove.length})</div>
              <div
                className="scroll mono"
                style={{
                  maxHeight: 170,
                  fontSize: 11.5,
                  lineHeight: 1.8,
                  color: 'var(--text-2)',
                  background: 'var(--sunken)',
                  border: '1px solid var(--line-soft)',
                  borderRadius: 'var(--r-md)',
                  padding: '9px 11px',
                }}
              >
                {plan.remove.map((f) => (
                  <div key={f}>{f}</div>
                ))}
                {plan.keep.map((f) => (
                  <div key={f} className="dim3">
                    kept: {f}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** The tickets and questions that the user parked with "Not yet", in a small list. "Open again"
 *  runs the CLI of the project, then the status of the project loads again. */
function ParkedDialog({ project, onClose }: { project: Project; onClose: () => void }): React.JSX.Element {
  const { states, refresh, say, warn } = useStore()
  const parked = states[project.id]?.parked ?? []
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const openAgain = async (item: string, title: string): Promise<void> => {
    setBusy(item)
    const r = await window.harness.ticket.unpark(project.id, item)
    if (r.ok) say(`${title} is open again`)
    else warn(r.error)
    await refresh(project.id)
    setBusy(null)
  }

  return (
    // The dialog sits inside the card in the tree: a click in it must not open the card.
    <div
      className="veil"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="palette" style={{ width: 'min(620px, 92vw)' }} role="dialog" aria-label={`Parked in ${project.name}`}>
        <div className="pal-input" style={{ gap: 10 }}>
          <Icon name="inbox" size={15} />
          <b style={{ flex: 1, fontSize: 14.5 }}>Parked in {project.name}</b>
          <span className="kbd">esc</span>
        </div>
        <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="dim3" style={{ fontSize: 12, lineHeight: 1.5 }}>
            You said &quot;Not yet&quot; to each of these. The agents do not work on them. &quot;Open again&quot; puts
            the question back on the question page.
          </div>
          {parked.length ? (
            <ol className="backups parked">
              {parked.map((p) => (
                <li key={p.item} className="pick" style={{ alignItems: 'flex-start', cursor: 'default' }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ fontFamily: 'var(--f-sans)' }}>{p.title}</b>
                    {p.question && <small>Question: {p.question}</small>}
                    {p.blocker && <small>Blocker: {p.blocker}</small>}
                    {p.since && <small>Parked on {p.since.slice(0, 10)}</small>}
                  </span>
                  <button className="btn btn-sm" disabled={busy !== null} onClick={() => void openAgain(p.item, p.title)}>
                    {busy === p.item ? 'Opening…' : 'Open again'}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <div className="dim3" style={{ fontSize: 12.5 }}>Nothing is parked now.</div>
          )}
        </div>
      </div>
    </div>
  )
}

/** What a project needs from the user, on its card: one chip for its question page (the cards
 *  and a plan that waits for review, marked when the agent has no more work without an
 *  answer), a plan review that the page does not show, an agent that waits in its terminal or
 *  a ticket in review, the tickets that the user parked, and a feature that is ready to try.
 *  Each chip opens its own place, and never opens the card under it. */
function NeedChips({ project, state }: { project: Project; state?: ProjectState }): React.JSX.Element | null {
  const { attention, openReview, openQuestions, openInBrowser, refresh, say, warn } = useStore()
  const [, setSeen] = useState(0)
  const [showParked, setShowParked] = useState(false)
  const [typing, setTyping] = useState(false)
  if (!state) return null
  // Each types into the agent pane of the project that waits at its prompt.
  const typeInto = async (run: () => ReturnType<typeof window.harness.agent.tell>, done: string): Promise<void> => {
    setTyping(true)
    const r = await run()
    setTyping(false)
    if (r.ok) say(done)
    else warn(r.error)
    await refresh(project.id)
  }
  const q = questionsOf(state)
  const waits = waitsOnYou(project, state)
  const parked = state.parked ?? []
  const ready = unseen(attention.filter((a) => a.projectId === project.id)).filter((a) => a.kind === 'ready')
  const first = ready[0]
  const press = (run: () => void) => (e: React.MouseEvent): void => {
    e.stopPropagation()
    run()
  }
  return (
    <>
      {(state.stalled ?? []).map((s) => (
        <span
          key={s.session}
          className="need-pill need-stop"
          data-wait
          title={`The agent stopped by an error ${s.minutes} min ago, with work left. Continue types "continue" into its terminal.`}
        >
          <Icon name="warn" size={11} />
          Stopped by an error - {s.minutes} min
          <button
            className="need-act"
            disabled={typing}
            onClick={press(() => void typeInto(() => window.harness.agent.continue(project.id, s.host), 'The agent got "continue".'))}
          >
            Continue
          </button>
        </span>
      ))}
      {state.answered && (
        <span className="need-pill" data-wait title={`You sent "${state.answered.title}". The app did not know that the agent waits at its prompt, so it did not type into its terminal.`}>
          <Icon name="send" size={11} />
          Your answers are in - the agent did not continue
          <button
            className="need-act"
            disabled={typing}
            onClick={press(() => void typeInto(() => window.harness.agent.tell(project.id), 'The agent got the line about your answers.'))}
          >
            Tell the agent
          </button>
        </span>
      )}
      {(state.where?.expired ?? []).map((name) => (
        <span key={name} className="need-pill need-stop" title="The last login check of the project failed. Log in again.">
          <Icon name="lock" size={11} />
          Login expired: {name}
        </span>
      ))}
      {hasQuestions(q) && (
        <button
          className="need-pill need-btn need-q"
          data-wait
          data-ready={q.ready || undefined}
          title={q.old
            ? 'Questions from an older harness. Update the harness to get the question page.'
            : [
                q.plan ? `A plan waits for review: ${q.plan.title}. It is first on the page.` : '',
                q.ready ? 'The agent has no more work that it can do with no answer.' : 'The agent continues with other work.',
                ...q.topics.map((t) => `- ${t}`),
              ].filter(Boolean).join('\n')}
          onClick={press(() => void openQuestions(project.id))}
        >
          {q.ready && <span className="dot dot-q" />}
          <Icon name="ask" size={11} />
          {questionLabel(q)}
        </button>
      )}
      {parked.length > 0 && (
        <button
          className="need-pill need-btn need-q"
          title={`You said "Not yet" to ${parked.length === 1 ? 'this' : 'these'}. Show the list.`}
          onClick={press(() => setShowParked(true))}
        >
          <Icon name="inbox" size={11} />
          {parked.length} parked
        </button>
      )}
      {showParked && <ParkedDialog project={project} onClose={() => setShowParked(false)} />}
      {state.review && planOutsidePage(state) && (
        <button
          className="need-pill need-btn"
          data-wait
          title={state.review.title}
          onClick={press(() => void openReview(project.id, state.review?.plan))}
        >
          <Icon name="file" size={11} />
          A plan is ready for review
        </button>
      )}
      {waits > 0 && (
        <span className="need-pill" data-wait title="An agent that waits in its terminal, or a ticket in review">
          <Icon name="bolt" size={11} />
          {waits} awaiting you
        </span>
      )}
      {first && (
        <button
          className="need-pill need-btn need-ready"
          title={`Ready to try: ${first.title.replace(/^Ready to try: /, '')}. ${first.url ? 'Open it' : 'Mark it as seen'}.`}
          onClick={press(() => {
            markSeen(project.id, first.seenKey!)
            setSeen((n) => n + 1)
            if (first.url) void openInBrowser(first.url, project.id)
          })}
        >
          <Icon name="check" size={11} />
          {ready.length} ready to try
        </button>
      )}
    </>
  )
}

/** The 3 first lines of `factory status`, first on the card: finished or not, where to open
 *  it, and what is left. A CLI from before them gives no `where`, and the card shows nothing. */
function WhereLines({ project, where }: { project: Project; where: Where }): React.JSX.Element {
  const { openInBrowser } = useStore()
  const first = where.open[0]
  const counted = where.linesWork !== null && where.linesTotal !== null && where.linesTotal > 0
  return (
    <div className="lane-where">
      <div>
        <span className="k">State</span>
        <b>{where.finished ? 'Finished' : 'Not finished'}</b>
        {where.goal && <span>: {where.goal}</span>}
        {counted && <span className="dim3"> - {where.linesWork} of {where.linesTotal} lines work</span>}
      </div>
      <div>
        <span className="k">Open it</span>
        {first ? (
          <>
            {first.env && <span>{first.env}: </span>}
            <button
              className="where-link"
              title={where.open.map((o) => `${o.env ? `${o.env}: ` : ''}${o.url}`).join('\n')}
              onClick={(e) => {
                e.stopPropagation()
                void openInBrowser(first.url, project.id)
              }}
            >
              {first.url}
            </button>
            {where.open.length > 1 && <span className="dim3"> and {where.open.length - 1} more</span>}
          </>
        ) : (
          <span className="dim3">No address is written in the project rules.</span>
        )}
      </div>
      <div>
        <span className="k">Left</span>
        {where.left || <span className="dim3">Nothing is left.</span>}
      </div>
    </div>
  )
}

function Lane({ project, state }: { project: Project; state?: ProjectState }): React.JSX.Element {
  const { openLane, set, open, behind, load } = useStore()
  const [removing, setRemoving] = useState(false)
  const [skills, setSkills] = useState(false)
  const [backups, setBackups] = useState(false)
  const [updating, setUpdating] = useState(false)
  const isOpen = openLane === project.id
  // The app never writes .factory, so an old harness is reported here and mended by the CLI.
  const stale = behind[project.id]
  const board = state?.board ?? { todo: 0, prog: 0, review: 0, done: 0 }
  const agent = state?.agent ?? 'unknown'
  const openTickets = (state?.tickets ?? []).filter((t) => t.status !== 'done')
  const toggle = (): void => set('openLane', isOpen ? null : project.id)

  return (
    <div className="lane" data-open={isOpen}>
      {/* Not a button: the chips in it are buttons of their own. */}
      <div
        className="lane-head"
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
          e.preventDefault()
          toggle()
        }}
      >
        <span className="lane-mark" style={{ background: project.color }} />
        <span className="lane-id">
          <div className="lane-name">{project.name}</div>
          {/* On the web every project lives in the server's one folder, which is a path
              on that machine and no use to the person reading the page. */}
          {window.harness.platform !== 'web' && (
          <div className="lane-path" title={home(project.path)}>
            {fromRight(parentOf(project.path))}
          </div>
          )}
        </span>
        <span className="lane-state">
          <span className={`dot ${DOT[agent]}`} />
          {LABEL[agent]}
        </span>
        <span className="lane-bar">
          <Bar board={board} />
          <span className="bar-legend">
            <span>
              <b>{board.done}</b> done
            </span>
            {!!board.review && (
              <span>
                <b>{board.review}</b> in review
              </span>
            )}
            {!!board.prog && (
              <span>
                <b>{board.prog}</b> building
              </span>
            )}
            {!!board.todo && (
              <span>
                <b>{board.todo}</b> to do
              </span>
            )}
          </span>
        </span>
        <span className="lane-app dim3">{state?.error ? 'unreadable' : `${total(board)} tickets`}</span>
        <span className="lane-need">
          {stale && (
            <span className="need-pill" title={stale.message}>
              <Icon name="reload" size={11} />
              harness behind
            </span>
          )}
          <NeedChips project={project} state={state} />
        </span>
        <span className="chev">
          <Icon name="chev" size={14} />
        </span>
      </div>
      {state?.where && <WhereLines project={project} where={state.where} />}

      {isOpen && (
        <div className="lane-drawer">
          {window.harness.platform !== 'web' && (
          <>
          <div className="eyebrow">
            Where it lives<span className="rule" />
          </div>
          <div className="pathrow" style={{ marginBottom: 14 }}>
            <span className="mono">{home(project.path)}</span>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                void navigator.clipboard.writeText(project.path)
                useStore.getState().say('Path copied')
              }}
            >
              Copy
            </button>
          </div>
          </>
          )}
          <div className="eyebrow">
            Open work<span className="rule" />
          </div>
          <div className="ticketrow">
            {openTickets.length ? (
              openTickets.map((t) => (
                <span className="tkt" key={t.id} title={t.title}>
                  <b>{t.id}</b>
                  <span>{t.title}</span>
                </span>
              ))
            ) : (
              <span className="dim3" style={{ fontSize: 12.5 }}>
                {state?.error ?? 'Everything is in done. The board is clear.'}
              </span>
            )}
          </div>
          <div className="drawer-actions">
            <button className="btn btn-sm btn-primary" onClick={() => void open(project.id)}>
              Open project
            </button>
            <button className="btn btn-sm" onClick={() => void open(project.id, 'artifacts')}>
              <Icon name="art" size={12} />
              Artifacts
            </button>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => void window.harness.projects.reveal(project.id)}
            >
              <Icon name="folder" size={12} />
              Reveal
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setSkills(true)}>
              <Icon name="bolt" size={12} />
              Skills
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setBackups(true)}>
              <Icon name="reload" size={12} />
              Backup agents
            </button>
            {stale && (
              <button className="btn btn-sm btn-ghost" onClick={() => setUpdating(true)}>
                <Icon name="reload" size={12} />
                Update harness
              </button>
            )}
            <div className="spacer" />
            <button className="btn btn-sm btn-ghost" onClick={() => setRemoving(true)}>
              <Icon name="x" size={12} />
              Remove
            </button>
          </div>
          {removing && <RemoveDialog project={project} onClose={() => setRemoving(false)} />}
          {skills && <Skills projectId={project.id} onClose={() => setSkills(false)} />}
          {backups && <Backups projectId={project.id} onClose={() => setBackups(false)} />}
          {updating && stale && (
            <UpdateHarness
              project={project}
              behind={stale}
              onClose={(why) => {
                setUpdating(false)
                if (why === 'updated') void load()
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}

export function Dashboard(): React.JSX.Element {
  const { projects, states, attention, view, filter, set, addProject, scanProjects } = useStore()
  const shown = filter ? projects.filter((p) => p.id === filter) : projects
  const list = Object.values(states)
  const working = list.filter((s) => s.agent === 'working').length
  // A blocked agent, a question, a plan review, and a ticket wanting a look (with the review
  // gates on) all want you: each is a chip with data-wait on the card of its project.
  // A feature ready to try is news, not a wait: it does not count here.
  const waitingProjects = new Set(attention.filter((a) => a.kind !== 'ready').map((a) => a.projectId)).size
  const sum = (k: keyof Board): number => list.reduce((n, s) => n + s.board[k], 0)
  const openN = sum('todo') + sum('prog') + sum('review')

  if (!projects.length)
    return (
      <div className="page">
        <div className="empty" style={{ marginTop: 90 }}>
          <div className="empty-glyph">
            <Icon name="board" size={20} />
          </div>
          <h3>No projects yet</h3>
          <p>
            Create one from a harness, or add a folder that already has a <code>.factory/</code>
            tree.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn btn-primary btn-sm" onClick={() => set('creating', true)}>
              <Icon name="plus" size={12} />
              Create a project
            </button>
            <button className="btn btn-sm" onClick={() => void addProject()}>
              <Icon name="folder" size={12} />
              Add an existing one
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => void scanProjects()}>
              Scan a folder
            </button>
          </div>
        </div>
      </div>
    )

  return (
    <div className="dash">
      <section className="box box-now">
        <header className="box-head">
          <Icon name="pulse" size={14} />
          Right now<span className="rule" />
        </header>
        <div className="box-in">
          <div className="stats">
            <div className="stat">
              <div className="stat-k">Working</div>
              <div className="stat-v">
                <span className="dot dot-work" style={{ width: 9, height: 9 }} />
                {working}
                <small>of {projects.length}</small>
              </div>
            </div>
            <div className="stat">
              <div className="stat-k">Waiting on you</div>
              <div className="stat-v" style={{ color: 'var(--wait)' }}>
                {waitingProjects}
                <small className="dim3">project{waitingProjects === 1 ? '' : 's'}</small>
              </div>
            </div>
            <div className="stat">
              <div className="stat-k">Open work</div>
              <div className="stat-v">
                {openN}
                <small>tickets</small>
              </div>
              <div className="split">
                <span>
                  <i style={{ background: 'var(--wait)' }} />
                  {sum('review')} in review
                </span>
                <span>
                  <i style={{ background: 'var(--accent)' }} />
                  {sum('prog')} building
                </span>
                <span>
                  <i style={{ background: 'var(--track)' }} />
                  {sum('todo')} to do
                </span>
              </div>
            </div>
            <div className="stat">
              <div className="stat-k">Done</div>
              <div className="stat-v">
                {sum('done')}
                <small>tickets</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="box box-proj">
        <header className="box-head">
          <Icon name="board" size={14} />
          Projects<span className="rule" />
          <div className="seg" role="group" aria-label="Layout">
            {(['lanes', 'table', 'board'] as const).map((v) => (
              <button key={v} aria-pressed={view === v} onClick={() => set('view', v)}>
                <Icon name={v === 'lanes' ? 'rows' : v === 'table' ? 'grid' : 'board'} size={12} />
                {v === 'board' ? 'One board' : v[0].toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
          <div className="filters">
            <button className="fbtn" aria-pressed={!filter} onClick={() => set('filter', null)}>
              All
            </button>
            {projects.map((p) => (
              <button
                key={p.id}
                className="fbtn"
                aria-pressed={filter === p.id}
                onClick={() => set('filter', filter === p.id ? null : p.id)}
              >
                <span className="swatch" style={{ background: p.color }} />
                {p.name.split('-')[0]}
              </button>
            ))}
          </div>
        </header>
        <div className="box-in scroll">
          {view === 'lanes' && (
            <div className="lanes">
              {shown.map((p) => (
                <Lane key={p.id} project={p} state={states[p.id]} />
              ))}
            </div>
          )}
          {view === 'table' && <Table projects={shown} />}
          {view === 'board' && <CrossBoard projects={shown} />}
        </div>
      </section>
    </div>
  )
}

function Table({ projects }: { projects: Project[] }): React.JSX.Element {
  const { states, open } = useStore()
  return (
    <table className="tbl">
      <thead>
        <tr>
          <th style={{ width: '32%' }}>Project</th>
          <th>Agent</th>
          <th style={{ width: '26%' }}>Board</th>
          <th>Kind</th>
          <th>For you</th>
        </tr>
      </thead>
      <tbody>
        {projects.map((p) => {
          const s = states[p.id]
          const agent = s?.agent ?? 'unknown'
          const board = s?.board ?? { todo: 0, prog: 0, review: 0, done: 0 }
          return (
            <tr key={p.id} onClick={() => void open(p.id)}>
              <td>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="swatch" style={{ background: p.color }} />
                  <b style={{ fontWeight: 600 }}>{p.name}</b>
                </span>
              </td>
              <td>
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span className={`dot ${DOT[agent]}`} />
                  {LABEL[agent]}
                </span>
              </td>
              <td>
                <Bar board={board} />
                <span className="mono dim3" style={{ fontSize: 11 }}>
                  {board.done}/{total(board)}
                </span>
              </td>
              <td>
                <span className="chip">{p.kind}</span>
              </td>
              <td>
                <span className="lane-need" style={{ justifyContent: 'flex-start' }}>
                  <NeedChips project={p} state={s} />
                </span>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function CrossBoard({ projects }: { projects: Project[] }): React.JSX.Element {
  const { states, open } = useStore()
  const cols = [
    ['todo', 'To do'],
    ['in-progress', 'In progress'],
    ['in-review', 'In review'],
    ['done', 'Done'],
  ] as const
  const all = projects.flatMap((p) => (states[p.id]?.tickets ?? []).map((t) => ({ t, p })))
  return (
    <div className="board">
      {cols.map(([status, label]) => {
        const cards = all.filter((c) => c.t.status === status).slice(0, 40)
        return (
          <div className="col" key={status}>
            <div className="col-head">
              <span className="col-title">{label}</span>
              <span className="col-count">{all.filter((c) => c.t.status === status).length}</span>
            </div>
            {cards.length ? (
              cards.map(({ t, p }) => (
                <div className="card" key={p.id + t.id} onClick={() => void open(p.id)}>
                  <span className="card-mark" style={{ background: p.color }} />
                  <div className="card-top">
                    <span className="card-id">{t.id}</span>
                    <span className="chip">{p.name.split('-')[0]}</span>
                  </div>
                  <div className="card-title">{t.title}</div>
                </div>
              ))
            ) : (
              <div className="dim3" style={{ padding: '14px 8px', fontSize: 12, textAlign: 'center' }}>
                Nothing here
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
