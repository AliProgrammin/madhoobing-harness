import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { useNow } from '../now'
import { markSeen, unseen } from '../ready'
import {
  answersOf,
  clampWidth,
  groupsOf,
  initials,
  isFolded,
  keyLabels,
  nextNeed,
  rowsOf,
  shortAge,
  summaryOf,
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

/** Fold the column to the rail, or open it again. The choice is kept. */
export function toggleColumn(): void {
  const { layout, setLayout } = useStore.getState()
  setLayout({ columnFolded: !isFolded(layout.columnFolded, window.innerWidth) })
}

type Dialog = { kind: 'skills' | 'backups' | 'update' | 'remove'; project: Project }

export function ProjectsColumn(): React.JSX.Element {
  const { projects, states, attention, behind, openId, layout, setLayout, set, scanProjects, openReview, load } = useStore()
  const now = useNow()
  const [winW, setWinW] = useState(window.innerWidth)
  const [drag, setDrag] = useState<number | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)

  useEffect(() => {
    const resize = (): void => setWinW(window.innerWidth)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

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
  const width = drag ?? clampWidth(layout.columnWidth)
  const folded = projects.length > 0 && isFolded(layout.columnFolded, winW)

  // Drag the right edge to change the width. The width is kept when the drag ends.
  const startDrag = (e: React.MouseEvent): void => {
    e.preventDefault()
    const startX = e.clientX
    const startW = width
    let last = startW
    const move = (ev: MouseEvent): void => {
      last = clampWidth(startW + ev.clientX - startX)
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
      answers={answersOf(Object.values(states))}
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
      {folded ? (
        <aside className="pcol" data-mode="rail">
          <Rail rows={rows} now={now} openId={openId} onOpen={toggleColumn} onNew={() => set('creating', true)} />
          <div className="pcol-over" data-menu={menu ? true : undefined}>{column}</div>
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
  answers,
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
  answers: ReturnType<typeof answersOf>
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
  const foldTitle = folded ? `Keep the column open (${KEYS.fold})` : `Fold the column to a rail (${KEYS.fold})`
  return (
    <div className="colp">
      <div className="cp-top">
        <div className="cp-h">
          <h1>
            {sum.strong && <span className="cp-n">{sum.strong} </span>}
            {sum.rest}
          </h1>
          <button className="iconbtn" onClick={onFold} title={foldTitle} aria-label={foldTitle}>
            <Icon name={folded ? 'unfoldl' : 'foldl'} size={15} />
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

function Rail({
  rows,
  now,
  openId,
  onOpen,
  onNew,
}: {
  rows: Row[]
  now: number
  openId: string | null
  onOpen: () => void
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
