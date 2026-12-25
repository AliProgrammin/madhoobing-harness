// A project of the first harness moves to .harness. The dialog shows what becomes a slice before the
// user says yes.
import { useEffect, useRef, useState } from 'react'
import type { InstallPlan, Project } from '@shared/types'
import { ProjectIcon } from '../marks'
import { useStore } from '../store'
import { useCover } from '../cover'
import './project-menu.css'

export function MoveHarness(): React.JSX.Element | null {
  const project = useStore((s) => s.projects.find((p) => p.id === s.moving))
  useCover(!!project)
  return project ? <MoveDialog key={project.id} project={project} /> : null
}

/** How many slices the dialog names. */
const SHOWN = 6

function MoveDialog({ project }: { project: Project }): React.JSX.Element {
  const { set, say, refresh } = useStore.getState()
  const [plan, setPlan] = useState<InstallPlan | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const close = (): void => set('moving', null)
  useEffect(() => {
    box.current?.querySelector('button')?.focus()
    void window.harness.projects.plan(project.path).then((r) => (r.ok ? setPlan(r.data) : setError(r.error)))
  }, [project.path])
  const run = async (): Promise<void> => {
    setBusy(true)
    const r = await window.harness.projects.move(project.id)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    close()
    await refresh(project.id)
    say(`${project.name} is moved. Ask an agent to finish the slice about the move.`)
  }
  const slices = plan?.slices ?? []
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && !busy && close()}>
      <div className="pdel" role="dialog" aria-modal="true" aria-label={`Move ${project.name} to the new harness`} ref={box}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.stopPropagation()
          if (!busy) close()
        }}
      >
        <h2><ProjectIcon id={project.id} size={20} /> Move {project.name} to the new harness?</h2>
        <p>
          The harness goes in one folder, <code>.harness</code>. The old files go to a backup in it, which Git ignores.
          Your code does not change. Stop the agents in this project first.
        </p>
        {!plan && !error && <p>Reading the open work...</p>}
        {plan && (
          <>
            <p>{slices.length ? `${slices.length} open ${slices.length === 1 ? 'task becomes a slice' : 'tasks become slices'}:` : 'There is no open work to move.'}</p>
            {slices.length > 0 && (
              <ul className="pdel-facts">
                {slices.slice(0, SHOWN).map((s) => <li key={s}>{s}</li>)}
                {slices.length > SHOWN && <li>and {slices.length - SHOWN} more</li>}
              </ul>
            )}
          </>
        )}
        {error && <p className="pdel-error" role="alert">{error}</p>}
        <footer>
          <button className="btn" disabled={busy} onClick={close}>Not now</button>
          <button className="btn btn-primary" disabled={busy || !plan} onClick={() => void run()}>{busy ? 'Moving...' : 'Move it'}</button>
        </footer>
      </div>
    </div>
  )
}
