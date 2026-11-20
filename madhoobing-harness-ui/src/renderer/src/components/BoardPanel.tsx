import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { markdown } from '../sanitize'
import type { Evidence, Project, Status, Ticket } from '@shared/types'

const COLS: [Status, string][] = [
  ['todo', 'To do'],
  ['in-progress', 'In progress'],
  ['in-review', 'In review'],
  ['done', 'Done'],
]

/** A blocker only blocks while it is unfinished, and nothing blocks work that is already
 *  done - the CLI resolves it the same way, so the board should say the same thing. */
function waiting(ticket: Ticket, all: Ticket[]): string[] {
  if (ticket.status === 'done') return []
  return ticket.blockedBy.filter((id) => all.find((t) => t.id === id)?.status !== 'done')
}

/** One evidence file open over the ticket: what the bridge read, and the line it came from. */
interface Proof {
  entry: Evidence
  url: string
  kind: string
  ext: string
  text: string | null
}

/** The ticket's text without its `## Evidence` lines: the modal draws those as the list
 *  below, where each one opens, so the same lines are not printed twice. */
function withoutEvidence(body: string): string {
  return body.replace(/^## Evidence\n[\s\S]*?(?=^## |(?![\s\S]))/m, '').trim()
}

export function BoardPanel({ project }: { project: Project }): React.JSX.Element {
  const { states, move, say, warn, set, openFile, milestoneFilters } = useStore()
  const state = states[project.id]
  const [dragging, setDragging] = useState<Ticket | null>(null)
  const [over, setOver] = useState<Status | null>(null)
  const [detail, setDetail] = useState<Ticket | null>(null)
  const [evidence, setEvidence] = useState<Evidence[]>([])
  const [proof, setProof] = useState<Proof | null>(null)

  useEffect(() => {
    useStore.getState().set('modal', !!detail)
    return () => useStore.getState().set('modal', false)
  }, [detail])

  // The CLI reads the evidence off the ticket, so the list says what `ticket show` says.
  useEffect(() => {
    setEvidence([])
    setProof(null)
    if (!detail) return
    let live = true
    void window.harness.ticket.evidence(project.id, detail.id).then((r) => {
      if (live && r.ok) setEvidence(r.data)
    })
    return () => {
      live = false
    }
  }, [detail, project.id])

  // The topmost thing owns Escape. Without this it reached the app and closed the whole
  // project, which is a surprising way to dismiss a dialog.
  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      // A proof sits over the ticket, so it goes first and the ticket stays open.
      if (proof) setProof(null)
      else setDetail(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [detail, proof])

  // A screenshot, a recording and a report open here, over the ticket. A page goes to the
  // app's browser like an artifact does, and anything else goes to the app that owns it.
  const show = async (entry: Evidence): Promise<void> => {
    const r = await window.harness.files.read(project.id, entry.path)
    if (!r.ok) return warn(r.error)
    if (r.data.kind === 'design') {
      setDetail(null)
      const shown = await window.harness.browser.open(r.data.url, project.id)
      if (shown.ok && shown.data) set('tab', 'browser')
      else if (shown.ok) say('Opened in your default browser')
      return
    }
    if (r.data.kind === 'image' || r.data.kind === 'video' || r.data.text !== null) {
      setProof({ entry, ...r.data })
      return
    }
    void window.harness.files.open(project.id, entry.path)
  }

  // A ticket file or an evidence file opens in the Files editor. The ticket's path is absolute.
  const edit = (file: string): void => {
    setProof(null)
    setDetail(null)
    void openFile(file.startsWith(project.path + '/') ? file.slice(project.path.length + 1) : file, project.id)
  }

  if (!state) return <div className="panel" />
  if (state.error)
    return (
      <div className="panel scroll">
        <div className="panel-pad">
          <div className="empty">
            <div className="empty-glyph">
              <Icon name="x" size={20} />
            </div>
            <h3>This project will not read</h3>
            <p>{state.error}</p>
          </div>
        </div>
      </div>
    )

  const drop = (to: Status): void => {
    setOver(null)
    const t = dragging
    setDragging(null)
    if (!t || t.status === to) return
    void move(project.id, t.id, to)
  }

  // Include ticket-only IDs: older projects can name a milestone without a file.
  const milestones = new Map(state.milestones.map((m) => [m.id, m]))
  const milestoneIds = [...new Set([
    ...milestones.keys(),
    ...state.tickets.flatMap((t) => t.milestone ? [t.milestone] : []),
  ])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  const selected = (milestoneFilters[project.id] ?? []).filter((id) => id === '__none__' || milestoneIds.includes(id))
  const tickets = state.tickets.filter((t) => !selected.length || selected.includes(t.milestone ?? '__none__'))
  const selectMilestones = (value: string[]): void => {
    set('milestoneFilters', { ...milestoneFilters, [project.id]: value })
  }

  return (
    <div className="panel scroll">
      <div className="panel-pad">
        <div className="milestone-filter">
          <details className="milestone-picker" key={project.id}>
            <summary>Milestones <span>{selected.length ? selected.map((id) => id === '__none__' ? 'No milestone' : id).join(', ') : 'All milestones'}</span></summary>
            <div className="milestone-options" role="group" aria-label="Milestones">
              <button className="btn btn-sm" onClick={() => selectMilestones([])}>All milestones</button>
              {['__none__', ...milestoneIds].map((id) => (
                <label key={id}>
                  <input type="checkbox" value={id} checked={selected.includes(id)} onChange={(e) =>
                    selectMilestones(e.target.checked ? [...selected, id] : selected.filter((item) => item !== id))
                  } />
                  <span>{id === '__none__' ? 'No milestone' : `${id}${milestones.get(id)?.title ? ` - ${milestones.get(id)!.title}` : ''}`}</span>
                </label>
              ))}
            </div>
          </details>
          {selected.length > 0 && <button className="btn btn-sm" onClick={() => selectMilestones([])}>Clear filter</button>}
          <span className="dim3" role="status">{tickets.length} of {state.tickets.length} tickets</span>
        </div>
        {selected.filter((id) => id !== '__none__').map((id) => {
          const milestone = milestones.get(id)
          return (
          <details className="milestone-about" key={`${project.id}:${id}`}>
            <summary>About this milestone <span>{id}{milestone?.title ? ` - ${milestone.title}` : ''}</span></summary>
            {milestone?.body?.trim() ? (
              <div className="doc" dangerouslySetInnerHTML={{ __html: markdown(milestone.body) }} />
            ) : (
              <p className="dim3">{milestone ? 'This milestone has no description yet.' : 'No milestone file was found for this ID.'}</p>
            )}
          </details>
          )
        })}
        <div className="board">
          {COLS.map(([status, label]) => {
            const cards = tickets.filter((t) => t.status === status)
            return (
              <div
                className="col"
                key={status}
                style={over === status ? { borderColor: 'var(--accent-line)', background: 'var(--accent-bg)' } : undefined}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(status)
                }}
                onDragLeave={() => setOver((s) => (s === status ? null : s))}
                onDrop={() => drop(status)}
              >
                <div className="col-head">
                  <span className="col-title">{label}</span>
                  <span className="col-count">{cards.length}</span>
                </div>
                {cards.length ? (
                  cards.map((t) => (
                    <div
                      className="card"
                      key={t.id}
                      draggable
                      onDragStart={() => setDragging(t)}
                      onDragEnd={() => setDragging(null)}
                      onClick={() => setDetail(t)}
                      style={dragging?.id === t.id ? { opacity: 0.45 } : undefined}
                    >
                      <span
                        className="card-mark"
                        style={{
                          background:
                            status === 'in-review'
                              ? 'var(--wait)'
                              : status === 'done'
                                ? 'var(--work)'
                                : project.color,
                        }}
                      />
                      <div className="card-top">
                        <span className="card-id">{t.id}</span>
                        {t.milestone && <span className="chip">{t.milestone}</span>}
                        {waiting(t, state.tickets).length > 0 && (
                          <span className="chip" title={`waits on ${waiting(t, state.tickets).join(', ')}`}>
                            blocked
                          </span>
                        )}
                        {t.limited && (
                          <span className="chip chip-limit" title="A session hit its usage limit. The ticket waits for another session.">
                            limit
                          </span>
                        )}
                      </div>
                      <div className="card-title">{t.title}</div>
                      {t.limited && state.limitWait && (
                        <div className="card-wait">
                          waiting for limit reset, {state.limitWait.until
                            ? new Date(state.limitWait.until).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
                            : 'time not known'}
                        </div>
                      )}
                      {/* Approving is the whole point of this column, so it happens here
                          rather than only from the dashboard. No Look - you are already in
                          the project. */}
                      {status === 'in-review' && (
                        <div className="card-foot">
                          <button
                            className="btn btn-sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              void move(project.id, t.id, 'done')
                            }}
                          >
                            Approve
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="dim3" style={{ padding: '16px 8px', fontSize: 12, textAlign: 'center' }}>
                    Nothing here
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <p className="dim3" style={{ fontSize: 11.5, marginTop: 14 }}>
          Every move shells <code style={{ fontFamily: 'var(--f-mono)' }}>./factory ticket move</code> — the
          CLI stays the only writer, and a refusal shows here rather than being worked around.
        </p>
      </div>

      {detail && (
        <div className="veil" onClick={() => setDetail(null)}>
          <div className="sheet-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pal-input" style={{ gap: 8 }}>
              <span className="card-id">{detail.id}</span>
              <b style={{ flex: 1, fontSize: 14.5 }}>{detail.title}</b>
              <span className="chip">{detail.status}</span>
              <button className="iconbtn" onClick={() => setDetail(null)} aria-label="Close">
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="sheet-body scroll">
              <pre className="sheet-text">
                {(evidence.length ? withoutEvidence(detail.body) : detail.body) || 'This ticket has no body yet.'}
              </pre>
              {evidence.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  <div className="eyebrow">
                    Evidence
                    <span className="rule" />
                  </div>
                  <ul className="evidence">
                    {evidence.map((e) => (
                      <li className="evidence-row" key={e.path}>
                        <span className="mono dim3">{e.date}</span>
                        <button className="evidence-path" onClick={() => void show(e)}>
                          {e.path}
                        </button>
                        {e.note && <span className="dim">{e.note}</span>}
                        {e.local && <span className="dim3">(local only)</span>}
                        <button className="btn-flat evidence-edit" title={`Open ${e.path} in the Files editor`} onClick={() => edit(e.path)}>
                          Open in the editor
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="drawer-actions" style={{ marginTop: 16 }}>
                {COLS.filter(([s]) => s !== detail.status).map(([s, label]) => (
                  <button
                    key={s}
                    className="btn btn-sm"
                    onClick={() => {
                      void move(project.id, detail.id, s)
                      setDetail(null)
                    }}
                  >
                    Move to {label.toLowerCase()}
                  </button>
                ))}
                <button className="btn btn-sm btn-ghost" onClick={() => edit(detail.path)}>
                  Open in the editor
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    void navigator.clipboard.writeText(detail.path)
                    say('Path copied')
                  }}
                >
                  Copy path
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {proof && (
        <div className="veil" onClick={() => setProof(null)}>
          <div
            className="palette"
            style={{ width: 'min(1000px, 94vw)', padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pal-input">
              <b style={{ flex: 1, fontSize: 14 }}>{proof.entry.path.split('/').pop()}</b>
              {proof.entry.local && (
                <span className="mono dim3" style={{ fontSize: 11.5 }}>
                  (local only)
                </span>
              )}
              <button className="btn btn-sm btn-ghost" onClick={() => edit(proof.entry.path)}>
                Open in the editor
              </button>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => void window.harness.files.open(project.id, proof.entry.path)}
              >
                Open elsewhere
              </button>
              <button className="iconbtn" onClick={() => setProof(null)} aria-label="Close">
                <Icon name="x" size={14} />
              </button>
            </div>
            {proof.kind === 'video' || proof.kind === 'image' ? (
              <div style={{ padding: 14, background: 'var(--sunken)', display: 'grid', placeItems: 'center' }}>
                {proof.kind === 'video' ? (
                  <video src={proof.url} controls style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />
                ) : (
                  <img src={proof.url} alt={proof.entry.note} style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />
                )}
              </div>
            ) : (
              <div className="sheet-body scroll" style={{ maxHeight: '70vh', overflow: 'auto' }}>
                {proof.ext === '.md' ? (
                  <div
                    className="doc"
                    dangerouslySetInnerHTML={{ __html: markdown(proof.text ?? '') }}
                  />
                ) : (
                  <pre className="sheet-text">{proof.text}</pre>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
