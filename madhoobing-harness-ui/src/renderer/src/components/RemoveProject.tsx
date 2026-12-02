import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { Project } from '@shared/types'

/** Removing a project is two different things, and conflating them is how work gets lost.
 *  Forgetting drops it from this app. Removing the harness deletes the board, the memory
 *  and the artifacts - so it asks first, against the real list of files. */
export function RemoveProject({ project, onClose }: { project: Project; onClose: () => void }): React.JSX.Element {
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
