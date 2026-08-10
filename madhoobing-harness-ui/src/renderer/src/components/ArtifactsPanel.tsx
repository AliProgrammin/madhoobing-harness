import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { Artifact, Project } from '@shared/types'

const KB = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`)
const ago = (ms: number): string => {
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`
}

/** What you can narrow the shelf down to. The kinds are the ones you actually look for. */
const FILTERS: [string, string, (a: Artifact) => boolean][] = [
  ['all', 'All', () => true],
  ['design', 'Pages', (a) => a.kind === 'design'],
  ['image', 'Images', (a) => a.kind === 'image'],
  ['video', 'Video', (a) => a.kind === 'video'],
  ['other', 'Docs', (a) => a.kind === 'other'],
]

export function ArtifactsPanel({ project }: { project: Project }): React.JSX.Element {
  const { states, move, set, say } = useStore()
  const state = states[project.id]
  const [items, setItems] = useState<Artifact[] | null>(null)
  const [kind, setKind] = useState('all')
  // The viewer holds a position in the filtered list rather than one artifact, so the
  // arrow keys and the filter mean the same thing: you move through what you filtered to.
  const [at, setAt] = useState<number | null>(null)
  const [url, setUrl] = useState('')

  useEffect(() => {
    let live = true
    void window.harness.files.artifacts(project.id).then((r) => {
      if (live) setItems(r.ok ? r.data : [])
    })
    return () => {
      live = false
    }
  }, [project.id, state])

  const match = FILTERS.find((f) => f[0] === kind)?.[2] ?? (() => true)
  const shown = (items ?? []).filter(match)
  const current = at === null ? null : (shown[at] ?? null)

  // Narrowing the shelf while looking at something keeps you on that artifact when it
  // survives the filter, and closes the viewer when it does not.
  useEffect(() => {
    if (at === null) return
    if (at >= shown.length) setAt(shown.length ? shown.length - 1 : null)
  }, [shown.length, at])

  const openAt = (i: number): void => {
    const a = shown[i]
    if (!a) return
    if (a.kind === 'design') {
      set('tab', 'browser')
      void window.harness.files.read(project.id, a.path).then((r) => {
        if (r.ok) void window.harness.preview.navigate(r.data.url)
      })
      return say(`Opened ${a.name} in the browser`)
    }
    void window.harness.files.read(project.id, a.path).then((r) => {
      if (r.ok) {
        setUrl(r.data.url)
        setAt(i)
      }
    })
  }

  // Whichever way you move, the url follows the position.
  useEffect(() => {
    if (at === null || !current) return
    void window.harness.files.read(project.id, current.path).then((r) => {
      if (r.ok) setUrl(r.data.url)
    })
  }, [at, current?.path, project.id])

  useEffect(() => {
    set('modal', at !== null)
    return () => set('modal', false)
  }, [at, set])

  useEffect(() => {
    if (at === null) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopPropagation()
        setAt((i) => Math.min((i ?? 0) + 1, shown.length - 1))
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopPropagation()
        setAt((i) => Math.max((i ?? 0) - 1, 0))
      } else if (e.key === 'Escape') {
        e.stopPropagation()
        setAt(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [at, shown.length])

  const review = (state?.tickets ?? []).filter((t) => t.status === 'in-review')

  if (!items) return <div className="panel" />

  return (
    <div className="panel scroll">
      <div className="panel-pad">
        {review.length > 0 && (
          <>
            <div className="eyebrow">
              Waiting on you<span className="rule" />
            </div>
            <div className="attn" style={{ marginBottom: 24 }}>
              {review.map((t) => (
                <div className="attn-card" key={t.id}>
                  <span className="attn-icon">
                    <Icon name="eye" size={15} />
                  </span>
                  <span className="attn-body">
                    <div className="attn-title">{t.title}</div>
                    <div className="attn-meta">
                      {t.id} · in review{t.milestone ? ` · ${t.milestone}` : ''}
                    </div>
                  </span>
                  <span className="attn-actions">
                    <button className="btn btn-sm btn-primary" onClick={() => void move(project.id, t.id, 'done')}>
                      <Icon name="check" size={12} />
                      Approve
                    </button>
                    <button className="btn btn-sm" onClick={() => void move(project.id, t.id, 'in-progress')}>
                      Send back
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="toolbar" style={{ marginBottom: 12 }}>
          <div className="eyebrow" style={{ margin: 0 }}>
            All artifacts
          </div>
          <div className="spacer" />
          <div className="filters">
            {FILTERS.map(([id, label, test]) => {
              const n = (items ?? []).filter(test).length
              return (
                <button
                  key={id}
                  className="fbtn"
                  aria-pressed={kind === id}
                  disabled={n === 0 && id !== 'all'}
                  onClick={() => setKind(id)}
                >
                  {label}
                  <span className="mono dim3" style={{ fontSize: 10.5 }}>
                    {n}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {shown.length ? (
          <div className="gallery">
            {shown.map((a, i) => (
              <div className="art" key={a.path} onClick={() => openAt(i)}>
                <div className="art-thumb">
                  <Thumb project={project} artifact={a} />
                </div>
                <div className="art-meta">
                  <div className="art-name">{a.name}</div>
                  <div className="art-sub">
                    <span>
                      {a.kind === 'design' ? 'Design mock' : a.kind === 'video' ? 'Recording' : a.kind === 'image' ? 'Image' : a.ext.slice(1) || 'file'}
                    </span>
                    <span className="dim3">
                      · {KB(a.size)} · {ago(a.mtime)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            <div className="empty-glyph">
              <Icon name="art" size={20} />
            </div>
            <h3>{items.length ? 'Nothing of that kind' : 'No artifacts yet'}</h3>
            <p>
              Mocks, screenshots and recordings land in <code>.factory/artifacts/</code> the moment
              the agent writes one.
            </p>
          </div>
        )}
      </div>

      {current && (
        <div className="veil" onClick={() => setAt(null)}>
          <div
            className="palette"
            style={{ width: 'min(1000px, 94vw)', padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pal-input">
              <button
                className="iconbtn"
                aria-label="Previous"
                disabled={at === 0}
                onClick={() => setAt((i) => Math.max((i ?? 0) - 1, 0))}
              >
                <Icon name="back" size={14} />
              </button>
              <button
                className="iconbtn"
                aria-label="Next"
                disabled={at === shown.length - 1}
                onClick={() => setAt((i) => Math.min((i ?? 0) + 1, shown.length - 1))}
              >
                <Icon name="chev" size={14} />
              </button>
              <b style={{ flex: 1, fontSize: 14 }}>{current.name}</b>
              <span className="mono dim3" style={{ fontSize: 11.5 }}>
                {(at ?? 0) + 1} of {shown.length}
              </span>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => void window.harness.files.open(project.id, current.path)}
              >
                Open elsewhere
              </button>
              <button className="iconbtn" onClick={() => setAt(null)} aria-label="Close">
                <Icon name="x" size={14} />
              </button>
            </div>
            <div style={{ padding: 14, background: 'var(--sunken)', display: 'grid', placeItems: 'center' }}>
              {current.kind === 'video' ? (
                <video key={url} src={url} controls style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />
              ) : current.kind === 'image' ? (
                <img src={url} alt={current.name} style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />
              ) : (
                <div className="empty" style={{ padding: '48px 20px' }}>
                  <div className="empty-glyph">
                    <Icon name="file" size={20} />
                  </div>
                  <h3>{current.ext.slice(1) || 'This file'} has no viewer yet</h3>
                  <p>Open it in the app that owns it; it stays where it is on disk.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Images and video get their own frame as the thumbnail; everything else gets a mark
 *  that says what it is rather than a grey rectangle pretending to be a preview. */
function Thumb({ project, artifact }: { project: Project; artifact: Artifact }): React.JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (artifact.kind === 'image' || artifact.kind === 'video')
      void window.harness.files.read(project.id, artifact.path).then((r) => {
        if (live && r.ok) setUrl(r.data.url)
      })
    return () => {
      live = false
    }
  }, [project.id, artifact.path, artifact.kind])

  if (artifact.kind === 'image' && url)
    return <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
  if (artifact.kind === 'video' && url)
    return (
      <>
        <video src={url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted />
        <div className="play">
          <i>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M5.5 3.4 12.4 8l-6.9 4.6Z" />
            </svg>
          </i>
        </div>
      </>
    )
  return (
    <div className="mini">
      <div className="mc">
        <div className="mt" style={{ width: '55%' }} />
        <div className="mk a" />
        <div className="mk" />
        <div className="mk b" />
      </div>
      <div className="mc">
        <div className="mt" style={{ width: '40%' }} />
        <div className="mk" />
        <div className="mk a" />
      </div>
      <div className="mc">
        <div className="mt" style={{ width: '62%' }} />
        <div className="mk b" />
      </div>
    </div>
  )
}
