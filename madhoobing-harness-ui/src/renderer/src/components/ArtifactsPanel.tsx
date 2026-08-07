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

export function ArtifactsPanel({ project }: { project: Project }): React.JSX.Element {
  const { states, move, set, say } = useStore()
  const state = states[project.id]
  const [items, setItems] = useState<Artifact[] | null>(null)
  const [viewing, setViewing] = useState<{ a: Artifact; url: string } | null>(null)

  useEffect(() => {
    let live = true
    void window.harness.files.artifacts(project.id).then((r) => {
      if (live) setItems(r.ok ? r.data : [])
    })
    return () => {
      live = false
    }
  }, [project.id, state])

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

        <div className="eyebrow">
          All artifacts<span className="rule" />
          <span className="mono">{items.length}</span>
        </div>

        {items.length ? (
          <div className="gallery">
            {items.map((a) => (
              <div
                className="art"
                key={a.path}
                onClick={() => {
                  if (a.kind === 'design') {
                    set('tab', 'browser')
                    void window.harness.files.read(project.id, a.path).then((r) => {
                      if (r.ok) void window.harness.preview.navigate(r.data.url)
                    })
                    say(`Opened ${a.name} in the browser`)
                  } else {
                    void window.harness.files.read(project.id, a.path).then((r) => {
                      if (r.ok) setViewing({ a, url: r.data.url })
                    })
                  }
                }}
              >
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
            <h3>No artifacts yet</h3>
            <p>
              Mocks, screenshots and recordings land in <code>.factory/artifacts/</code> the moment
              the agent writes one.
            </p>
          </div>
        )}
      </div>

      {viewing && (
        <div className="veil" onClick={() => setViewing(null)}>
          <div
            className="palette"
            style={{ width: 'min(1000px, 94vw)', padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pal-input">
              <b style={{ flex: 1, fontSize: 14 }}>{viewing.a.name}</b>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => void window.harness.files.open(project.id, viewing.a.path)}
              >
                Open elsewhere
              </button>
              <button className="iconbtn" onClick={() => setViewing(null)} aria-label="Close">
                <Icon name="x" size={14} />
              </button>
            </div>
            <div style={{ padding: 14, background: 'var(--sunken)', display: 'grid', placeItems: 'center' }}>
              {viewing.a.kind === 'video' ? (
                <video src={viewing.url} controls style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />
              ) : (
                <img
                  src={viewing.url}
                  alt={viewing.a.name}
                  style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }}
                />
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
