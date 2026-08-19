import { useEffect, useState } from 'react'
import { useStore, type Tab } from '../store'
import type { HandyNote } from '@shared/types'
import { Icon } from '../icons'
import { BoardPanel } from './BoardPanel'
import { ArtifactsPanel } from './ArtifactsPanel'
import { FilesPanel } from './FilesPanel'
import { BrowserPanel } from './BrowserPanel'
import { Dock } from './Dock'
import type { Project } from '@shared/types'

const TABS: [Tab, string, string][] = [
  ['board', 'Board', 'board'],
  ['artifacts', 'Artifacts', 'art'],
  ['files', 'Files', 'file'],
  ['browser', 'Browser', 'globe'],
]

/** Projects whose "harness behind" question was answered this app run - either way. Asking
 *  again every time the workspace remounts would nag; asking again next launch is right,
 *  because the gap only widens while the app keeps shipping newer harnesses. */
const askedBehind = new Set<string>()

export function Workspace({ project }: { project: Project }): React.JSX.Element {
  const { tab, states, set, lavish, openInBrowser } = useStore()
  const state = states[project.id]
  const mine = lavish.filter((s) => s.projectId === project.id)
  const handy = state?.handy ?? []
  const [notes, setNotes] = useState(false)
  const open = (state?.tickets ?? []).filter((t) => t.status !== 'done').length
  const review = (state?.tickets ?? []).filter((t) => t.status === 'in-review').length

  // The embedded browser is a native view laid over this window, so it has to be told
  // to get out of the way the moment another panel is showing.
  useEffect(() => {
    if (tab !== 'browser') void window.harness.preview.hide()
  }, [tab])

  return (
    <div className="pj">
      <div className="pj-main">
        <div className="tabs" role="tablist">
          {TABS.map(([key, label, icon]) => (
            <button
              key={key}
              className="tab"
              role="tab"
              aria-selected={tab === key}
              onClick={() => set('tab', key)}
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
              onClick={() => set('tab', 'board')}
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

/** An old harness is asked about at the door, once per app run: update before the session,
 *  or continue as is. The app never writes .factory itself - Update shells the project's
 *  own CLI, same as the dashboard pill. */
function BehindGate({
  project,
  children,
}: {
  project: Project
  children: React.ReactNode
}): React.JSX.Element {
  const { behind, say, load } = useStore()
  const [busy, setBusy] = useState(false)
  const [, force] = useState(0)
  const gate = behind.includes(project.id) && !askedBehind.has(project.id)

  const answer = async (update: boolean): Promise<void> => {
    if (update) {
      setBusy(true)
      const r = await window.harness.projects.update(project.id)
      setBusy(false)
      if (!r.ok) return say(r.error)
      say(r.data ? 'Harness updated - CLI and skills refreshed' : 'Already current')
      await load()
    }
    askedBehind.add(project.id)
    force((n) => n + 1)
  }

  if (!gate) return <>{children}</>
  return (
    <aside className="dock" style={{ width: 560 }}>
      <div className="behind-ask">
        <div className="behind-card">
          <Icon name="reload" size={16} />
          <b>This project&rsquo;s harness is older than the app&rsquo;s</b>
          <p className="dim3">
            Update rewrites <code>.factory/cli.mjs</code> and refreshes the harness skills, so this
            session gets the current commands and agreement text. The board and <code>memory.md</code>{' '}
            are never touched. A session already running in herdr keeps its old context either way -
            restart its Claude to pick the update up.
          </p>
          <div className="behind-actions">
            <button className="btn btn-primary" disabled={busy} onClick={() => void answer(true)}>
              {busy ? 'Updating…' : 'Update, then open the session'}
            </button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => void answer(false)}>
              Continue as is
            </button>
          </div>
        </div>
      </div>
    </aside>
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
            {n.vault && <span className="handy-tag" title="Kept in Automic Vault">vault</span>}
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
