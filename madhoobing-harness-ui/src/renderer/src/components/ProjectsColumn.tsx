import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { useNow } from '../now'
import { markSeen, unseen } from '../ready'
import { fitNow, useFit } from '../fit'
import {
  answersOf,
  clampWidth,
  decidedAge,
  decidedRows,
  dockForOpenColumn,
  groupsOf,
  initials,
  keyLabels,
  nextNeed,
  reverseWords,
  rowsOf,
  shortAge,
  summaryOf,
  type DecidedRow,
  type Row,
} from '../column'
import { Skills } from './Skills'
import { Backups } from './Backups'
import { UpdateHarness } from './UpdateHarness'
import { RemoveProject } from './RemoveProject'
import type { Project } from '@shared/types'

export const MAC = window.harness.platform === 'darwin' || (window.harness.platform === 'web' && /Mac/.test(navigator.platform))
const KEYS = keyLabels(MAC)

/** The rows of the column, from the store as it is now. */
export function currentRows(): Row[] {
  const { projects, states, attention, behind } = useStore.getState()
  return rowsOf({ projects, states, attention: unseen(attention), behind })
}

/** Open what a row points at. A project that needs the user opens with its question on top
 *  and its terminal in view. A plan has its own button, so the row opens the project. */
export function openRow(row: Row): void {
  const s = useStore.getState()
  const id = row.project.id
  // On a phone the column was over the page: the project takes its place.
  if (s.drawer) s.set('drawer', false)
  if (row.wait && row.wait.kind !== 'plan') return void s.openWait(row.wait)
  if (row.wait) {
    s.set('reveal', id)
    if (id !== s.openId) void s.open(id)
    return
  }
  if (row.ready) {
    markSeen(id, row.ready.seenKey!)
    // The seen list is in localStorage: a new array makes the column read it again.
    s.set('attention', [...s.attention])
    if (row.ready.url) return void s.openInBrowser(row.ready.url, id)
  }
  if (id !== s.openId) void s.open(id)
}

/** Go to the next project that needs the user. A plan opens in its review. */
export function openNext(): void {
  const row = nextNeed(currentRows(), useStore.getState().openId)
  if (!row?.wait) return useStore.getState().say('Nothing needs you')
  void useStore.getState().openWait(row.wait)
}

/** Fold the column to the rail, or open it again. The choice is kept. On a phone the column
 *  shows over the page and hides again. A column that the window squeezed to the rail opens
 *  when the dock gives it the room: the dock gets narrower, down to its minimum. */
export function toggleColumn(): void {
  const s = useStore.getState()
  const fit = fitNow()
  if (fit.phone) return s.set('drawer', !s.drawer)
  if (!fit.folded) return s.setLayout({ columnFolded: true })
  if (fitNow({ columnFolded: false }).squeezed) {
    const dock = dockForOpenColumn(window.innerWidth, s.layout.columnWidth, s.dockWidth)
    if (dock === null || fitNow({ columnFolded: false, dockWidth: dock }).squeezed)
      return s.say('The window is too narrow for the open column. Put the pointer on the rail to see the column.')
    s.setDockWidth(dock)
  }
  s.setLayout({ columnFolded: false })
}

type Dialog = { kind: 'skills' | 'backups' | 'update' | 'remove'; project: Project }

