import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { markdown } from '../sanitize'
import { shortView } from '@shared/ticket'
import type { Evidence, LaterItem, Project, ProofFile, ShortTicket, Status, Ticket } from '@shared/types'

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

/** One part of the short form: a small title, then its text. */
function Part({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className="tk-part">
      <div className="eyebrow">
        {title}
        <span className="rule" />
      </div>
      {children}
    </section>
  )
}

/** An image or a video of the proof, inside the ticket. The bridge gives the url that the
 *  page may load, as for an artifact. */
function ProofMedia({ projectId, file, onOpen }: { projectId: string; file: ProofFile; onOpen: () => void }): React.JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setUrl(null)
    setError('')
    void window.harness.files.read(projectId, file.path).then((r) => {
      if (!live) return
      if (r.ok) setUrl(r.data.url)
      else setError(r.error)
    })
    return () => {
      live = false
    }
  }, [projectId, file.path])
  if (error) return <div className="dim3 tk-missing">{error}</div>
  if (!url) return <div className="tk-media tk-media-wait" />
  return file.kind === 'video' ? (
    <video className="tk-media" src={url} controls preload="metadata" />
  ) : (
    <img className="tk-media" src={url} alt={file.shows || file.path} title="Show it larger" onClick={onOpen} />
  )
}

