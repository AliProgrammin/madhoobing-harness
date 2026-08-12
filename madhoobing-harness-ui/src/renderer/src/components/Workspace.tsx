import { useEffect } from 'react'
import { useStore, type Tab } from '../store'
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

export function Workspace({ project }: { project: Project }): React.JSX.Element {
  const { tab, states, set, lavish, openInBrowser } = useStore()
  const state = states[project.id]
  const mine = lavish.filter((s) => s.projectId === project.id)
  const open = (state?.tickets ?? []).filter((t) => t.status !== 'done').length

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
          {state?.next?.item && (
            <span className="chip" title={state.next.reason}>
              next {state.next.item}
            </span>
          )}
          <button
            className="iconbtn"
            title="Reveal in Finder"
            onClick={() => void window.harness.projects.reveal(project.id)}
          >
            <Icon name="folder" size={14} />
          </button>
        </div>

        <div className="pj-body">
          {tab === 'board' && <BoardPanel project={project} />}
          {tab === 'artifacts' && <ArtifactsPanel project={project} />}
          {tab === 'files' && <FilesPanel project={project} />}
          {tab === 'browser' && <BrowserPanel project={project} />}
        </div>
      </div>
      <Dock project={project} />
    </div>
  )
}