export function ProjectsColumn(): React.JSX.Element {
  const { projects, states, attention, behind, openId, drawer, setLayout, set, scanProjects, openReview, load } = useStore()
  const now = useNow()
  const fit = useFit()
  const [drag, setDrag] = useState<number | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  // The list "Decided without you" is closed until the user opens it: it never asks for a look.
  const [decidedOpen, setDecidedOpen] = useState(false)

  // The menu closes on a click outside it and on Escape.
  useEffect(() => {
    if (!menu) return
    const down = (e: MouseEvent): void => {
      if (!(e.target as Element).closest('.pmenu, .pi-more')) setMenu(null)
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setMenu(null)
    }
    window.addEventListener('mousedown', down)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('mousedown', down)
      window.removeEventListener('keydown', key, true)
    }
  }, [menu])

  const rows = useMemo(() => rowsOf({ projects, states, attention: unseen(attention), behind }), [projects, states, attention, behind])
  const decided = useMemo(() => decidedRows(projects, states), [projects, states])
  const width = drag ?? fit.column
  const folded = fit.folded
  // Over the page, the column stays while the user works in it: the phone drawer, or the list
  // of decisions opened from the rail.
  const pinned = fit.phone ? drawer : folded && decidedOpen && decided.length > 0

  // A pinned column closes on a click outside it and on Escape. A menu or a dialog closes first.
  useEffect(() => {
    if (!pinned) return
    const close = (): void => (fit.phone ? set('drawer', false) : setDecidedOpen(false))
    const down = (e: MouseEvent): void => {
      const t = e.target as Element
      if (!t.closest('.pcol, .tb-col, .pmenu, [role="dialog"]')) close()
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || useStore.getState().palette || menu || dialog) return
      e.stopPropagation()
      close()
    }
    window.addEventListener('mousedown', down)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('mousedown', down)
      window.removeEventListener('keydown', key, true)
    }
  }, [pinned, fit.phone, menu, dialog, set])

  // On a phone the column hides when a project opens from it.
  useEffect(() => {
    if (useStore.getState().drawer) set('drawer', false)
  }, [openId, set])
  // The phone drawer has no place on a wide window.
  useEffect(() => {
    if (!fit.phone && useStore.getState().drawer) set('drawer', false)
  }, [fit.phone, set])

  // Drag the right edge to change the width. The width is kept when the drag ends. The drag
  // stops where the board side keeps its minimum width beside the dock.
  const startDrag = (e: React.MouseEvent): void => {
    e.preventDefault()
    const startX = e.clientX
    const startW = width
    const max = fit.columnMax
    let last = startW
    const move = (ev: MouseEvent): void => {
      last = Math.min(max, clampWidth(startW + ev.clientX - startX))
      setDrag(last)
    }
    const up = (): void => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      document.body.style.cursor = ''
      setDrag(null)
      setLayout({ columnWidth: last })
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  const more = (row: Row, e: React.MouseEvent): void => {
    e.stopPropagation()
    if (menu?.id === row.project.id) return setMenu(null)
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setMenu({ id: row.project.id, x: Math.min(r.left, window.innerWidth - 240), y: r.bottom + 4 })
  }

  const column = (
    <Column
      rows={rows}
      now={now}
      openId={openId}
      folded={folded}
      phone={fit.phone}
      answers={answersOf(Object.values(states))}
      decided={decided}
      decidedOpen={decidedOpen}
      onDecided={() => setDecidedOpen(!decidedOpen)}
      onFold={toggleColumn}
      onMore={more}
      onPlan={(row) => void openReview(row.project.id, row.plan ?? undefined)}
      onUpdate={(row) => setDialog({ kind: 'update', project: row.project })}
      onNew={() => set('creating', true)}
      onScan={() => void scanProjects()}
    />
  )
  const menuRow = menu ? rows.find((r) => r.project.id === menu.id) : undefined
  // The menu sits inside the column, so the folded column stays open while the pointer is on it.
  const menuEl = menuRow && menu && (
    <Menu
      row={menuRow}
      x={menu.x}
      y={menu.y}
      onPick={(kind) => {
        setMenu(null)
        if (kind) setDialog({ kind, project: menuRow.project })
      }}
    />
  )

  return (
    <>
      {fit.phone && projects.length > 0 ? (
        // On a phone the column takes no width: the button in the top bar shows it over the page.
        <aside className="pcol" data-mode="phone">
          <div className="pcol-over" data-pin={drawer || undefined}>{column}</div>
          {menuEl}
        </aside>
      ) : folded ? (
        <aside className="pcol" data-mode="rail">
          <Rail
            rows={rows}
            now={now}
            openId={openId}
            decided={decided.length}
            onOpen={toggleColumn}
            onDecided={() => setDecidedOpen(true)}
            onNew={() => set('creating', true)}
          />
          <div className="pcol-over" data-menu={menu ? true : undefined} data-pin={pinned || undefined}>{column}</div>
          {menuEl}
        </aside>
      ) : (
        <aside className="pcol" data-mode="open" style={{ width }}>
          {column}
          {projects.length > 0 && <div className="pcol-grip" onMouseDown={startDrag} title="Drag to change the width" />}
          {menuEl}
        </aside>
      )}
      {dialog?.kind === 'skills' && <Skills projectId={dialog.project.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'backups' && <Backups projectId={dialog.project.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'remove' && <RemoveProject project={dialog.project} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'update' && behind[dialog.project.id] && (
        <UpdateHarness
          project={dialog.project}
          behind={behind[dialog.project.id]}
          onClose={(why) => {
            setDialog(null)
            if (why === 'updated') void load()
          }}
        />
      )}
    </>
  )
}

function Column({
  rows,
  now,
  openId,
  folded,
  phone,
  answers,
  decided,
  decidedOpen,
  onDecided,
  onFold,
  onMore,
  onPlan,
  onUpdate,
  onNew,
  onScan,
}: {
  rows: Row[]
  now: number
  openId: string | null
  folded: boolean
  phone: boolean
  answers: ReturnType<typeof answersOf>
  decided: DecidedRow[]
  decidedOpen: boolean
  onDecided: () => void
  onFold: () => void
  onMore: (row: Row, e: React.MouseEvent) => void
  onPlan: (row: Row) => void
  onUpdate: (row: Row) => void
  onNew: () => void
  onScan: () => void
}): React.JSX.Element {
  if (!rows.length)
    return (
      <div className="colp">
        <div className="cp-empty">
          <h1>No projects yet</h1>
          <p>A project is a folder with a harness. Create one, or let Harness scan a folder and add each harness project in it.</p>
          <button className="btn btn-primary" onClick={onNew}>
            <Icon name="plus" size={13} />
            New project
          </button>
          <button className="btn" onClick={onScan}>
            <Icon name="scan" size={13} />
            Scan a folder
          </button>
          <p className="dim3 cp-hint">Each project gets a row here. A row turns amber when an agent needs you.</p>
        </div>
      </div>
    )

  const sum = summaryOf(rows)
  const foldTitle = phone
    ? 'Close the projects column'
    : folded
      ? `Keep the column open (${KEYS.fold})`
      : `Fold the column to a rail (${KEYS.fold})`
  return (
    <div className="colp">
      <div className="cp-top">
        <div className="cp-h">
          <h1>
            {sum.strong && <span className="cp-n">{sum.strong} </span>}
            {sum.rest}
          </h1>
          <button className="iconbtn" onClick={onFold} title={foldTitle} aria-label={foldTitle}>
            <Icon name={phone ? 'x' : folded ? 'unfoldl' : 'foldl'} size={15} />
          </button>
        </div>
        <p>{sum.sub}</p>
        {sum.count > 0 && (
          <button className="btn cp-next" onClick={openNext}>
            Next that needs you
            <span className="kbd">{KEYS.next}</span>
          </button>
        )}
      </div>

      <nav className="cp-list scroll" aria-label="Projects">
        {groupsOf(rows).map((g) => (
          <div key={g.group} className="cp-block">
            <h2 className={`sec-h cp-grp${g.group === 'need' ? ' hot' : ''}`}>
              {g.label}
              <span className={`count${g.group === 'need' ? ' hot' : ''}`}>{g.rows.length}</span>
            </h2>
            {g.rows.map((row) => (
              <Item key={row.project.id} row={row} now={now} selected={row.project.id === openId} onMore={onMore} onPlan={onPlan} onUpdate={onUpdate} />
            ))}
          </div>
        ))}
      </nav>

      <div className="cp-foot">
        {decided.length > 0 && (
          <section className="cp-dec" aria-label="Decided without you">
            <button
              className="btn cp-dec-h"
              aria-expanded={decidedOpen}
              onClick={onDecided}
              title="An agent asked, got no answer in its time limit, and took its default. Each of these choices can be undone."
            >
              <Icon name="undo" size={13} />
              Decided without you
              <span className="count">{decided.length}</span>
            </button>
            {decidedOpen && (
              <div className="cp-dec-list scroll">
                {decided.map((row) => (
                  <Decision key={row.key} row={row} now={now} />
                ))}
              </div>
            )}
          </section>
        )}
        {answers && (
          <dl className="today" title="From factory status: the questions that agents asked, how long they waited on you, and how fast you answered">
            <div className="sec-h">Last {answers.days} days</div>
            <dd>{answers.blockedMinutes} min</dd>
            <dt>agents waited on you</dt>
            {answers.median && (
              <>
                <dd>{answers.median}</dd>
                <dt title="The median time to your answer. For more than one project: the lowest and the highest median.">median answer time</dt>
              </>
            )}
            <dd>{answers.questions}</dd>
            <dt>{answers.questions === 1 ? 'question' : 'questions'} from agents</dt>
          </dl>
        )}
        <div className="cp-add">
          <button className="btn btn-sm" onClick={onNew}>
            <Icon name="plus" size={12} />
            New project
          </button>
          <button className="btn btn-sm btn-ghost" onClick={onScan} title="Add each harness project in a folder">
            <Icon name="scan" size={12} />
            Scan
          </button>
        </div>
        <div className="cp-keys">
          <span><span className="kbd">{KEYS.project}</span>open a project</span>
          <span><span className="kbd">{KEYS.next}</span>next that needs you</span>
          <span><span className="kbd">{KEYS.fold}</span>fold the column</span>
        </div>
      </div>
    </div>
  )
}

function Item({
  row,
  now,
  selected,
  onMore,
  onPlan,
  onUpdate,
}: {
  row: Row
  now: number
  selected: boolean
  onMore: (row: Row, e: React.MouseEvent) => void
  onPlan: (row: Row) => void
  onUpdate: (row: Row) => void
}): React.JSX.Element {
  const { project, group } = row
  const age = shortAge(row.since, now)
  const title = row.wait
    ? row.wait.kind === 'plan'
      ? `Open ${project.name}. The plan has its own button.`
      : `Open ${project.name} and show the question`
    : `Open ${project.name}${row.key ? ` (${KEYS.project.replace('1-9', String(row.key))})` : ''}`
  return (
    <div
      className={`pi ${group}${row.text || row.plan || row.behind ? '' : ' one'}`}
      role="button"
      tabIndex={0}
      data-sel={selected}
      title={title}
      onClick={() => openRow(row)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) openRow(row)
      }}
    >
      <span className="kbd">{row.key ?? ''}</span>
      <span className="pi-name">
        <span className="swatch" style={{ background: project.color }} />
        <span>{project.name}</span>
      </span>
      <span className="pi-mark">
        {group === 'need' ? (
          <>
            <span className="dot dot-wait" />
            {age && <span className="age">{age}</span>}
          </>
        ) : row.working ? (
          <>
            <span className="dot dot-work" />
            {row.working}
          </>
        ) : null}
        <button className="pi-more" onClick={(e) => onMore(row, e)} aria-label={`Actions of ${project.name}`} title="Skills, backups, update, remove">
          <Icon name="dots" size={14} />
        </button>
      </span>
      {row.text && (
        <span className="pi-why">
          {row.lead && <b>{row.lead}</b>} {row.text}
        </span>
      )}
      {row.plan && (
        <span className="pi-act">
          <button
            className="btn btn-sm"
            onClick={(e) => {
              e.stopPropagation()
              onPlan(row)
            }}
          >
            <Icon name="file" size={12} />
            <span className="el">Open the plan in Interrogator</span>
          </button>
        </span>
      )}
      {row.behind && (
        <button
          className="pi-upd"
          title={row.behind.message}
          onClick={(e) => {
            e.stopPropagation()
            onUpdate(row)
          }}
        >
          <Icon name="up" size={12} />
          Update harness{row.behind.have ? `: v${row.behind.have} to v${row.behind.latest}` : ` to v${row.behind.latest}`}
        </button>
      )}
    </div>
  )
}

