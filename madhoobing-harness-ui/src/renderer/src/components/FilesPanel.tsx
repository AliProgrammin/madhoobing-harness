// The Files tab: the tree, the search and the editor on CodeMirror 6. An activity bar picks the
// side view; a file with headings or symbols shows its outline under that view; one or two editor
// groups hold the tabs; the status bar says where you are. One click in the tree uses the same tab
// again, and a double click or an edit keeps it. A change shows in the Changes tab, not here. The
// state of the open files lives in `editor/model.ts`, so it outlives this tab.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { gotoLine, openSearchPanel } from '@codemirror/search'
import { HandyPanel } from './HandyPanel'
import type { FileNode, Handy, Project } from '@shared/types'
import { useStore } from '../store'
import { Icon } from '../icons'
import '../editor/editor.css'
import { EditorPane } from '../editor/Pane'
import { askNew, chain } from '../editor/entries'
import { Menu, SEPARATOR, type Item } from '../editor/Menu'
import { Page } from '../editor/Page'
import { Outline, SearchView, TreeView, copyPath, mergeDir, revealFolder, shownDirs, useOutline } from '../editor/Side'
import { ProblemsPanel, toggleProblems, useChecks } from '../editor/Problems'
import { FileTag, Ic, Notice, Status } from '../editor/bits'
import { PAGE, Viewer, canReveal } from '../editor/Viewer'
import { marksField, reportCursor, stepChange } from '../editor/cm'
import { mapToOld } from '../editor/diff'
import { label } from '../editor/lang'
import {
  closeTab,
  curDoc,
  dirOf,
  emit,
  follow,
  hunksOf,
  keepTab,
  MARKDOWN,
  modeOf,
  openFile,
  save,
  save_pref,
  setMode,
  warn,
  showChange,
  showHistory,
  showLineHistory,
  showSide,
  sideShown,
  split,
  toggleSide,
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
]

/** A narrower panel shows one thing at a time: the tree floats over the editor until a file opens. */
const NARROW = 600

/** `shown` is false while another tool is on the stage: then nothing reads the disk for Files. */
export function FilesPanel({ project, handy, shown = true }: { project: Project; handy?: Handy; shown?: boolean }): React.JSX.Element {
  const [notes, setNotes] = useState(false)
  const s = useSession(project.id)
  const pendingFile = useStore((x) => x.pendingFile)
  const set = useStore((x) => x.set)
  const [tree, setTree] = useState<FileNode[]>([])
  const root = useRef<HTMLDivElement>(null)
  useChecks(s)

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const narrow = el.clientWidth < NARROW
      // A panel behind another tool has no width.
      if (!el.clientWidth || narrow === s.narrow) return
      s.narrow = narrow
      emit(s)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [s])

  useEffect(() => {
    void window.harness.files.tree(project.id).then((r) => {
      if (!r.ok) return
      setTree(r.data)
    })
  }, [project.id])

  // The tree follows the disk. A folder's mtime changes when a file in it is made, renamed or
  // deleted, so each second the folders on screen are stamped, and a folder that changed is
  // read again. That shows a change in about a second, with no reopen.
  const treeRef = useRef(tree)
  treeRef.current = tree
  useEffect(() => {
    if (!shown) return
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
  }, [project.id, s, shown])

  // Git and the disk change under the editor: agents write while you read.
  useEffect(() => (shown ? follow(s) : undefined), [s, shown])

  // A file named from outside this tab (the chat, the search, Changes) opens once, at its line
  // when one is known.
  useEffect(() => {
    if (!pendingFile) return
    set('pendingFile', null)
    void openFile(s, pendingFile.path, { loose: true, ...(pendingFile.line ? { line: pendingFile.line } : {}) })
  }, [pendingFile, s, set])

  // A folder named from outside (Cmd K of the new workspace) opens in the tree, with the focus.
  const pendingFolder = useStore((x) => x.pendingFolder)
  useEffect(() => {
    if (!pendingFolder) return
    set('pendingFolder', null)
    void revealFolder(s, pendingFolder, setTree)
  }, [pendingFolder, s, set])

  const outline = useOutline(s)
  const side = sideShown(s)

  return (
    <div className="panel fx" data-narrow={s.narrow || undefined} ref={root}>
      {notes && handy && <HandyPanel handy={handy} projectId={project.id} onClose={() => setNotes(false)} />}
      <div className="wb">
        <nav className="actbar" aria-label="Side views">
          {SIDES.map(([v, name, icon]) => (
            <button
              key={v}
              className="act"
              aria-pressed={side === v}
              title={name}
              aria-label={name}
              onClick={() => toggleSide(s, v)}
            >
              <Ic name={icon} size={18} />
            </button>
          ))}
          {handy && (
            <button
              className="act"
              aria-label="Project notes and credentials"
              title="Project notes and credentials"
              aria-pressed={notes}
              onClick={() => setNotes(!notes)}
            >
              <Icon name="lock" size={17} />
            </button>
          )}
          <span className="spacer" />
          <button className="act" aria-pressed={s.panel} title="Problems and output (Cmd+J)" aria-label="Problems and output" onClick={() => toggleProblems(s)}>
            <Ic name="panel" size={18} />
            <span className="act-badge">{s.checks ? s.checks.problems.length : ''}</span>
          </button>
        </nav>
        {(side || (outline && s.outline && !s.narrow)) && (
          <aside className="side" aria-label="Side panel">
            {side === 'explorer' && <TreeView s={s} root={project.path} tree={tree} setTree={setTree} />}
            {side === 'search' && <SearchView s={s} />}
            {outline && <Outline s={s} items={outline} />}
          </aside>
        )}
        <div className="center">
          <div className="groups">
            {s.groups.map((_, i) => (
              <GroupView key={i} s={s} gi={i} project={project} shown={shown} />
            ))}
          </div>
          {s.panel && <ProblemsPanel s={s} />}
        </div>
      </div>
      <StatusBar s={s} />
    </div>
  )
}