export function BoardPanel({ project }: { project: Project }): React.JSX.Element {
  const { states, move, say, warn, set, openFile, openInBrowser, refresh, milestoneFilters } = useStore()
  const state = states[project.id]
  const [dragging, setDragging] = useState<Ticket | null>(null)
  const [over, setOver] = useState<Status | null>(null)
  const [detail, setDetail] = useState<Ticket | null>(null)
  const [evidence, setEvidence] = useState<Evidence[]>([])
  const [short, setShort] = useState<ShortTicket | null>(null)
  // Counts the reads of the short form: an ask for a proof reads it again.
  const [reads, setReads] = useState(0)
  const [asking, setAsking] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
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

  // The short form, as the CLI gives it. A CLI from before it gives null, and the ticket file
  // is read in its place.
  useEffect(() => {
    if (!detail) return setShort(null)
    let live = true
    void window.harness.ticket.short(project.id, detail.id).then((r) => {
      if (live) setShort(r.ok ? r.data : null)
    })
    return () => {
      live = false
    }
  }, [detail, project.id, reads])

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

  /** "Ask for a screenshot" and "Ask for a video": the CLI records the request on the ticket. */
  const ask = async (ticket: string, want: 'screenshot' | 'video'): Promise<void> => {
    setAsking(want)
    const r = await window.harness.ticket.proof(project.id, ticket, want)
    setAsking(null)
    if (!r.ok) return warn(r.error)
    say(want === 'video' ? 'A video is asked for. The agent records it before the ticket is done.' : 'A screenshot is asked for. The agent adds it before the ticket is done.')
    setReads((n) => n + 1)
  }

  /** "Do it now" on a ticket of the Later list, or "Open again" on a parked one. */
  const bringBack = async (l: LaterItem): Promise<void> => {
    setBusy(l.item)
    const r = l.kind === 'later' ? await window.harness.ticket.now(project.id, l.item) : await window.harness.ticket.unpark(project.id, l.item)
    if (r.ok) say(l.kind === 'later' ? `${l.title} is work for now again` : `${l.title} is open again`)
    else warn(r.error)
    await refresh(project.id)
    setBusy(null)
  }

  // A link in "How to try it" opens in the app's browser, not in the window of the app.
  const followLink = (e: React.MouseEvent): void => {
    const a = (e.target as HTMLElement).closest('a')
    const href = a?.getAttribute('href') ?? ''
    if (!a) return
    e.preventDefault()
    if (!/^https?:\/\//i.test(href)) return
    setDetail(null)
    void openInBrowser(href, project.id)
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
  // The Later list of the CLI: work that is not for now, and parked work. A ticket on it shows
  // only there. A question with no ticket shows only when no milestone is selected.
  const laterAll = state.later ?? []
  const laterIds = new Set(laterAll.map((l) => l.item))
  const later = laterAll.filter((l) => {
    const t = state.tickets.find((x) => x.id === l.item)
    return t ? tickets.includes(t) : !selected.length
  })
  const view = detail ? shortView(detail.body, short, evidence) : null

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
        <div className="board board-5">
          <div className="col col-later" aria-label="Later">
            <div className="col-head">
              <span className="col-title">Later</span>
              <span className="col-count">{later.length}</span>
            </div>
            {later.length ? (
              later.map((l) => {
                const t = state.tickets.find((x) => x.id === l.item)
                const why = l.why || (l.question ? `Question: ${l.question}` : '') || (l.blocker ? `Blocker: ${l.blocker}` : '')
                return (
                  <div className="card card-later" key={l.item} onClick={() => t && setDetail(t)} style={t ? undefined : { cursor: 'default' }}>
                    <span className="card-mark" style={{ background: 'var(--idle)' }} />
                    <div className="card-top">
                      <span className="chip">{l.kind === 'parked' ? 'Parked' : 'Later'}</span>
                    </div>
                    <div className="card-title">{l.title}</div>
                    {why && <div className="card-wait">{why}</div>}
                    {l.since && <div className="card-wait">{l.kind === 'parked' ? 'Parked on' : 'Moved to later on'} {l.since.slice(0, 10)}</div>}
                    <div className="card-foot">
                      <button
                        className="btn btn-sm"
                        disabled={busy !== null}
                        onClick={(e) => {
                          e.stopPropagation()
                          void bringBack(l)
                        }}
                      >
                        {busy === l.item ? 'Working…' : l.kind === 'later' ? 'Do it now' : 'Open again'}
                      </button>
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="dim3" style={{ padding: '16px 8px', fontSize: 12, textAlign: 'center' }}>
                Nothing here
              </div>
            )}
          </div>
          {COLS.map(([status, label]) => {
            const cards = tickets.filter((t) => t.status === status && !laterIds.has(t.id))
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

      {detail && view && (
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
            <div className="sheet-body scroll tk-short">
              {view.goal && (
                <Part title="Goal">
                  <div className="doc" dangerouslySetInnerHTML={{ __html: markdown(view.goal) }} />
                </Part>
              )}
              {view.forWhom && (
                <Part title="For whom and why">
                  <div className="doc" dangerouslySetInnerHTML={{ __html: markdown(view.forWhom) }} />
                </Part>
              )}
              {view.howToTry && (
                <Part title="How to try it">
                  <div className="doc" onClick={followLink} dangerouslySetInnerHTML={{ __html: markdown(view.howToTry) }} />
                </Part>
              )}
              {view.doneWhen.length > 0 && (
                <Part title="Done when">
                  <ul className="tk-done">
                    {view.doneWhen.map((d, i) => (
                      <li key={i} data-checked={d.checked || undefined}>
                        <span className="tk-box" aria-label={d.checked ? 'Done' : 'Not done yet'}>
                          {d.checked && <Icon name="check" size={11} width={2.4} />}
                        </span>
                        <span>{d.text}</span>
                      </li>
                    ))}
                  </ul>
                </Part>
              )}
              <Part title="Proof">
                {view.files.length > 0 ? (
                  <ul className="evidence">
                    {view.files.map((f) => {
                      const entry = evidence.find((e) => e.path === f.path) ?? { date: '', path: f.path, note: f.shows, local: false }
                      return (
                        <li className="tk-proof" key={f.path}>
                          {f.exists && f.kind !== 'other' && <ProofMedia projectId={project.id} file={f} onOpen={() => void show(entry)} />}
                          <div className="evidence-row">
                            {entry.date && <span className="mono dim3">{entry.date}</span>}
                            {f.exists ? (
                              <button className="evidence-path" onClick={() => void show(entry)}>
                                {f.path}
                              </button>
                            ) : (
                              <span className="tk-missing">The file is not on the disk: {f.path}</span>
                            )}
                            {f.shows && <span className="dim">{f.shows}</span>}
                            {entry.local && <span className="dim3">(local only)</span>}
                            {f.exists && (
                              <button className="btn-flat evidence-edit" title={`Open ${f.path} in the Files editor`} onClick={() => edit(f.path)}>
                                Open in the editor
                              </button>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="dim3 tk-none">
                    {view.want ? `A ${view.want} is asked for. No file is there yet.` : 'No proof is there yet.'}
                  </p>
                )}
                <div className="drawer-actions tk-ask">
                  {(['screenshot', 'video'] as const).map((want) => (
                    <button
                      key={want}
                      className="btn btn-sm"
                      aria-pressed={view.want === want}
                      disabled={asking !== null || view.want === want}
                      onClick={() => void ask(detail.id, want)}
                    >
                      <Icon name={want === 'video' ? 'eye' : 'art'} size={12} />
                      {view.want === want ? `${want === 'video' ? 'Video' : 'Screenshot'} asked for` : `Ask for a ${want}`}
                    </button>
                  ))}
                </div>
              </Part>
              {view.details ? (
                <details className="milestone-about tk-details">
                  <summary>Details</summary>
                  <pre className="sheet-text">{view.details}</pre>
                </details>
              ) : (
                !view.goal && !view.forWhom && !view.howToTry && !view.doneWhen.length && (
                  <p className="dim3">This ticket has no body yet.</p>
                )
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
