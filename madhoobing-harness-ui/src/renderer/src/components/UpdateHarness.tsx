import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { Behind, Project, UpdateReport } from '@shared/types'

type Phase = 'ask' | 'plan' | 'busy' | 'done' | 'failed'

const mono = { fontFamily: 'var(--f-mono)' }

/** A project on an old harness is asked about here, once, with the choice in the user's
 *  hands: update now, see what the update would write first, or not now. The app never
 *  writes .factory itself - both update and its dry run shell the embedded CLI, and what
 *  the CLI reports is shown whole. A warning about a board the project's own ignore rule
 *  still buries is the one line that must never be summarised away. */
export function UpdateHarness({
  project,
  behind,
  onClose,
}: {
  project: Project
  behind: Behind
  /** `notNow` remembers the answer for this version; `later` asks again next launch;
   *  `updated` means the harness moved and the board should be read again. */
  onClose: (why: 'notNow' | 'later' | 'updated') => void
}): React.JSX.Element {
  const { say } = useStore()
  const [phase, setPhase] = useState<Phase>('ask')
  const [plan, setPlan] = useState<UpdateReport | null>(null)
  const [report, setReport] = useState<UpdateReport | null>(null)
  const [error, setError] = useState('')
  // null until git has answered: the buttons that write wait for it, so the warning about
  // a dirty tree is on screen before anyone can act on the tree.
  const [dirty, setDirty] = useState<string[] | null>(null)
  const busy = phase === 'busy' || dirty === null

  useEffect(() => {
    void window.harness.projects.dirty(project.id).then((r) => setDirty(r.ok ? r.data : []))
  }, [project.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation()
        onClose(phase === 'done' ? 'updated' : 'later')
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, busy, phase])

  const preview = async (): Promise<void> => {
    setPhase('busy')
    const r = await window.harness.projects.update(project.id, true)
    if (!r.ok) {
      setError(r.error)
      return setPhase('failed')
    }
    setPlan(r.data)
    setPhase('plan')
  }

  const update = async (): Promise<void> => {
    setPhase('busy')
    const r = await window.harness.projects.update(project.id)
    if (!r.ok) {
      setError(r.error)
      return setPhase('failed')
    }
    setReport(r.data)
    setPhase('done')
    say(r.data.updated ? `${project.name} is on harness version ${r.data.version}` : `${project.name} was already current`)
  }

  const notNow = (): void => {
    void window.harness.projects.notNow(project.id, behind.latest)
    onClose('notNow')
  }

  return (
    <div className="veil" onClick={(e) => e.target === e.currentTarget && !busy && onClose('later')}>
      <div className="palette" style={{ width: 'min(640px, 92vw)', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }} role="dialog" aria-label="Update harness">
        <div className="pal-input" style={{ gap: 10, flexShrink: 0 }}>
          <Icon name="reload" size={15} />
          <b style={{ flex: 1, fontSize: 14.5 }}>
            {phase === 'done' ? `Updated ${project.name}` : `${project.name} is on an older harness`}
          </b>
          <span className="kbd">esc</span>
        </div>

        <div className="scroll update-body" style={{ minHeight: 0, padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {(phase === 'ask' || phase === 'busy') && !plan && (
            <>
              <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                {behind.have
                  ? `This project is on harness version ${behind.have}. The app carries version ${behind.latest}.`
                  : `This project has no version file, so it predates version 1. The app carries version ${behind.latest}.`}
              </div>

              <div>
                <div className="stat-k" style={{ marginBottom: 7 }}>What arrives with the update</div>
                <div className="dim3" style={{ fontSize: 12, lineHeight: 1.6 }}>
                  {behind.since.map((s) => (
                    <div key={s} style={{ color: 'var(--text-2)', marginBottom: 6 }}>
                      {s[0].toUpperCase() + s.slice(1)}.
                    </div>
                  ))}
                  Update rewrites the four things the harness owns: the CLI (
                  <code style={mono}>.factory/cli.mjs</code>), the hooks, the working agreement, and the board&rsquo;s
                  ignore rules in <code style={mono}>.gitignore</code>. A file you edited is kept as yours. The board
                  and <code style={mono}>memory.md</code> are never touched.
                </div>
              </div>

              {behind.missing.length > 0 && (
                <Files title={`Not on disk here (${behind.missing.length})`} files={behind.missing} />
              )}
            </>
          )}

          {plan && phase !== 'done' && phase !== 'failed' && (
            <>
              {plan.updated ? (
                <Files title={`Update would write (${plan.files?.length ?? 0})`} files={plan.files ?? []} />
              ) : (
                <div className="dim3" style={{ fontSize: 12.5 }}>
                  Nothing to write. This project already has this harness&rsquo;s files.
                </div>
              )}
              <Kept report={plan} />
            </>
          )}

          {phase === 'done' && report && (
            <>
              {report.updated ? (
                <Files title={`Written (${report.files?.length ?? 0})`} files={report.files ?? []} />
              ) : (
                <div className="dim3" style={{ fontSize: 12.5 }}>
                  Nothing to write. This project already had this harness&rsquo;s files.
                </div>
              )}
              <Kept report={report} />
              <div className="dim3" style={{ fontSize: 12, lineHeight: 1.6 }}>
                A session already running in herdr keeps its old context. Restart its Claude to pick the update up.
              </div>
            </>
          )}

          {phase === 'failed' && (
            <div
              role="alert"
              style={{
                color: 'var(--fail)',
                fontSize: 12.5,
                lineHeight: 1.6,
                background: '#FF5C5C14',
                border: '1px solid #FF5C5C40',
                borderRadius: 'var(--r-md)',
                padding: '9px 11px',
              }}
            >
              <b>Could not update.</b> {error}
              <div style={{ marginTop: 4 }}>The project keeps working as before.</div>
            </div>
          )}

          {phase !== 'done' && phase !== 'failed' && dirty && dirty.length > 0 && (
            <div
              style={{
                color: 'var(--wait)',
                fontSize: 12.5,
                lineHeight: 1.6,
                background: '#FFB02014',
                border: '1px solid #FFB02040',
                borderRadius: 'var(--r-md)',
                padding: '9px 11px',
              }}
            >
              <b>
                {dirty.length} file{dirty.length === 1 ? ' has' : 's have'} uncommitted changes.
              </b>{' '}
              Update writes into the same tree, so its changes mix with yours. Commit or stash first, or go ahead and
              sort the diff after.
            </div>
          )}
        </div>

        <div className="update-actions" style={{ padding: '0 16px 16px', display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end', flexShrink: 0 }}>
          {phase === 'failed' ? (
            <>
              <button className="btn btn-ghost" onClick={() => onClose('later')}>
                Close
              </button>
              <button className="btn btn-primary" onClick={() => void update()}>
                Try again
              </button>
            </>
          ) : phase === 'done' ? (
            <button className="btn btn-primary" onClick={() => onClose('updated')}>
              Done
            </button>
          ) : (
            <>
              <button className="btn btn-ghost" disabled={busy} onClick={notNow}>
                Not now
              </button>
              {!plan && (
                <button className="btn" disabled={busy} onClick={() => void preview()}>
                  See what changes first
                </button>
              )}
              <button className="btn btn-primary" disabled={busy} onClick={() => void update()}>
                {phase === 'busy' ? 'Working…' : 'Update now'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Files({ title, files }: { title: string; files: string[] }): React.JSX.Element {
  return (
    <div>
      <div className="stat-k" style={{ marginBottom: 7 }}>{title}</div>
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
        {files.map((f) => (
          <div key={f}>{f}</div>
        ))}
      </div>
    </div>
  )
}

/** Everything the CLI said beside the file list: what it kept as yours, what it could not
 *  refresh, and the warning about a board git still refuses. */
function Kept({ report }: { report: UpdateReport }): React.JSX.Element {
  return (
    <>
      {report.kept && report.kept.length > 0 && <Files title={`Kept as yours (${report.kept.length})`} files={report.kept} />}
      {report.missing && report.missing.length > 0 && (
        <Files title={`Still missing on disk (${report.missing.length})`} files={report.missing} />
      )}
      {report.note && (
        <div className="dim3" style={{ fontSize: 12, lineHeight: 1.6 }}>
          {report.note}
        </div>
      )}
      {report.divergence && (
        <div className="dim3" style={{ fontSize: 12, lineHeight: 1.6 }}>
          {report.divergence}
        </div>
      )}
      {report.warning && (
        <div
          role="alert"
          style={{
            color: 'var(--fail)',
            fontSize: 12.5,
            lineHeight: 1.6,
            background: '#FF5C5C14',
            border: '1px solid #FF5C5C40',
            borderRadius: 'var(--r-md)',
            padding: '9px 11px',
          }}
        >
          <b>Warning.</b> {report.warning}
        </div>
      )}
    </>
  )
}