/** One choice that an agent took without the user. Nothing here runs the agent: "Seen" and
 *  "Record" only tell the CLI what the user did, and the agent of the project does the undo. */
function Decision({ row, now }: { row: DecidedRow; now: number }): React.JSX.Element {
  const { project, decision: d } = row
  const [how, setHow] = useState(false)
  const [words, setWords] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const age = decidedAge(d, now)
  const { say, warn, refresh } = useStore.getState()

  const copy = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  }
  const seen = async (): Promise<void> => {
    setBusy(true)
    const r = await window.harness.decided.seen(project.id, d.n)
    setBusy(false)
    if (!r.ok) return warn(r.error)
    await refresh(project.id)
  }
  const record = async (): Promise<void> => {
    const said = (words ?? '').replace(/\s+/g, ' ').trim()
    if (!said) return warn('Type what you want the agent to do')
    setBusy(true)
    const r = await window.harness.decided.reversed(project.id, d.n, said)
    setBusy(false)
    if (!r.ok) return warn(r.error)
    const copied = await copy(said)
    say(copied ? `Recorded. The words are copied: paste them in the terminal of ${project.name}.` : `Recorded. Say the words to the agent of ${project.name}.`)
    await refresh(project.id)
  }

  return (
    <div className="dec">
      <div className="dec-top">
        <span className="swatch" style={{ background: project.color }} />
        <span className="dec-proj">{project.name}</span>
        <span className="dec-age" title={new Date(d.decidedAt).toLocaleString()}>{age}</span>
      </div>
      <p className="dec-q" title={d.context ? `${d.question}\n${d.context}` : d.question}>{d.question}</p>
      <p className="dec-took">
        <b>took:</b> {d.default}
      </p>
      {how && <p className="dec-how">To reverse: {d.undo}</p>}
      {words !== null ? (
        <form
          className="dec-rev"
          onSubmit={(e) => {
            e.preventDefault()
            void record()
          }}
        >
          <label htmlFor={`rev-${row.key}`}>Say this to the agent of {project.name}. Change the words if you want.</label>
          <textarea
            id={`rev-${row.key}`}
            rows={3}
            value={words}
            autoFocus
            onChange={(e) => setWords(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation()
                setWords(null)
              }
            }}
          />
          <div className="dec-act">
            <button type="submit" className="btn btn-sm" disabled={busy || !words.trim()} title="Record in the project that you reverse this choice">
              Record
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => void copy(words).then((ok) => (ok ? say('Copied') : warn('The browser did not allow the copy')))}
            >
              Copy
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setWords(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="dec-act">
          <button className="btn-flat" aria-expanded={how} onClick={() => setHow(!how)}>
            How to reverse
          </button>
          <button className="btn-flat" disabled={busy} onClick={() => setWords(reverseWords(d))}>
            Reverse
          </button>
          <button className="btn-flat" disabled={busy} onClick={() => void seen()} title="Keep the choice. It leaves this list.">
            Seen
          </button>
        </div>
      )}
    </div>
  )
}

