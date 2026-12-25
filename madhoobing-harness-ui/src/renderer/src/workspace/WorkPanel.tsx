// The Work tab: the slices of the project as a list with the state of each, or as a board with the same
// states: what waits for the user, Later, To do, In progress and Done. It reads the slice files (shared/work.ts), and it reads them again when
// one changes on disk. A row opens its file in Files. Try it shows the steps of the slice beside the
// Browser, with its evidence (TryIt.tsx).
import type { Project } from '@shared/types'
import { questionParts, splitQuestion } from '@shared/ask'
import { useState } from 'react'
import { workBoard, workGroups, workState, type WorkItem } from '@shared/work'
import { useStore } from '../store'
import { Icon } from '../icons'
import { openInFiles, openQuestionPage, showTerminal, tryWork, useChats } from './chats'
import './work-panel.css'

/** The question comes back from Later, and its page opens. */
async function answerNow(project: Project, item: WorkItem): Promise<void> {
  const store = useStore.getState()
  const r = await window.harness.questions.again(project.id, item.id)
  if (!r.ok) return store.warn(r.error)
  await store.refresh(project.id)
  await openQuestionPage(project.id)
}

function Row({ project, item }: { project: Project; item: WorkItem }): React.JSX.Element {
  const state = workState(item)
  return (
    <div className="mw-work-row" data-lane={item.lane} data-id={item.id} data-state={state}>
      <button className="mw-work-open" title={`Open ${item.title} in Files`} onClick={() => openInFiles(project.id, item.path)}>
        {item.waitingOn ? (
          <span className="mw-asks"><Icon name="ask" size={15} /></span>
        ) : (
          <span className="mw-phase" data-lane={item.lane} aria-hidden="true">
            {item.lane === 'done' && <Icon name="check" size={9} width={3} />}
          </span>
        )}
        <span className="mw-work-title">
          {item.title}
          {item.waitingOn && <small>{questionParts(splitQuestion(item.waitingOn).question).title}</small>}
        </span>
        <small className="mw-work-state">{state}</small>
      </button>
      {item.waitingOn || item.asksLater ? (
        <button
          className="mw-work-try mw-work-answer"
          title={item.asksLater ? 'You left this question for later. Answer it now.' : `Answer the questions of ${project.name} on one page`}
          onClick={() => void (item.asksLater ? answerNow(project, item) : openQuestionPage(project.id))}
        >
          <Icon name="ask" size={12} /> Answer
        </button>
      ) : (item.lane === 'done' || item.lane === 'building') && (
        <button className="mw-work-try" title={`Show the steps to try ${item.title} beside the Browser`} onClick={() => tryWork(project.id, item.id)}>
          <Icon name="eye" size={12} /> Try it
        </button>
      )}
    </div>
  )
}

export function WorkPanel({ project, onFiles }: { project: Project; onFiles: () => void }): React.JSX.Element {
  const state = useStore((s) => s.states[project.id])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const view = useChats((s) => s.workView[project.id] ?? 'list')
  const setView = (v: 'list' | 'board'): void => useChats.setState((s) => ({ workView: { ...s.workView, [project.id]: v } }))

  if (!state) return <div className="mw-workp" />
  if (state.old)
    return (
      <div className="mw-workp">
        <div className="mw-work-overview">
          <h3>This project has the old harness</h3>
          <p>Its work shows here after the move. The open tasks become slices, and the old files go to a backup.</p>
          <div className="mw-work-actions">
            <button className="mw-primary" onClick={() => useStore.getState().set('moving', project.id)}>Move it to the new harness</button>
          </div>
        </div>
      </div>
    )
  const items = state.work
  if (!items.length)
    return (
      <div className="mw-workp">
        <div className="mw-work-overview">
          <h3>{state.error ? 'No work in this folder' : 'No work yet'}</h3>
          <p>{state.error ?? 'Ask your agent for the first piece of work. It writes a slice, and the slice shows here.'}</p>
          <div className="mw-work-actions">
            <button className="mw-button" onClick={onFiles}><Icon name="folder" size={15} /> Open files</button>
            <button className="mw-button" onClick={() => showTerminal(project.id, 'project')}>
              <Icon name="term" size={15} /> Open the terminal
            </button>
          </div>
        </div>
      </div>
    )

  const board = view === 'board'
  const filtered = items.filter(
    (item) => `${item.id} ${item.title}`.toLowerCase().includes(query.trim().toLowerCase()) && (status === 'All' || workState(item) === status),
  )
  return (
    <div className="mw-workp">
      <div className="mw-work-nav">
        <b>Slices</b>
        <small>{items.filter((i) => i.lane === 'done').length} of {items.length} done</small>
        <div className="mw-segment mw-end" role="group" aria-label="Show the slices as">
          <button aria-pressed={!board} aria-label="List" title="List" onClick={() => setView('list')}>
            <Icon name="rows" size={14} />
          </button>
          <button aria-pressed={board} aria-label="Board" title="Board" onClick={() => setView('board')}>
            <Icon name="board" size={14} />
          </button>
        </div>
      </div>
      <div className="mw-work-filters">
        <input type="search" aria-label="Filter the slices" placeholder="Filter by title" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label="Filter by state" value={status} onChange={(event) => setStatus(event.target.value)}>
          {['All', 'Waits for you', 'In progress', 'To do', 'Later', 'Done'].map((value) => <option key={value} value={value}>{value === 'All' ? 'All states' : value}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? <div className="mw-work-no-results">No slice matches.</div> : board ? (
        <div className="mw-kanban">
          {workBoard(filtered).map(({ label, items: column }) => (
            <section key={label} className="mw-lane" aria-label={label}>
              <h4>
                {label} <small>{column.length}</small>
              </h4>
              {column.map((item) => <Row key={item.id} project={project} item={item} />)}
            </section>
          ))}
        </div>
      ) : (
        <div className="mw-work-list">
          {workGroups(filtered).map(({ label, items: group }) => {
            // The work of today comes first. A long list of old or later work opens on a click.
            const quiet = (label === 'Later' || label === 'Done') && group.length > 6 && !query && status === 'All'
            return (
              <details key={label} className="mw-work-group" open={!quiet} aria-label={label}>
                <summary><Icon name="chev" size={11} /> {label} <small>{group.length}</small></summary>
                {group.map((item) => <Row key={item.id} project={project} item={item} />)}
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}
