import { useEffect, useState } from 'react'
import { useStore, type Tab } from '../store'
import type { HandyNote } from '@shared/types'
import { Icon } from '../icons'
import { BoardPanel } from './BoardPanel'
import { ArtifactsPanel } from './ArtifactsPanel'
import { FilesPanel } from './FilesPanel'
import { BrowserPanel } from './BrowserPanel'
import { Dock } from './Dock'
import { UpdateHarness } from './UpdateHarness'
import type { Project } from '@shared/types'

const TABS: [Tab, string, string][] = [
  ['board', 'Board', 'board'],
  ['artifacts', 'Artifacts', 'art'],
  ['files', 'Files', 'file'],
  ['browser', 'Browser', 'globe'],
]

/** Projects whose "harness behind" question was answered this app run - either way. Asking
 *  again every time the workspace remounts would nag. "Not now" is kept on disk for that
 *  version and skips the question next launch too; an escape or a close is not, so a
 *  newer harness, or the next launch, asks again - the gap only widens while the app keeps
 *  shipping newer harnesses. */
const askedBehind = new Set<string>()

export function Workspace({ project }: { project: Project }): React.JSX.Element {
  const { tab, states, set, lavish, openInBrowser } = useStore()
  const state = states[project.id]
  const mine = lavish.filter((s) => s.projectId === project.id)
  const handy = state?.handy ?? []
  const [notes, setNotes] = useState(false)
  // On a phone the terminal and the panel take turns; on the desktop this is never read.
  const [dock, setDock] = useState(false)
  const show = (key: Tab): void => {
    set('tab', key)
    setDock(false)
  }
  const open = (state?.tickets ?? []).filter((t) => t.status !== 'done').length
  const review = (state?.tickets ?? []).filter((t) => t.status === 'in-review').length

  // The embedded browser is a native view laid over this window, so it has to be told
  // to get out of the way the moment another panel is showing.
  useEffect(() => {
    if (tab !== 'browser') void window.harness.preview.hide()
  }, [tab])

  return (
    <div className="pj" data-show={dock ? 'dock' : 'panel'}>
      <div className="pj-main">
        <div className="tabs" role="tablist">
          <div className="tabs-in">
          {TABS.map(([key, label, icon]) => (
            <button
              key={key}
              className="tab"
              role="tab"
              aria-selected={tab === key}
              onClick={() => show(key)}
            >
              <Icon name={icon} size={13} />
              {label}
              {key === 'board' && open > 0 && <span className="badge">{open}</span>}
            </button>
          ))}
          <div className="spacer" />
          {/* A review page belongs to the project it was written in, so it is reachable
              from here rather than only from the dashboard. */}
          {mine.map((s) => (
            <span
              key={s.id}
              className="chip chip-live"
              title={s.title}
              onClick={() => void openInBrowser(s.url, project.id)}
              role="button"
            >
              <span className="dot dot-wait" />
              {s.pending > 0 ? `${s.pending} queued` : 'Plan ready'}
            </span>
          ))}
          {/* The queue, where the project can see it. The cards it points at are on the
              board, so pressing it goes there. */}
          {review > 0 && (
            <span
              className="chip chip-live"
              title="Tickets waiting on your review"
              onClick={() => show('board')}
              role="button"
            >
              <span className="dot dot-wait" />
              needs you {review}
            </span>
          )}
          {state?.next?.item && (
            <span className="chip" title={state.next.reason}>
              next {state.next.item}
            </span>
          )}
          {handy.length > 0 && (
            <button
              className="iconbtn"
              aria-pressed={notes}
              title="What you need to try this project"
              onClick={() => setNotes(!notes)}
            >
              <Icon name="inbox" size={14} />
            </button>
          )}
          <button
            className="iconbtn"
            title="Reveal in Finder"
            onClick={() => void window.harness.projects.reveal(project.id)}
          >
            <Icon name="folder" size={14} />
          </button>
          </div>
          {/* The switch a phone shows: the terminal in place of the panel, and back. */}
          <button className="tab tab-dock" aria-pressed={dock} onClick={() => setDock(!dock)}>
            <Icon name="term" size={13} />
            Terminal
          </button>
        </div>

        {notes && handy.length > 0 && (
          <HandyPanel notes={handy} projectId={project.id} onClose={() => setNotes(false)} />
        )}

        <div className="pj-body">
          {tab === 'board' && <BoardPanel project={project} />}
          {tab === 'artifacts' && <ArtifactsPanel project={project} />}
          {tab === 'files' && <FilesPanel project={project} />}
          {tab === 'browser' && <BrowserPanel project={project} />}
        </div>
      </div>
      {/* The dock waits for the answer: mounting it starts the session, and an update that
          lands after the agent read its files is an update the session never sees. */}
      <BehindGate project={project}>
        <Dock project={project} />
      </BehindGate>
    </div>
  )
}

/** An old harness is asked about at the door, once, in a modal the user cannot miss. The
 *  dock waits for the answer: mounting it starts the session, and an update that lands
 *  after the agent read its files is an update the session never sees. */
function BehindGate({
  project,
  children,
}: {
  project: Project
  children: React.ReactNode
}): React.JSX.Element {
  const { behind, load } = useStore()
  const [, force] = useState(0)
  const b = behind[project.id]
  const gate = !!b && !b.notNow && !askedBehind.has(project.id)

  if (!gate) return <>{children}</>
  return (
    <UpdateHarness
      project={project}
      behind={b}
      onClose={(why) => {
        askedBehind.add(project.id)
        force((n) => n + 1)
        if (why === 'updated') void load()
      }}
    />
  )
}

/** What a person needs to try the project, from the two files that hold it: `memory.md`
 *  for the urls and account names, `credentials.md` for the values. It sits under the
 *  header rather than in a dialog, so it can stay open while you use the app. */
function HandyPanel({
  notes,
  projectId,
  onClose,
}: {
  notes: HandyNote[]
  projectId: string
  onClose: () => void
}): React.JSX.Element {
  const { say, openInBrowser } = useStore()
  const copy = (text: string, what: string): void => {
    void navigator.clipboard.writeText(text)
    say(`Copied ${what}`)
  }
  return (
    <div className="handy">
      <div className="handy-head">
        <Icon name="inbox" size={13} />
        Try it yourself
        <span className="rule" />
        <button className="btn-flat" onClick={onClose}>
          hide
        </button>
      </div>
      <div className="handy-in scroll">
        {notes.map((n, i) => (
          <div className="handy-row" key={`${n.label}-${i}`}>
            <span className="handy-label">{n.label || 'note'}</span>
            <span className="handy-body mono">{n.body}</span>
            {n.local && <span className="handy-tag" title="From credentials.md, never committed">local</span>}
            {n.url && (
              <button
                className="btn btn-sm"
                onClick={() => void openInBrowser(n.url!, projectId)}
              >
                Open
              </button>
            )}
            <button className="btn btn-sm btn-ghost" onClick={() => copy(n.body, n.label || 'note')}>
              Copy
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
