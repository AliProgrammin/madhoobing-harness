import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { AGES, SORTS, groupArtifacts, rowsOf, sameArtifacts, sortArtifacts, type Age, type Group, type Sort } from '../artifacts'
import { useWindow } from '../window'
import { ArtifactViewer, zoomable } from './ArtifactViewer'
import { stepZoom, zoomKey, type ZoomMove } from '@shared/zoom'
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
/** The order and the age you last chose, kept per project on this machine. */
const ORDER = (id: string): string => `harness.artifacts.sort:${id}`
const AGE = (id: string): string => `harness.artifacts.age:${id}`
const stored = <T extends string>(key: string, all: Record<string, unknown>, fallback: T): T => {
  const v = localStorage.getItem(key)
  return v && v in all ? (v as T) : fallback
}
/** The list refreshes at most this often while agents write. */
const REFRESH = 2000
/** The watcher sees only `.factory`. A file saved anywhere else shows within this long while
 *  the window is in view. */
const SWEEP = 15_000
/** Row heights the list is windowed by: `.tnode` is 24px, a group heading has 6px above it. */
const ROW = 24
const HEADING = 30
/** The tiles pane, from styles.css: a tile's height, the gap, and the narrowest tile. */
const TILE = 208
const GAP = 10
const MIN_TILE = 200
/** How many tiles the css grid fits in a row of that width. */
const cols = (width: number): number => Math.max(1, Math.floor((width + GAP) / (MIN_TILE + GAP)))

/** The board's pushes change the store, not this list: the panel reads only what it needs
 *  and refreshes its own list from the watcher and a slow sweep, at most once every two
 *  seconds. */
