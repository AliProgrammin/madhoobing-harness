import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { groupArtifacts } from '../artifacts'
import { ArtifactViewer } from './ArtifactViewer'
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

const ICONS: Record<Artifact['kind'], 'globe' | 'art' | 'eye' | 'file'> = {
  design: 'globe',
  image: 'art',
  video: 'eye',
  other: 'file',
}

type Layout = 'grid' | 'list'
/** The layout you last chose on the toggle, kept on this machine. */
const LAYOUT = 'harness.artifacts.layout'

export function ArtifactsPanel({ project }: { project: Project }): React.JSX.Element {
  const { states, set, say } = useStore()
  const state = states[project.id]
  const [items, setItems] = useState<Artifact[] | null>(null)
  const [kind, setKind] = useState('all')
  const [query, setQuery] = useState('')
  const [layout, setLayout] = useState<Layout>(() => (localStorage.getItem(LAYOUT) === 'grid' ? 'grid' : 'list'))
  const [selected, setSelected] = useState<string | null>(null)
  const [closed, setClosed] = useState<Set<string>>(new Set())

  useEffect(() => {
    let live = true
    void window.harness.files.artifacts(project.id).then((r) => {
      if (!live) return
      const list = r.ok ? r.data : []
      setItems(list)
      // The newest file is the one you came to see: it is open before you pick anything.
      setSelected((s) => s ?? (list.length ? list.reduce((m, a) => (a.mtime > m.mtime ? a : m)).path : null))
    })
    return () => {
      live = false
    }
  }, [project.id, state])

  const match = FILTERS.find((f) => f[0] === kind)?.[2] ?? (() => true)
  const q = query.trim().toLowerCase()
  const searched = useMemo(() => (items ?? []).filter((a) => !q || a.name.toLowerCase().includes(q)), [items, q])
  const shown = useMemo(() => searched.filter(match), [searched, match])
  const groups = useMemo(() => groupArtifacts(shown), [shown])
  const current = shown.find((a) => a.path === selected) ?? null

  const choose = (l: Layout): void => {
    setLayout(l)
    localStorage.setItem(LAYOUT, l)
  }

  const toggle = (id: string): void =>
    setClosed((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const openInBrowser = (a: Artifact): void => {
    set('tab', 'browser')
    void window.harness.files.read(project.id, a.path).then((r) => {
      if (r.ok) void window.harness.preview.navigate(r.data.url)
    })
    say(`Opened ${a.name} in the browser`)
  }

  if (!items) return <div className="panel" />

  const empty = (
    <div className="empty">
      <div className="empty-glyph">
        <Icon name="art" size={20} />
      </div>
      <h3>{items.length ? 'Nothing matches' : 'No artifacts yet'}</h3>
      {items.length ? (
        <p>No file of that kind has that in its name.</p>
      ) : (
        <p>
          Mocks, screenshots and recordings land in <code>.factory/artifacts/</code> the moment the
          agent writes one.
        </p>
      )}
    </div>
  )

  return (
    <div className="panel">
      <div className="toolbar arts-bar">
        <div className="eyebrow" style={{ margin: 0 }}>
          All artifacts
        </div>
        <input
          className="find"
          type="search"
          placeholder="Search by name"
          aria-label="Search artifacts"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="spacer" />
        <div className="filters">
          {FILTERS.map(([id, label, test]) => {
            const n = searched.filter(test).length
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
        <div className="seg" aria-label="Layout">
          <button aria-pressed={layout === 'list'} aria-label="List" title="List" onClick={() => choose('list')}>
            <Icon name="rows" size={13} />
          </button>
          <button aria-pressed={layout === 'grid'} aria-label="Grid" title="Grid" onClick={() => choose('grid')}>
            <Icon name="grid" size={13} />
          </button>
        </div>
      </div>

      {layout === 'grid' ? (
        <div className="scroll arts-grid">
          {shown.length ? (
            <div className="gallery">
              {shown.map((a) => (
                <div
                  className="art"
                  key={a.path}
                  onClick={() => {
                    setSelected(a.path)
                    setLayout('list')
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
            empty
          )}
        </div>
      ) : (
        <div className="arts-split">
          <nav className="tree" aria-label="Artifacts">
            <div className="tree-body scroll">
              {groups.length
                ? groups.map((g) => {
                    const open = !closed.has(g.id)
                    return (
                      <div key={g.id}>
                        <button className="tnode agroup" aria-expanded={open} onClick={() => toggle(g.id)}>
                          <span className="twist">
                            <Icon name="chev" size={11} />
                          </span>
                          <span className="tname">{g.id}</span>
                          <span className="mono dim3" style={{ fontSize: 10.5 }}>
                            {g.items.length}
                          </span>
                        </button>
                        {open &&
                          g.items.map((a) => (
                            <button
                              key={a.path}
                              className="tnode"
                              aria-current={current?.path === a.path}
                              title={a.name}
                              style={{ paddingLeft: 18 }}
                              onClick={() => setSelected(a.path)}
                            >
                              <span className="ticon">
                                <Icon name={ICONS[a.kind]} size={12.5} />
                              </span>
                              <span className="tname">{a.name}</span>
                              <span className="mono dim3" style={{ fontSize: 10.5 }}>
                                {ago(a.mtime)}
                              </span>
                            </button>
                          ))}
                      </div>
                    )
                  })
                : empty}
            </div>
          </nav>

          <div className="editor">
            {current ? (
              <>
                <div className="ed-head">
                  <span className="chip" title={current.path}>
                    {current.name}
                  </span>
                  <span className="dim3" style={{ fontSize: 11.5 }}>
                    {KB(current.size)} · {ago(current.mtime)}
                  </span>
                  <div className="spacer" />
                  {current.kind === 'design' && (
                    <button className="btn btn-sm" onClick={() => openInBrowser(current)}>
                      <Icon name="globe" size={12} />
                      Open in browser
                    </button>
                  )}
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => void window.harness.files.open(project.id, current.path)}
                  >
                    Open elsewhere
                  </button>
                </div>
                <div className="ed-body scroll" style={{ padding: 0, display: 'flex', minHeight: 0 }}>
                  <ArtifactViewer project={project} artifact={current} />
                </div>
              </>
            ) : (
              <div className="empty" style={{ marginTop: 70 }}>
                <div className="empty-glyph">
                  <Icon name="art" size={20} />
                </div>
                <h3>Pick an artifact</h3>
                <p>The list is grouped by the ticket a file belongs to. Pick one and it shows here.</p>
              </div>
            )}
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
