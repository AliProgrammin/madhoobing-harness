// The Files tab: the editor of mock A (`.factory/artifacts/design/editor-a-changes.html`) on
// CodeMirror 6. An activity bar picks the side view (files, search, changes, outline); one or
// two editor groups hold the tabs; the status bar says where you are. The state of the open
// files lives in `editor/model.ts`, so it outlives this tab.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { gotoLine, openSearchPanel } from '@codemirror/search'
import type { FileNode, Project } from '@shared/types'
import { useStore } from '../store'
import { Icon } from '../icons'
import { markdown } from '../sanitize'
import '../editor/editor.css'
import { EditorPane } from '../editor/Pane'
import { Review } from '../editor/Review'
import { ChangesView } from '../editor/Changes'
import { OutlineView, SearchView, TreeView, mergeDir, shownDirs } from '../editor/Side'
import { ProblemsPanel, toggleProblems, useChecks } from '../editor/Problems'
import { FileTag, Ic, Status, initials } from '../editor/bits'
import { marksField, reportCursor, stepChange } from '../editor/cm'
import { mapToOld } from '../editor/diff'
import { label } from '../editor/lang'
import {
  closeTab,
  curDoc,
  emit,
  followDisk,
  hunksOf,
  isReviewed,
  MARKDOWN,
  modeOf,
  openAsText,
  openFile,
  refreshChanges,
  save,
  save_pref,
  say,
  setMode,
  warn,
  showLineHistory,
  split,
  textOf,
  unsplit,
  useCursor,
  useSession,
  type Doc,
  type Session,
  type Side,
} from '../editor/model'

const SIDES: [Side, string, string][] = [
  ['explorer', 'Files', 'files'],
  ['search', 'Search in all files', 'search'],
  ['changes', 'Changes', 'branch'],
  ['outline', 'Outline of this file', 'outline'],
]
const mod = (e: KeyboardEvent | React.KeyboardEvent): boolean => e.metaKey || e.ctrlKey

