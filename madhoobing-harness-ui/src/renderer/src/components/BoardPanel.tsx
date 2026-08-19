import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { Project, Status, Ticket } from '@shared/types'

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

export function BoardPanel({ project }: { project: Project }): React.JSX.Element {
  const { states, move, say } = useStore()
  const state = states[project.id]
  const [dragging, setDragging] = useState<Ticket | null>(null)
  const [over, setOver] = useState<Status | null>(null)
  const [detail, setDetail] = useState<Ticket | null>(null)

  useEffect(() => {
    useStore.getState().set('modal', !!detail)
    return () => useStore.getState().set('modal', false)
  }, [detail])

  // The topmost thing owns Escape. Without this it reached the app and closed the whole
  // project, which is a surprising way to dismiss a dialog.
  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setDetail(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [detail])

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

  return (
    <div className="panel scroll">
      <div className="panel-pad">
        <div className="board">
          {COLS.map(([status, label]) => {
            const cards = state.tickets.filter((t) => t.status === status)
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
                      </div>
                      <div className="card-title">{t.title}</div>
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
              <pre className="sheet-text">{detail.body || 'This ticket has no body yet.'}</pre>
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
    </div>
  )
}