function Rail({
  rows,
  now,
  openId,
  decided,
  onOpen,
  onDecided,
  onNew,
}: {
  rows: Row[]
  now: number
  openId: string | null
  decided: number
  onOpen: () => void
  onDecided: () => void
  onNew: () => void
}): React.JSX.Element {
  const sum = summaryOf(rows)
  const openTitle = `Open the projects column (${KEYS.fold})`
  return (
    <nav className="rail" aria-label="Projects">
      <button className="iconbtn" onClick={onOpen} title={openTitle} aria-label={openTitle}>
        <Icon name="unfoldl" size={15} />
      </button>
      {sum.count ? (
        <span className="rail-n" title={`${sum.strong} ${sum.rest}`}>
          {sum.count}
        </span>
      ) : (
        <span className="rail-n calm" title="Nothing needs you">
          <Icon name="check" size={14} />
        </span>
      )}
      <div className="rail-list scroll">
        {rows.map((row) => {
          const age = shortAge(row.since, now)
          const dot = row.group === 'need' ? 'dot-wait' : row.group === 'review' ? 'dot-rev' : row.group === 'work' ? 'dot-work' : ''
          const tip = row.group === 'need'
            ? `${row.project.name} needs you - ${row.lead} ${row.text}${age ? ` - waiting ${age}` : ''}`
            : `${row.project.name}${row.text ? ` - ${row.text}` : ''}`
          return (
            <button
              key={row.project.id}
              className={`rt ${row.group}`}
              data-sel={row.project.id === openId}
              style={{ '--c': row.project.color } as React.CSSProperties}
              title={tip}
              aria-label={tip}
              onClick={() => openRow(row)}
            >
              <span className="rt-tile">
                {initials(row.project.name)}
                {dot && <span className={`dot ${dot}`} />}
              </span>
              <span className="rt-cap">{row.group === 'need' ? age || 'wait' : row.key ?? ''}</span>
            </button>
          )
        })}
      </div>
      {decided > 0 && (
        <button
          className="iconbtn rail-b"
          onClick={onDecided}
          title={`Decided without you: ${decided}`}
          aria-label={`Decided without you: ${decided}`}
        >
          <Icon name="undo" size={15} />
          <span className="count">{decided}</span>
        </button>
      )}
      <button className="iconbtn" onClick={onNew} title="New project" aria-label="New project">
        <Icon name="plus" size={15} />
      </button>
    </nav>
  )
}