function GroupView({ s, gi, project, shown }: { s: Session; gi: number; project: Project; shown: boolean }): React.JSX.Element {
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
    const fit = (): void => {
      setOver(t.scrollWidth > t.clientWidth + 2)
      t.querySelector('.etab[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(t)
    return () => ro.disconnect()
  }, [g.cur, g.tabs.length])
  const tabMenu = (anchor: HTMLElement, p: string): void => setMenu({ anchor, items: tabItems(s, gi, p), left: true })
  const writer = doc ? s.changes?.files.find((f) => f.path === doc.path)?.by : undefined
  const writing = !!doc && doc.text && !doc.deleted && !!writer?.live
  const writingTicket = useStore((x) => x.states[project.id]?.work.find((w) => w.id === writer?.task)?.title)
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
                className={`etab${d?.dirty ? ' dirty' : ''}${g.loose === p ? ' loose' : ''}`}
                role="tab"
                tabIndex={sel ? 0 : -1}
                aria-selected={sel}
                data-path={p}
                title={p + (d?.dirty ? '\nNot saved yet' : g.loose === p ? '\nThe next click uses this tab again. A double click keeps it.' : '')}
                onClick={() => void openFile(s, p, { group: gi, loose: true })}
                onDoubleClick={() => keepTab(s, p)}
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
                  title="Close"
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
                    run: () => void openFile(s, p, { group: gi, loose: true }),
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
              className="iconbtn g-wide"
              title="Open this file in Interrogator"
              aria-label="Open in Interrogator"
              onClick={() => void useStore.getState().openInInterrogator(doc.path, project.id)}
            >
              <Ic name="annotate" size={14} />
            </button>
          )}
          {doc && (MARKDOWN.test(doc.path) || PAGE.test(doc.path)) && doc.text && !doc.deleted && (
            <button
              className="iconbtn g-wide"
              title={mode?.kind === 'preview' ? 'Edit the text' : 'Show it as a page'}
              aria-label={mode?.kind === 'preview' ? 'Edit the text' : 'Show it as a page'}
              onClick={() => setMode(s, gi, doc.path, { kind: mode?.kind === 'preview' ? 'edit' : 'preview' })}
            >
              <Ic name={mode?.kind === 'preview' ? 'pencil' : 'eye'} size={14} />
            </button>
          )}
          <button
            className="iconbtn"
            title={s.groups.length > 1 ? 'Close this side' : 'Split editor'}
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
                    showSide(s, 'explorer')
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
      {writing && writer && doc.text && (
        <div className="cbar writing" role="status">
          <div className="who">
            <span className="live" />
            <b>{writer.tool}</b>
            <span>writes this file now. Your edits can collide.</span>
            {writingTicket && <span className="when">{writingTicket}</span>}
          </div>
          <div className="acts">
            <button className="btn btn-sm" onClick={() => showChange(s, doc.path)}>
              See the change
            </button>
          </div>
        </div>
      )}
      {doc?.notice && <Notice notice={doc.notice} />}
      {!doc ? (
        <Empty s={s} />
      ) : doc.deleted ? (
        <div className="g-main">
          <div className="g-state scroll">
            <div className="state">
              <div className="state-glyph">
                <Ic name="file" size={20} />
              </div>
              <h3>{doc.name} is deleted</h3>
              <p>{doc.text ? 'Its old text is in Changes until the next commit.' : 'It is not on disk any more.'}</p>
              <div className="state-acts">
                {doc.text && <button className="btn btn-primary" onClick={() => showChange(s, doc.path)}>See the old text</button>}
                <button className="btn" onClick={() => closeTab(s, gi, doc.path, true)}>Close this tab</button>
              </div>
            </div>
          </div>
        </div>
      ) : !doc.text || (mode?.kind === 'preview' && PAGE.test(doc.path)) ? (
        <div className="g-main">
          <Viewer key={doc.path} s={s} doc={doc} project={project} group={gi} active={shown && s.active === gi} />
        </div>
      ) : mode?.kind === 'preview' ? (
        <div className="g-main">
          <Page s={s} doc={doc} />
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


/** The right-click menu of a tab, as in the mock. A close asks first when the tab holds
 *  unsaved text. */
function tabItems(s: Session, gi: number, p: string): Item[] {
  const d = s.docs.get(p)
  const changed = !!s.changes?.files.some((f) => f.path === p)
  const n = changed && d?.text ? hunksOf(d, null).length : 0
  return [
    { label: 'Close', run: () => closeTab(s, gi, p) },
    { label: 'Close the other tabs', off: s.groups[gi].tabs.length < 2, run: () => s.groups[gi].tabs.filter((x) => x !== p).forEach((x) => closeTab(s, gi, x)) },
    SEPARATOR,
    {
      label: 'Open in Interrogator',
      off: d?.deleted,
      run: () => void useStore.getState().openInInterrogator(p, s.id),
    },
    {
      label: 'See what changed',
      detail: !changed ? 'none' : n ? `${n} ${n === 1 ? 'change' : 'changes'}` : '',
      off: !changed,
      run: () => showChange(s, p),
    },
    { label: 'History of this file', run: () => showHistory(s, p) },
    {
      label: 'Show in the file tree',
      run: () => {
        for (const d of chain(dirOf(p))) s.open.add(d)
        showSide(s, 'explorer')
      },
    },
  ]
}

function menuItems(s: Session, gi: number, doc: Doc | null, project: Project): Item[] {
  const view = s.views.get(gi)
  const editing = !!doc && !!view && modeOf(s, gi, doc.path).kind === 'edit' && doc.text
  const changed = !!doc && !!s.changes?.files.some((f) => f.path === doc.path)
  const mode = doc && modeOf(s, gi, doc.path).kind
  return [
    ...(doc?.text && !doc.deleted && (MARKDOWN.test(doc.path) || PAGE.test(doc.path))
      ? [{ label: mode === 'preview' ? 'Edit the text' : 'Show it as a page', run: () => setMode(s, gi, doc.path, { kind: mode === 'preview' ? 'edit' : 'preview' }) }]
      : []),
    { label: 'Save', keys: 'Cmd+S', off: !doc?.dirty, run: () => doc && void save(s, doc.path) },
    { label: 'Find in file', keys: 'Cmd+F', off: !editing, run: () => view && openSearchPanel(view) },
    { label: 'Go to line', keys: 'Ctrl+G', off: !editing, run: () => view && gotoLine(view) },
    { label: 'See what changed', off: !changed, run: () => doc && showChange(s, doc.path) },
    { label: 'Go to the next change', keys: 'F7', off: !editing, run: () => view && stepChange(view, 1) },
    { label: 'Go to the previous change', keys: 'Shift+F7', off: !editing, run: () => view && stepChange(view, -1) },
    {
      label: 'History of this line',
      off: !editing || !doc?.headKnown,
      run: () => {
        if (!view || !doc) return
        const l = view.state.doc.lineAt(view.state.selection.main.head).number - 1
        const old = mapToOld(view.state.field(marksField).m.hunks, l)
        if (old < 0 || !doc.head) return warn('This line is not committed yet, so it has no history.')
        void showLineHistory(s, doc.path, old + 1)
      },
    },
    { label: 'History of this file', off: !doc, run: () => doc && showHistory(s, doc.path) },
    { label: s.wrap ? 'Turn word wrap off' : 'Turn word wrap on', run: () => { s.wrap = !s.wrap; save_pref('editor.wrap', s.wrap); emit(s) } },
    { label: s.minimap ? 'Hide the minimap' : 'Show the minimap', run: () => { s.minimap = !s.minimap; save_pref('editor.minimap', s.minimap); emit(s) } },
    { label: 'Open in Interrogator', off: !doc || doc.deleted, run: () => doc && void useStore.getState().openInInterrogator(doc.path, project.id) },
    { label: 'Open elsewhere', off: !doc || doc.deleted, run: () => doc && void window.harness.files.open(project.id, doc.path) },
    ...(canReveal() ? [{ label: 'Reveal in Finder', off: !doc || doc.deleted, run: () => doc && void window.harness.files.reveal(project.id, doc.path).then((r) => !r.ok && warn(r.error)) }] : []),
    {
      label: 'Copy path',
      off: !doc,
      run: () => doc && copyPath(project.path, doc.path),
    },
    { label: 'Close all tabs', off: !s.groups[gi].tabs.length, run: () => [...s.groups[gi].tabs].forEach((p) => closeTab(s, gi, p)) },
  ]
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
                ['Search in all files', '⇧⌘F', () => showSide(s, 'search')],
                ['New file', '⌘N', () => askNew(s, 'file', s.at)],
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
                  <button key={p} className="launch-row" onClick={() => void openFile(s, p, { loose: true })}>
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
          <button className="sb-i sb-live" title="Open the file and watch" onClick={() => void openFile(s, live.path, { loose: true })}>
            <span className="live" />
            {live.by!.tool} writes {live.path.split('/').pop()}
          </button>
        )}
      </div>
      <div className="sb-right">
        {edit && (
          <button className="sb-i sb-pos" title="Go to line (Ctrl+G)" onClick={() => { const v = s.views.get(s.active); if (v) gotoLine(v) }}>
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