export const ArtifactsPanel = memo(function ArtifactsPanel({ project }: { project: Project }): React.JSX.Element {
  const set = useStore((s) => s.set)
  const say = useStore((s) => s.say)
  const [items, setItems] = useState<Artifact[] | null>(null)
  const [kind, setKind] = useState('all')
  const [sort, setSort] = useState<Sort>(() => stored(ORDER(project.id), SORTS, 'new'))
  const [age, setAge] = useState<Age>(() => stored(AGE(project.id), AGES, 'all'))
  useEffect(() => {
    setSort(stored(ORDER(project.id), SORTS, 'new'))
    setAge(stored(AGE(project.id), AGES, 'all'))
  }, [project.id])
  const [query, setQuery] = useState('')
  const [layout, setLayout] = useState<Layout>(() => (localStorage.getItem(LAYOUT) === 'grid' ? 'grid' : 'list'))
  const [selected, setSelected] = useState<string | null>(null)
  const [closed, setClosed] = useState<Set<string>>(new Set())

  useEffect(() => {
    let live = true
    let last = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    const load = (): void => {
      last = Date.now()
      void window.harness.files.artifacts(project.id).then((r) => {
        if (!live) return
        const list = r.ok ? r.data : []
        // The same files with the same mtimes is the same list: nothing to redraw.
        setItems((prev) => (prev && sameArtifacts(prev, list) ? prev : list))
        // The newest file is the one you came to see: it is open before you pick anything.
        setSelected((s) => s ?? (list.length ? list.reduce((m, a) => (a.mtime > m.mtime ? a : m)).path : null))
      })
    }
    const soon = (): void => {
      if (timer) return
      timer = setTimeout(() => {
        timer = null
        load()
      }, Math.max(0, last + REFRESH - Date.now()))
    }
    load()
    const off = window.harness.on('project:changed', (id: string) => {
      if (id === project.id) soon()
    })
    const sweep = setInterval(() => {
      if (document.visibilityState === 'visible') soon()
    }, SWEEP)
    return () => {
      live = false
      off()
      clearInterval(sweep)
      if (timer) clearTimeout(timer)
    }
  }, [project.id])

  const match = FILTERS.find((f) => f[0] === kind)?.[2] ?? (() => true)
  const q = query.trim().toLowerCase()
  const searched = useMemo(() => (items ?? []).filter((a) => !q || a.name.toLowerCase().includes(q)), [items, q])
  // The ages count against the kind you picked, and the kinds against the age you picked.
  const now = useMemo(() => Date.now(), [items])
  const aged = useMemo(() => searched.filter((a) => AGES[age][1](a, now)), [searched, age, now])
  const ofKind = useMemo(() => searched.filter(match), [searched, match])
  const shown = useMemo(() => sortArtifacts(aged.filter(match), sort), [aged, match, sort])
  const groups = useMemo(() => groupArtifacts(shown, sort), [shown, sort])
  const current = shown.find((a) => a.path === selected) ?? null

  /** The open artifact's zoom. It belongs to that artifact, so another one opens at 100%. */
  const path = current?.path ?? ''
  const [zoomOf, setZoomOf] = useState({ path, zoom: 1 })
  if (zoomOf.path !== path) setZoomOf({ path, zoom: 1 })
  const zoom = zoomOf.path === path ? zoomOf.zoom : 1
  const zoomBy = useCallback(
    (move: ZoomMove) => setZoomOf((z) => ({ path, zoom: stepZoom(z.path === path ? z.zoom : 1, move) })),
    [path],
  )
  const zooms = !!current && zoomable(current)
  // Cmd +, Cmd - and Cmd 0 (Ctrl elsewhere) zoom the artifact, not the app. In Electron the
  // main process takes the key before the app menu does; in the browser the page stops it
  // before the browser zooms. A framed page sends its own keys to the viewer.
  useEffect(() => {
    if (!zooms) return
    if (window.harness.platform !== 'web') {
      void window.harness.files.zoomKeys(true)
      const off = window.harness.on('artifact:zoom', (move: ZoomMove) => zoomBy(move))
      return () => {
        off()
        void window.harness.files.zoomKeys(false)
      }
    }
    const mac = /Mac|iP/.test(navigator.platform)
    const key = (e: KeyboardEvent): void => {
      if (e.altKey || !(mac ? e.metaKey : e.ctrlKey)) return
      const move = zoomKey(e.key)
      if (!move) return
      e.preventDefault()
      zoomBy(move)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [zooms, zoomBy])

  const order = (s: Sort): void => {
    setSort(s)
    localStorage.setItem(ORDER(project.id), s)
  }
  const within = (a: Age): void => {
    setAge(a)
    localStorage.setItem(AGE(project.id), a)
  }

  const choose = (l: Layout): void => {
    setLayout(l)
    localStorage.setItem(LAYOUT, l)
  }

  const toggle = useCallback(
    (id: string): void =>
      setClosed((s) => {
        const next = new Set(s)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
    [],
  )

  const openInBrowser = (a: Artifact): void => {
    void window.harness.files.read(project.id, a.path).then(async (r) => {
      if (!r.ok) return
      const shown = await window.harness.browser.open(r.data.url, project.id)
      if (shown.ok && shown.data) set('tab', 'browser')
      say(`Opened ${a.name} in ${shown.ok && !shown.data ? 'your default browser' : 'the browser'}`)
    })
  }

  if (!items) return <div className="panel" />

  const empty = (
    <div className="empty">
      <div className="empty-glyph">
        <Icon name="art" size={20} />
      </div>
      <h3>{items.length ? 'Nothing matches' : 'No artifacts yet'}</h3>
      {items.length ? (
        <p>No file of that kind and age has that in its name.</p>
      ) : (
        <p>
          Mocks, screenshots and recordings show here the moment the agent writes one: everything
          in <code>.factory/artifacts/</code>, and pages, images, videos and documents anywhere else
          in the project.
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
        <select className="find" style={{ width: 'auto' }} aria-label="Sort" value={sort} onChange={(e) => order(e.target.value as Sort)}>
          {(Object.keys(SORTS) as Sort[]).map((id) => (
            <option key={id} value={id}>
              {SORTS[id][0]}
            </option>
          ))}
        </select>
        <div className="seg" aria-label="Layout">
          <button aria-pressed={layout === 'list'} aria-label="List" title="List" onClick={() => choose('list')}>
            <Icon name="rows" size={13} />
          </button>
          <button aria-pressed={layout === 'grid'} aria-label="Grid" title="Grid" onClick={() => choose('grid')}>
            <Icon name="grid" size={13} />
          </button>
        </div>
        <div className="arts-filters">
          <div className="filters">
            {FILTERS.map(([id, label, test]) => {
              const n = aged.filter(test).length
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
          <div className="filters" aria-label="Age">
            {(Object.keys(AGES) as Age[]).map((id) => {
              const n = ofKind.filter((a) => AGES[id][1](a, now)).length
              return (
                <button
                  key={id}
                  className="fbtn"
                  aria-pressed={age === id}
                  disabled={n === 0 && id !== 'all' && age !== id}
                  onClick={() => within(id)}
                >
                  {AGES[id][0]}
                  <span className="mono dim3" style={{ fontSize: 10.5 }}>
                    {n}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="arts-split">
        <nav className="tree" aria-label="Artifacts">
          {!shown.length ? (
            <div className="tree-body scroll">{empty}</div>
          ) : layout === 'grid' ? (
            <Tiles project={project} items={shown} selected={selected} onSelect={setSelected} />
          ) : (
            <Tree groups={groups} closed={closed} selected={selected} onToggle={toggle} onSelect={setSelected} />
          )}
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
                {zooms && (
                  <div className="br-zoom">
                    <button className="iconbtn" title="Zoom out" onClick={() => zoomBy('out')}>
                      <Icon name="minus" size={14} />
                    </button>
                    <button className="br-zoom-pct" title="Reset to 100%" onClick={() => zoomBy('reset')}>
                      {Math.round(zoom * 100)}%
                    </button>
                    <button className="iconbtn" title="Zoom in" onClick={() => zoomBy('in')}>
                      <Icon name="plus" size={14} />
                    </button>
                  </div>
                )}
                {current.kind === 'design' && (
                  <button className="btn btn-sm" onClick={() => openInBrowser(current)}>
                    <Icon name="globe" size={12} />
                    Open in browser
                  </button>
                )}
                <button className="btn btn-sm btn-ghost" title="Open this file in Interrogator" onClick={() => void useStore.getState().openInPlannotator(current.path, project.id)}>
                  Interrogator
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => void useStore.getState().openFile(current.path, project.id)}>
                  Open in the editor
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => void window.harness.files.open(project.id, current.path)}
                >
                  Open elsewhere
                </button>
              </div>
              <div className="ed-body scroll" style={{ padding: 0, display: 'flex', minHeight: 0 }}>
                <ArtifactViewer key={current.path} project={project} artifact={current} zoom={zoom} onZoom={zoomBy} />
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
    </div>
  )
})

/** The grouped list, windowed: the rows in view and two spacers for the rest. */
function Tree({
  groups,
  closed,
  selected,
  onToggle,
  onSelect,
}: {
  groups: Group[]
  closed: Set<string>
  selected: string | null
  onToggle: (id: string) => void
  onSelect: (path: string) => void
}): React.JSX.Element {
  const rows = useMemo(() => rowsOf(groups, closed), [groups, closed])
  const count = useCallback(() => rows.length, [rows])
  const heightOf = useCallback((i: number) => ('group' in rows[i] ? HEADING : ROW), [rows])
  const { ref, win } = useWindow(count, heightOf)
  return (
    <div className="tree-body scroll" ref={ref}>
      <div style={{ height: win.top }} />
      {rows.slice(win.start, win.end).map((row) =>
        'group' in row ? (
          <button
            key={row.group.id}
            className="tnode agroup"
            aria-expanded={!closed.has(row.group.id)}
            onClick={() => onToggle(row.group.id)}
          >
            <span className="twist">
              <Icon name="chev" size={11} />
            </span>
            <span className="tname">{row.group.id}</span>
            <span className="mono dim3" style={{ fontSize: 10.5 }}>
              {row.group.items.length}
            </span>
          </button>
        ) : (
          <button
            key={row.item.path}
            className="tnode"
            aria-current={selected === row.item.path}
            title={row.item.name}
            style={{ paddingLeft: 18 }}
            onClick={() => onSelect(row.item.path)}
          >
            <span className="ticon">
              <Icon name={ICONS[row.item.kind]} size={12.5} />
            </span>
            <span className="tname">{row.item.name}</span>
            <span className="mono dim3" style={{ fontSize: 10.5 }}>
              {ago(row.item.mtime)}
            </span>
          </button>
        ),
      )}
      <div style={{ height: win.bottom }} />
    </div>
  )
}

/** The tiles, windowed by row: the columns follow the pane's width the way the css grid
 *  fills it, so a row here is a row on screen. */
function Tiles({
  project,
  items,
  selected,
  onSelect,
}: {
  project: Project
  items: Artifact[]
  selected: string | null
  onSelect: (path: string) => void
}): React.JSX.Element {
  const count = useCallback((width: number) => Math.ceil(items.length / cols(width)), [items])
  const heightOf = useCallback(() => TILE + GAP, [])
  const { ref, win } = useWindow(count, heightOf, 2)
  const n = cols(win.width)
  return (
    <div className="tree-body scroll" ref={ref}>
      <div style={{ height: win.top }} />
      <div className="gallery">
        {items.slice(win.start * n, win.end * n).map((a) => (
          <div className="art" key={a.path} aria-current={selected === a.path} onClick={() => onSelect(a.path)}>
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
      <div style={{ height: win.bottom }} />
    </div>
  )
}

/** Thumbnails already fetched, by path and mtime, so a tile that scrolls back costs nothing. */
const THUMBS = new Map<string, string>()

/** Images and video get a small picture the main process made as the thumbnail; everything
 *  else gets a mark that says what it is rather than a grey rectangle pretending to be a
 *  preview. A tile asks only once it is drawn, which is only once it is in view. */
function Thumb({ project, artifact }: { project: Project; artifact: Artifact }): React.JSX.Element {
  const key = `${artifact.path}@${artifact.mtime}`
  const [url, setUrl] = useState<string | null>(() => THUMBS.get(key) ?? null)
  useEffect(() => {
    if (artifact.kind !== 'image' && artifact.kind !== 'video') return
    const hit = THUMBS.get(key)
    if (hit) {
      setUrl(hit)
      return
    }
    let live = true
    void window.harness.files.thumb(project.id, artifact.path).then((r) => {
      if (!r.ok) return
      if (THUMBS.size >= 400) THUMBS.delete(THUMBS.keys().next().value!)
      THUMBS.set(key, r.data)
      if (live) setUrl(r.data)
    })
    return () => {
      live = false
    }
  }, [project.id, artifact.path, artifact.kind, key])

  if (artifact.kind === 'image' && url)
    return <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
  if (artifact.kind === 'video')
    return (
      <>
        {url && <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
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