/** The actions of one project: what the dashboard lane held. */
function Menu({
  row,
  x,
  y,
  onPick,
}: {
  row: Row
  x: number
  y: number
  /** Null closes the menu with no dialog. */
  onPick: (kind: Dialog['kind'] | null) => void
}): React.JSX.Element {
  const { project, behind } = row
  return (
    <div className="pmenu" role="menu" style={{ left: x, top: y }}>
      <div className="pmenu-h">{project.name}</div>
      <button className="pmi" role="menuitem" onClick={() => onPick('skills')}>
        <Icon name="bolt" size={13} />
        Skills
      </button>
      <button className="pmi" role="menuitem" onClick={() => onPick('backups')}>
        <Icon name="reload" size={13} />
        Backup agents
      </button>
      {behind && (
        <button className="pmi" role="menuitem" onClick={() => onPick('update')}>
          <Icon name="up" size={13} />
          Update harness
          <span className="pmi-side">{behind.have ? `v${behind.have} to v${behind.latest}` : `to v${behind.latest}`}</span>
        </button>
      )}
      {window.harness.platform !== 'web' && (
        <button
          className="pmi"
          role="menuitem"
          onClick={() => {
            void navigator.clipboard.writeText(project.path)
            useStore.getState().say('Path copied')
            onPick(null)
          }}
        >
          <Icon name="folder" size={13} />
          Copy the path
        </button>
      )}
      <hr />
      <button className="pmi danger" role="menuitem" onClick={() => onPick('remove')}>
        <Icon name="trash" size={13} />
        Remove the project
      </button>
    </div>
  )
}

/** The workspace before the first project: what a project is, and where to start. */
export function NoProjects(): React.JSX.Element {
  return (
    <div className="pj">
      <div className="pj-main">
        <div className="pj-empty">
          <div>
            <h1>Add your first project</h1>
            <p>
              Harness gives each project a board and a terminal where your agents run. The projects column shows each
              project, and tells you when an agent needs you.
            </p>
            <p>Start in the projects column: create a project, or scan a folder.</p>
          </div>
        </div>
      </div>
      <aside className="dock">
        <div className="dock-head">
          <span className="dock-label">Terminal</span>
        </div>
        <div className="dock-empty">No session yet. A terminal opens here when you add a project.</div>
      </aside>
    </div>
  )
}