export function FilesPanel({ project }: { project: Project }): React.JSX.Element {
  const s = useSession(project.id)
  const pendingFile = useStore((x) => x.pendingFile)
  const set = useStore((x) => x.set)
  const [tree, setTree] = useState<FileNode[]>([])
  useChecks(s)

  useEffect(() => {
    void window.harness.files.tree(project.id).then((r) => {
      if (r.ok) setTree(r.data)
    })
  }, [project.id])

  // The tree follows the disk. A folder's mtime changes when a file in it is made, renamed or
  // deleted, so each second the folders on screen are stamped, and a folder that changed is
  // read again. That shows a change in about a second, with no reopen.
  const treeRef = useRef(tree)
  treeRef.current = tree
  useEffect(() => {
    const seen: Record<string, number | null> = {}
    let busy = false
    const t = setInterval(async () => {
      if (document.hidden || busy || s.side !== 'explorer' || !treeRef.current.length) return
      busy = true
      try {
        const dirs = shownDirs(treeRef.current, s.open)
        const r = await window.harness.files.stamps(project.id, dirs)
        if (!r.ok) return
        for (const dir of dirs) {
          const before = seen[dir]
          seen[dir] = r.data[dir] ?? null
          if (before === undefined || before === seen[dir] || seen[dir] === null) continue
          const fresh = await window.harness.files.tree(project.id, dir, 0)
          if (fresh.ok) setTree((cur) => mergeDir(cur, dir, fresh.data))
        }
      } finally {
        busy = false
      }
    }, 1000)
    return () => clearInterval(t)
  }, [project.id, s])

  // Git and the disk change under the editor: agents write while you read.
  useEffect(() => {
    void refreshChanges(s)
    const t = setInterval(() => {
      if (document.hidden) return
      void refreshChanges(s)
      void followDisk(s)
    }, 3000)
    return () => clearInterval(t)
  }, [s])

  // A file named from outside this tab (the strip, the Board, Artifacts, Source Control)
  // opens once, at its line when one is known.
  useEffect(() => {
    if (!pendingFile) return
    set('pendingFile', null)
    void openFile(s, pendingFile.path, pendingFile.line ? { line: pendingFile.line } : {})
  }, [pendingFile, s, set])

  useEffect(() => {
    const keys = (e: KeyboardEvent): void => {
      if (!mod(e)) return
      const k = e.key.toLowerCase()
      if (k === 'b' && !e.shiftKey) {
        e.preventDefault()
        s.side = s.side ? null : 'explorer'
        emit(s)
      } else if (k === 'f' && e.shiftKey) {
        e.preventDefault()
        s.side = 'search'
        s.focusSearch++
        emit(s)
      } else if (e.key === '\\') {
        e.preventDefault()
        split(s)
      } else if (k === 'j' && !e.shiftKey) {
        e.preventDefault()
        toggleProblems(s)
      } else if (k === 'p') {
        // Go to file and Run a command: both are the palette, which finds files by name.
        e.preventDefault()
        set('palette', true)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [s, set])

  const pending = (s.changes?.files ?? []).filter((f) => !isReviewed(s, f.path)).length

  return (
    <div className="panel fx">
      <div className="wb">
        <nav className="actbar" aria-label="Side views">
          {SIDES.map(([v, name, icon]) => (
            <button
              key={v}
              className="act"
              aria-pressed={s.side === v}
              title={v === 'changes' ? `Changes · ${pending} ${pending === 1 ? 'file' : 'files'} not reviewed` : name}
              aria-label={name}
              onClick={() => {
                s.side = s.side === v ? null : v
                if (v === 'search') s.focusSearch++
                emit(s)
              }}
            >
              <Ic name={icon} size={18} />
              {v === 'changes' && pending > 0 && <span className="act-count">{pending}</span>}
            </button>
          ))}
          <span className="spacer" />
          <button className="act" aria-pressed={s.panel} title="Problems and output (Cmd+J)" aria-label="Problems and output" onClick={() => toggleProblems(s)}>
            <Ic name="panel" size={18} />
            <span className="act-badge">{s.checks ? s.checks.problems.length : ''}</span>
          </button>
        </nav>
        {s.side && (
          <aside className="side" aria-label="Side panel">
            {s.side === 'explorer' && <TreeView s={s} tree={tree} setTree={setTree} />}
            {s.side === 'search' && <SearchView s={s} />}
            {s.side === 'changes' && <ChangesView s={s} />}
            {s.side === 'outline' && <OutlineView s={s} />}
          </aside>
        )}
        <div className="center">
          <div className="groups">
            {s.groups.map((_, i) => (
              <GroupView key={i} s={s} gi={i} project={project} />
            ))}
          </div>
          {s.panel && <ProblemsPanel s={s} />}
        </div>
      </div>
      <StatusBar s={s} />
    </div>
  )
}

function GroupView({ s, gi, project }: { s: Session; gi: number; project: Project }): React.JSX.Element {
  const g = s.groups[gi]
  const doc = g.cur ? (s.docs.get(g.cur) ?? null) : null
  const mode = doc ? modeOf(s, gi, doc.path) : null
  const status = useMemo(() => new Map((s.changes?.files ?? []).map((f) => [f.path, f.status])), [s.changes])
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: Item[]; left?: boolean } | null>(null)
  const tabsEl = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  // The active tab is always in view, and a strip with more tabs than room gets the list of
  // the mock: a chevron that names every open file.
  useLayoutEffect(() => {
    const t = tabsEl.current
    if (!t) return
    const fit = (): void => setOver(t.scrollWidth > t.clientWidth + 2)
    fit()
    t.querySelector('.etab[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const ro = new ResizeObserver(fit)
    ro.observe(t)
    return () => ro.disconnect()
  }, [g.cur, g.tabs.length])
  const tabMenu = (anchor: HTMLElement, p: string): void => setMenu({ anchor, items: tabItems(s, gi, p), left: true })
  const writer = doc ? s.changes?.files.find((f) => f.path === doc.path)?.by : undefined
  const writing = !!doc && doc.text && !doc.deleted && !!writer?.live
  const writingTicket = useStore((x) => x.states[project.id]?.tickets.find((t) => t.id === writer?.ticket)?.title)
  const activate = (): void => {
    if (s.active !== gi) {
      s.active = gi
      emit(s)
      const v = s.views.get(gi)
      if (v) reportCursor(s, v)
    }
  }
  const edit = !!doc && doc.text && mode?.kind === 'edit'

  return (
    <section
      className={`grp${s.active === gi ? ' active' : ''}${doc ? '' : ' empty'}${s.minimap && edit ? ' has-mini' : ''}`}
      aria-label="Editor"
      onMouseDown={activate}
      onFocus={activate}
      // Escape belongs to the editor here (find, the inline change, a menu); it must not
      // also close the project, which is what Escape does elsewhere in the app. With nothing
      // else to close, it runs the Cancel of the bar above the text.
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        const cancel = doc?.notice?.actions.find((a) => a.cancel)
        if (!e.defaultPrevented && cancel) {
          e.preventDefault()
          cancel.run()
        }
      }}
    >
      <div className="g-head">
        <div className="g-tabs" role="tablist" aria-label="Open files" ref={tabsEl}>
          {g.tabs.map((p) => {
            const d = s.docs.get(p)
            const sel = p === g.cur
            const st = status.get(p)
            return (
              <div
                key={p}
                className={`etab${d?.dirty ? ' dirty' : ''}`}
                role="tab"
                tabIndex={sel ? 0 : -1}
                aria-selected={sel}
                data-path={p}
                title={p + (d?.dirty ? ' · unsaved changes' : '')}
                onClick={() => void openFile(s, p, { group: gi })}
                onAuxClick={(e) => e.button === 1 && closeTab(s, gi, p)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  tabMenu(e.currentTarget, p)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                    e.preventDefault()
                    tabMenu(e.currentTarget, p)
                  }
                }}
              >
                <FileTag path={p} binary={d ? !d.text : false} />
                <span className="etab-name">{d?.name ?? p}</span>
                {st && <Status code={st} />}
                <button
                  className="etab-x"
                  tabIndex={-1}
                  aria-label={`Close ${d?.name ?? p}${d?.dirty ? ', unsaved changes' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    closeTab(s, gi, p)
                  }}
                >
                  <span className="udot" />
                  <Ic name="x" size={11} />
                </button>
              </div>
            )
          })}
        </div>
        {over && (
          <button
            className="g-more iconbtn"
            aria-label="Show all open files"
            title={`All ${g.tabs.length} open files`}
            onClick={(e) =>
              setMenu({
                anchor: e.currentTarget,
                items: g.tabs.map((p) => {
                  const d = s.docs.get(p)
                  return {
                    label: d?.name ?? p,
                    icon: <FileTag path={p} binary={d ? !d.text : false} />,
                    detail: (d?.dirty ? 'unsaved · ' : '') + p.split('/').slice(0, -1).join('/'),
                    run: () => void openFile(s, p, { group: gi }),
                  }
                }),
              })
            }
          >
            <Ic name="down" size={13} />
          </button>
        )}
        <div className="g-acts">
          {doc && !doc.deleted && (
            <button
              className="iconbtn"
              title="Open this file in Interrogator"
              aria-label="Open in Interrogator"
              onClick={() => void useStore.getState().openInPlannotator(doc.path, project.id)}
            >
              <Ic name="annotate" size={14} />
            </button>
          )}
          {doc && MARKDOWN.test(doc.path) && doc.text && !doc.deleted && (
            <button
              className="iconbtn"
              aria-pressed={mode?.kind === 'preview'}
              title={mode?.kind === 'preview' ? 'Edit the markdown' : 'Show the markdown as a page'}
              aria-label="Preview"
              onClick={() => setMode(s, gi, doc.path, { kind: mode?.kind === 'preview' ? 'edit' : 'preview' })}
            >
              <Ic name="eye" size={14} />
            </button>
          )}
          <button
            className="iconbtn"
            title={s.groups.length > 1 ? 'Close this side' : 'Split editor (Cmd+\\)'}
            aria-label={s.groups.length > 1 ? 'Close this side' : 'Split editor'}
            onClick={() => (s.groups.length > 1 ? unsplit(s, gi) : split(s))}
          >
            <Ic name={s.groups.length > 1 ? 'x' : 'split'} size={14} />
          </button>
          <button className="iconbtn" title="More actions" aria-label="More actions" aria-haspopup="menu" onClick={(e) => setMenu({ anchor: e.currentTarget, items: menuItems(s, gi, doc, project) })}>
            <Ic name="more" size={14} />
          </button>
        </div>
      </div>
      {doc && (
        <div className="g-crumbs" role="navigation" aria-label="File path">
          {doc.path.split('/').map((seg, i, a) =>
            i < a.length - 1 ? (
              <span key={i} className="crumb-wrap">
                <button
                  className="crumb"
                  title={`Show ${seg} in the file tree`}
                  onClick={() => {
                    for (let k = 1; k <= i + 1; k++) s.open.add(a.slice(0, k).join('/'))
                    s.side = 'explorer'
                    s.scope = HARNESS_TOP.has(a[0]) ? s.scope : 'all'
                    emit(s)
                  }}
                >
                  {seg}
                </button>
                <span className="csep"><Ic name="chev" size={10} /></span>
              </span>
            ) : (
              <span key={i} className="crumb last">
                <FileTag path={doc.path} binary={!doc.text} />
                {seg}
              </span>
            ),
          )}
          {doc.dirty && <span className="crumb-note">Unsaved changes</span>}
          {doc.text && !doc.editable && !doc.deleted && <span className="crumb-note">Read only</span>}
        </div>
      )}
      {writing && writer && (
        <div className="cbar writing" role="status">
          <div className="who">
            <span className="live" />
            <span className="ag a1">{initials(writer.agent)}</span>
            <b>{writer.agent}</b>
            <span>is writing this file. Your edits can collide.</span>
            {writer.ticket && (
              <span className="tk-id">
                <i>{writer.ticket}</i>
                {writingTicket && <span>{writingTicket}</span>}
              </span>
            )}
          </div>
          <div className="acts">
            <button className="btn btn-sm" onClick={() => void openFile(s, doc.path, { group: gi, mode: { kind: 'review', from: 'HEAD', to: 'disk' } })}>
              Open diff
            </button>
          </div>
        </div>
      )}
      {doc?.notice && (
        <div className={`g-notice ${doc.notice.kind}`} role="alert">
          <span className="n-ic">
            <Ic name={doc.notice.kind} size={15} />
          </span>
          <span className="n-text">
            <b>{doc.notice.title}</b>
            <span>{doc.notice.text}</span>
          </span>
          <span className="n-acts">
            {doc.notice.actions.map((a) => (
              <button key={a.label} className={`btn btn-sm${a.primary ? ' btn-primary' : ''}`} onClick={a.run}>
                {a.label}
              </button>
            ))}
          </span>
        </div>
      )}
      {!doc ? (
        <Empty s={s} />
      ) : !doc.text ? (
        <div className="g-main">
          <Viewer s={s} doc={doc} project={project} />
        </div>
      ) : mode?.kind === 'review' || doc.deleted ? (
        <Review key={`${doc.path}:${mode?.kind === 'review' ? mode.from + mode.to : ''}`} s={s} group={gi} doc={doc} mode={mode?.kind === 'review' ? mode : { kind: 'review', from: 'HEAD', to: 'disk' }} />
      ) : mode?.kind === 'preview' ? (
        <div className="g-main">
          <Preview doc={doc} />
        </div>
      ) : (
        <div className="g-main">
          <EditorPane s={s} group={gi} doc={doc} />
        </div>
      )}
      {menu && <Menu anchor={menu.anchor} left={menu.left} close={() => setMenu(null)} items={menu.items} />}
    </section>
  )
}

const HARNESS_TOP = new Set(['.factory', 'AGENTS.md', 'README.md', '.claude'])

type Item = { label: string; keys?: string; detail?: string; icon?: React.JSX.Element; sep?: boolean; run: () => void; off?: boolean }

/** The right-click menu of a tab, as in the mock. A close asks first when the tab holds
 *  unsaved text. */
function tabItems(s: Session, gi: number, p: string): Item[] {
  const d = s.docs.get(p)
  const changed = !!s.changes?.files.some((f) => f.path === p)
  const n = changed && d?.text ? hunksOf(d, null).length : 0
  return [
    { label: 'Close', run: () => closeTab(s, gi, p) },
    { label: 'Close the other tabs', off: s.groups[gi].tabs.length < 2, run: () => s.groups[gi].tabs.filter((x) => x !== p).forEach((x) => closeTab(s, gi, x)) },
    { label: '', sep: true, run: () => {} },
    {
      label: 'Open in Interrogator',
      off: d?.deleted,
      run: () => void useStore.getState().openInPlannotator(p, s.id),
    },
    {
      label: 'Open changes',
      detail: !changed ? 'none' : n ? `${n} ${n === 1 ? 'change' : 'changes'}` : '',
      off: !changed,
      run: () => void openFile(s, p, { group: gi, mode: { kind: 'review', from: 'HEAD', to: 'disk' } }),
    },
    {
      label: 'File history',
      run: () =>
        void openFile(s, p, { group: gi }).then(() => {
          s.side = 'changes'
          s.changesTab = 'history'
          emit(s)
        }),
    },
    {
      label: 'Show in the file tree',
      run: () => {
        const a = p.split('/')
        for (let k = 1; k < a.length; k++) s.open.add(a.slice(0, k).join('/'))
        s.side = 'explorer'
        if (!HARNESS_TOP.has(a[0])) s.scope = 'all'
        emit(s)
      },
    },
  ]
}

function menuItems(s: Session, gi: number, doc: Doc | null, project: Project): Item[] {
  const view = s.views.get(gi)
  const editing = !!doc && !!view && modeOf(s, gi, doc.path).kind === 'edit' && doc.text
  const changed = !!doc && !!s.changes?.files.some((f) => f.path === doc.path)
  return [
    { label: 'Save', keys: 'Cmd+S', off: !doc?.dirty, run: () => doc && void save(s, doc.path) },
    { label: 'Find in file', keys: 'Cmd+F', off: !editing, run: () => view && openSearchPanel(view) },
    { label: 'Go to line', keys: 'Cmd+G', off: !editing, run: () => view && gotoLine(view) },
    { label: 'Open changes of this file', off: !changed, run: () => doc && void openFile(s, doc.path, { group: gi, mode: { kind: 'review', from: 'HEAD', to: 'disk' } }) },
    { label: 'Go to the next change', keys: 'F7', off: !editing, run: () => view && stepChange(view, 1) },
    { label: 'Go to the previous change', keys: 'Shift+F7', off: !editing, run: () => view && stepChange(view, -1) },
    {
      label: 'Line history',
      off: !editing || !doc?.headKnown,
      run: () => {
        if (!view || !doc) return
        const l = view.state.doc.lineAt(view.state.selection.main.head).number - 1
        const old = mapToOld(view.state.field(marksField).m.hunks, l)
        if (old < 0 || !doc.head) return warn('This line is not committed yet, so it has no history.')
        void showLineHistory(s, doc.path, old + 1)
      },
    },
    { label: 'File history', off: !doc, run: () => { s.side = 'changes'; s.changesTab = 'history'; emit(s) } },
    { label: s.wrap ? 'Turn word wrap off' : 'Turn word wrap on', run: () => { s.wrap = !s.wrap; save_pref('editor.wrap', s.wrap); emit(s) } },
    { label: s.minimap ? 'Hide the minimap' : 'Show the minimap', run: () => { s.minimap = !s.minimap; save_pref('editor.minimap', s.minimap); emit(s) } },
    { label: 'Open in Interrogator', off: !doc || doc.deleted, run: () => doc && void useStore.getState().openInPlannotator(doc.path, project.id) },
    { label: 'Open elsewhere', off: !doc || doc.deleted, run: () => doc && void window.harness.files.open(project.id, doc.path) },
    ...(canReveal() ? [{ label: 'Reveal in Finder', off: !doc || doc.deleted, run: () => doc && void window.harness.files.reveal(project.id, doc.path).then((r) => !r.ok && warn(r.error)) }] : []),
    {
      label: 'Copy path',
      off: !doc,
      run: () => doc && void navigator.clipboard.writeText(`${project.path}/${doc.path}`).then(() => say('Path copied'), () => warn('The clipboard is not available here.')),
    },
    { label: 'Close all tabs', off: !s.groups[gi].tabs.length, run: () => [...s.groups[gi].tabs].forEach((p) => closeTab(s, gi, p)) },
  ]
}

function Menu({ anchor, close, items, left = false }: { anchor: HTMLElement; close: () => void; items: Item[]; left?: boolean }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const r = anchor.getBoundingClientRect()
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.menu-item:not(:disabled)')?.focus()
    const away = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    addEventListener('mousedown', away, true)
    return () => removeEventListener('mousedown', away, true)
  }, [close])
  return (
    <div
      className="menu"
      role="menu"
      ref={ref}
      style={{ position: 'fixed', top: r.bottom + 4, ...(left ? { left: Math.max(8, Math.min(r.left, innerWidth - 228)) } : { right: Math.max(8, innerWidth - r.right) }) }}
      onKeyDown={(e) => {
        const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>('.menu-item:not(:disabled)') ?? [])]
        const i = all.indexOf(document.activeElement as HTMLButtonElement)
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          close()
          anchor.focus()
        }
      }}
    >
      {items.map((it, i) =>
        it.sep ? (
          <div key={`sep${i}`} className="menu-sep" />
        ) : (
          <button
            key={`${i}:${it.label}`}
            className="menu-item"
            role="menuitem"
            disabled={it.off}
            onClick={() => {
              close()
              it.run()
            }}
          >
            {it.icon}
            <span>{it.label}</span>
            {it.detail && <em>{it.detail}</em>}
            {it.keys && <kbd className="kbd">{it.keys}</kbd>}
          </button>
        ),
      )}
    </div>
  )
}

function Empty({ s }: { s: Session }): React.JSX.Element {
  const recent = s.recent.slice(0, 5)
  const palette = (): void => useStore.getState().set('palette', true)
  return (
    <div className="g-main">
      <div className="g-state scroll">
        <div className="state state-empty">
          <div className="state-glyph">
            <Ic name="files" size={20} />
          </div>
          <h3>No file open</h3>
          <p>Pick a file from the tree, or go to one by name.</p>
          <div className="launch">
            {(
              [
                ['Go to file', '⌘P', palette],
                ['Search in all files', '⇧⌘F', () => { s.side = 'search'; s.focusSearch++; emit(s) }],
                ['Run a command', '⇧⌘P', palette],
              ] as const
            ).map(([l, k, run]) => (
              <button key={l} className="launch-row" onClick={run}>
                <span>{l}</span>
                {k && <kbd className="kbd">{k}</kbd>}
              </button>
            ))}
          </div>
          {recent.length > 0 && (
            <>
              <div className="eyebrow">
                <span>Recent</span>
                <span className="rule" />
              </div>
              <div className="launch recent">
                {recent.map((p) => (
                  <button key={p} className="launch-row" onClick={() => void openFile(s, p)}>
                    <FileTag path={p} />
                    <span>{p.split('/').pop()}</span>
                    <em>{p.split('/').slice(0, -1).join('/')}</em>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Preview({ doc }: { doc: Doc }): React.JSX.Element {
  const text = doc.state ? textOf(doc.state) : doc.saved.sliceString(0, doc.saved.length, doc.eol)
  const html = useMemo(() => markdown(text), [text])
  return (
    <div className="g-state scroll md-page">
      <div className="doc" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}

/** A file with no text: the image, video or pdf itself, or a way to open it elsewhere. */
export const canReveal = (): boolean => window.harness.platform !== 'web'

function Viewer({ s, doc, project }: { s: Session; doc: Doc; project: Project }): React.JSX.Element {
  const { url, name } = doc
  const elsewhere = (
    <button className="btn btn-sm" onClick={() => void window.harness.files.open(project.id, doc.path)}>
      Open elsewhere
    </button>
  )
  let body: React.JSX.Element
  if (doc.binary)
    body = (
      <div className="state">
        <div className="state-glyph">
          <Ic name="lock" size={20} />
        </div>
        <h3>Can&apos;t show {name} as text</h3>
        <p>
          {(doc.ext.replace('.', '').toUpperCase() || 'A file') + ', ' + size(doc.size)}. It is a binary file, so an editor shows unreadable characters.
        </p>
        <div className="state-acts">
          <button className="btn btn-primary" onClick={() => void window.harness.files.open(project.id, doc.path)}>
            Open in its own app
          </button>
          {canReveal() && (
            <button className="btn" onClick={() => void window.harness.files.reveal(project.id, doc.path)}>
              Reveal in Finder
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => void openAsText(s, doc.path)}>
            Open as text anyway
          </button>
        </div>
      </div>
    )
  else if (/\.(png|jpe?g|gif|webp|svg|avif|ico)$/i.test(name))
    body = (
      <div className="scroll" style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 24 }}>
        <img src={url} alt={name} style={{ maxWidth: '100%', borderRadius: 8 }} />
      </div>
    )
  else if (/\.(mp4|webm|mov|m4v)$/i.test(name))
    body = (
      <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 24 }}>
        <video src={url} controls style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }} />
      </div>
    )
  else if (/\.pdf$/i.test(name)) body = <iframe src={url} title={name} style={{ flex: 1, border: 0, background: '#fff' }} />
  else
    body = (
      <div className="state">
        <div className="state-glyph">
          <Ic name="file" size={20} />
        </div>
        <h3>No viewer for {doc.ext || 'this file'} yet</h3>
        <p>Open it in the app that owns it, and it stays where it is on disk.</p>
        <div className="state-acts">{elsewhere}</div>
      </div>
    )
  return (
    <div className="g-state viewer">
      <div className="cbar">
        <div className="who">
          <span className="readonly">
            <Icon name="eye" size={11} />
            Read only
          </span>
        </div>
        <div className="acts">{elsewhere}</div>
      </div>
      {body}
    </div>
  )
}

const size = (n: number): string => (n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`)

function StatusBar({ s }: { s: Session }): React.JSX.Element {
  const c = useCursor(s)
  const g = s.groups[s.active]
  // The newest write of an agent session in the last minute, from its transcript.
  const live = (s.changes?.files ?? []).filter((f) => f.by?.live).sort((a, b) => b.by!.at.localeCompare(a.by!.at))[0]
  const doc = curDoc(s)
  const edit = !!doc && doc.text && !!g.cur && modeOf(s, s.active, g.cur).kind === 'edit' && !doc.deleted
  const errors = s.checks?.problems.filter((p) => p.sev === 'err').length ?? 0
  return (
    <footer className={`sbar${doc?.text ? '' : ' no-doc'}`}>
      <div className="sb-left">
        {s.changes?.repository && (
          <span className="sb-i sb-branch" title="Current branch">
            <Ic name="branch" size={12} />
            {s.changes.branch}
          </span>
        )}
        {s.checks && (
          <button
            className="sb-i sb-prob"
            title={`${errors} errors, ${s.checks.problems.length - errors} warnings. Show the list (Cmd+J)`}
            onClick={() => toggleProblems(s)}
          >
            <Ic name="err" size={12} />
            {errors}&nbsp;
            <Ic name="warn" size={12} />
            {s.checks.problems.length - errors}
          </button>
        )}
        {live && (
          <button className="sb-i sb-live" title="Open the file and watch" onClick={() => void openFile(s, live.path)}>
            <span className="live" />
            {live.by!.agent} is writing {live.path.split('/').pop()}
          </button>
        )}
      </div>
      <div className="sb-right">
        {edit && c.total > 0 && (
          <span className="sb-i sb-draw" title="Only the lines on screen are drawn. The rest of the file costs no layout.">
            <i className="meter">
              <b style={{ width: `${Math.max(4, Math.min(100, (c.drawn / c.total) * 100))}%` }} />
            </i>
            <span>
              {Math.min(c.drawn, c.total).toLocaleString()} of {c.total.toLocaleString()} lines drawn
            </span>
          </span>
        )}
        {edit && (
          <button className="sb-i sb-pos" title="Go to line (Cmd+G)" onClick={() => { const v = s.views.get(s.active); if (v) gotoLine(v) }}>
            Ln {c.line.toLocaleString()}, Col {c.col}
            {c.selected ? ` (${c.selected.toLocaleString()} selected)` : ''}
          </button>
        )}
        {edit && <span className="sb-i sb-ind">{c.indent}</span>}
        {doc?.text && <span className="sb-i sb-enc">UTF-8</span>}
        {doc?.text && <span className="sb-i sb-eol">{doc.eol === '\r\n' ? 'CRLF' : 'LF'}</span>}
        {doc && <span className="sb-i sb-lang">{doc.text ? label(doc.path) : doc.ext.replace('.', '').toUpperCase() || 'File'}</span>}
        {doc?.text && (
          <button
            className="sb-i sb-wrap"
            aria-pressed={s.wrap}
            title="Word wrap"
            onClick={() => {
              s.wrap = !s.wrap
              save_pref('editor.wrap', s.wrap)
              emit(s)
            }}
          >
            <Ic name="wrap" size={12} />
            Wrap
          </button>
        )}
      </div>
    </footer>
  )
}
