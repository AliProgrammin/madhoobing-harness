// The side views of the editor that are not about git: the file tree, search in all files,
// and the outline of the open file.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Text } from '@codemirror/state'
import type { FileNode } from '@shared/types'
import { FileTag, Ic, Status } from './bits'
import { askNew, askRename, chain, finishNaming, trash } from './entries'
import { Menu, SEPARATOR, type Item } from './Menu'
import { curDoc, dirOf, emit, keepTab, modeOf, openFile, save_pref, say, showSide, warn, type Session } from './model'
import { canReveal } from './Viewer'
import { load } from './lang'
import { entriesOf, type Entry } from './outline'
import { useStore } from '../store'

/** The tree with the listing of one folder (`''` is the root) put in again. A folder that
 *  was read before keeps its children, so the open folders below it stay open. */
export function mergeDir(tree: FileNode[], dir: string, fresh: FileNode[]): FileNode[] {
  const keep = (old: FileNode[] | undefined): FileNode[] =>
    fresh.map((n) => {
      const o = old?.find((x) => x.path === n.path && x.dir)
      return n.dir && !n.children && o?.children ? { ...n, children: o.children } : n
    })
  if (!dir) return keep(tree)
  const walk = (nodes: FileNode[]): FileNode[] =>
    nodes.map((n) =>
      n.path === dir ? { ...n, children: keep(n.children) } : n.dir && n.children && dir.startsWith(n.path + '/') ? { ...n, children: walk(n.children) } : n,
    )
  return walk(tree)
}

type SetTree = React.Dispatch<React.SetStateAction<FileNode[]>>

/** Open a folder and each folder above it, with what is in them now. */
async function openFolders(s: Session, dir: string, setTree: SetTree): Promise<void> {
  for (const d of ['', ...chain(dir)]) {
    if (d) s.open.add(d)
    const r = await window.harness.files.tree(s.id, d, 0)
    if (r.ok) setTree((cur) => mergeDir(cur, d, r.data))
  }
  emit(s)
}

/** Show one folder in the tree, with the focus on its row. */
export async function revealFolder(s: Session, dir: string, setTree: SetTree): Promise<void> {
  showSide(s, 'explorer')
  await openFolders(s, dir, setTree)
  for (let i = 0; i < 20; i++) {
    await new Promise((done) => requestAnimationFrame(done))
    const row = [...document.querySelectorAll<HTMLElement>('.tnode[aria-expanded]')].find((e) => e.title === dir)
    if (row) {
      row.scrollIntoView({ block: 'nearest' })
      row.focus()
      return
    }
  }
}

/** The folders on screen: the root and each open folder whose children are read. */
export function shownDirs(tree: FileNode[], open: Set<string>): string[] {
  const out = ['']
  const walk = (nodes: FileNode[]): void => {
    for (const n of nodes)
      if (n.dir && n.children && open.has(n.path)) {
        out.push(n.path)
        walk(n.children)
      }
  }
  walk(tree)
  return out
}

/** The field for a name in the tree. Enter or a click elsewhere takes the name, and Escape leaves it. */
function NameField({ start, pad, folder, done }: { start: string; pad: number; folder: boolean; done: (name: string, away: boolean) => Promise<void> }): React.JSX.Element {
  const [name, setName] = useState(start)
  const busy = useRef(false)
  const take = (value: string, away = false): void => {
    if (busy.current) return
    busy.current = true
    void done(value, away).finally(() => (busy.current = false))
  }
  return (
    <div className="tree-name" style={{ paddingLeft: pad }}>
      <Ic name={folder ? 'folder' : 'file'} size={14} />
      <input
        autoFocus
        value={name}
        aria-label={start ? `New name of ${start}` : folder ? 'Name of the new folder' : 'Name of the new file'}
        spellCheck={false}
        onFocus={(e) => e.target.setSelectionRange(0, start.lastIndexOf('.') > 0 ? start.lastIndexOf('.') : start.length)}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => take(name, true)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') take(name)
          else if (e.key === 'Escape') take('')
        }}
      />
    </div>
  )
}

type Row = { n: FileNode; depth: number } | { n: null; depth: number }

export function TreeView({ s, root, tree, setTree }: { s: Session; root: string; tree: FileNode[]; setTree: SetTree }): React.JSX.Element {
  const body = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: Item[] } | null>(null)
  const cur = curDoc(s)?.path ?? null
  const status = useMemo(() => new Map((s.changes?.files ?? []).map((f) => [f.path, f.status])), [s.changes])

  // A folder read before shows at once, then is read again: it can have changed while it was
  // closed, and only the folders on screen are watched.
  const toggle = async (n: FileNode): Promise<void> => {
    if (s.open.has(n.path)) s.open.delete(n.path)
    else {
      s.open.add(n.path)
      if (n.children) emit(s)
      const r = await window.harness.files.tree(s.id, n.path, n.children ? 0 : 3)
      if (r.ok) setTree((cur) => mergeDir(cur, n.path, r.data))
    }
    emit(s)
  }

  // The field for something new is the first row of its folder.
  const naming = s.naming
  const added = naming && naming.kind !== 'rename' ? naming.dir : null
  const rows: Row[] = added === '' ? [{ n: null, depth: 0 }] : []
  const walk = (nodes: FileNode[], depth: number): void => {
    for (const n of nodes) {
      rows.push({ n, depth })
      if (!n.dir || !s.open.has(n.path)) continue
      if (added === n.path) rows.push({ n: null, depth: depth + 1 })
      if (n.children) walk(n.children, depth + 1)
    }
  }
  walk(tree, 0)
  useEffect(() => {
    if (added) void openFolders(s, added, setTree)
  }, [s, added])

  const named = async (name: string, away: boolean): Promise<void> => {
    const dir = await finishNaming(s, name, away)
    if (dir !== null) await openFolders(s, dir, setTree)
  }
  const remove = async (path: string): Promise<void> => {
    if (await trash(s, path)) await openFolders(s, dirOf(path), setTree)
  }

  const itemsOf = (n: FileNode | null): Item[] => {
    const dir = !n ? '' : n.dir ? n.path : dirOf(n.path)
    return [
      { label: 'New file', keys: n ? undefined : 'Cmd+N', run: () => askNew(s, 'file', dir) },
      { label: 'New folder', run: () => askNew(s, 'folder', dir) },
      ...(n
        ? [
            SEPARATOR,
            ...(n.dir ? [] : [{ label: 'Open in Interrogator', run: () => void useStore.getState().openInInterrogator(n.path, s.id) }]),
            ...(canReveal() ? [{ label: 'Reveal in Finder', run: () => void window.harness.files.reveal(s.id, n.path).then((r) => !r.ok && warn(r.error)) }] : []),
            { label: 'Copy path', run: () => copyPath(root, n.path) },
            SEPARATOR,
            { label: 'Rename', keys: 'F2', run: () => askRename(s, n.path) },
            ...(canReveal() ? [{ label: 'Move to Trash', keys: 'Cmd+Backspace', danger: true, run: () => void remove(n.path) }] : []),
          ]
        : []),
    ]
  }
  const openMenu = (e: React.MouseEvent<HTMLElement>, n: FileNode | null): void => {
    e.preventDefault()
    e.stopPropagation()
    setMenu({ anchor: e.currentTarget, items: itemsOf(n) })
  }

  const keys = (e: React.KeyboardEvent): void => {
    const all = [...(body.current?.querySelectorAll<HTMLButtonElement>('.tnode') ?? [])]
    const row = e.target as HTMLButtonElement
    const i = all.indexOf(row)
    if (i < 0) return
    const n = rows.find((r) => r.n?.path === row.dataset.path)?.n
    const open = row.getAttribute('aria-expanded')
    const act =
      !n ? null
      : e.key === 'F2' ? () => askRename(s, n.path)
      : e.key === 'Backspace' && (e.metaKey || e.ctrlKey) && canReveal() ? () => void remove(n.path)
      : e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10') ? () => setMenu({ anchor: row, items: itemsOf(n) })
      : (e.key === 'ArrowRight' && open === 'false') || (e.key === 'ArrowLeft' && open === 'true') ? () => row.click()
      : null
    if (act) {
      e.preventDefault()
      return act()
    }
    const to = e.key === 'ArrowDown' ? all[i + 1] : e.key === 'ArrowUp' ? all[i - 1] : e.key === 'Home' ? all[0] : e.key === 'End' ? all[all.length - 1] : null
    if (to) {
      e.preventDefault()
      to.focus()
    }
  }

  return (
    <div className="sv tree">
      <div className="tree-head">
        <span>Files</span>
        <button className="iconbtn" title={`New file in ${s.at || 'the project'} (Cmd+N)`} aria-label="New file" onClick={() => askNew(s, 'file', s.at)}>
          <Ic name="newfile" size={14} />
        </button>
        <button className="iconbtn" title={`New folder in ${s.at || 'the project'}`} aria-label="New folder" onClick={() => askNew(s, 'folder', s.at)}>
          <Ic name="newfolder" size={14} />
        </button>
      </div>
      <div className="tree-body scroll" role="tree" aria-label="Files" ref={body} onKeyDown={keys} onContextMenu={(e) => openMenu(e, null)}>
        {rows.length ? (
          rows.map(({ n, depth }) => {
            const pad = 6 + depth * 13
            if (!n || (naming?.kind === 'rename' && naming.path === n.path))
              return <NameField key=".name" start={n?.name ?? ''} pad={pad + 13} folder={n ? n.dir : naming!.kind === 'folder'} done={named} />
            if (n.dir) {
              const open = s.open.has(n.path)
              const changed = !open && [...status.keys()].some((p) => p.startsWith(n.path + '/'))
              const dirty = !open && [...s.docs.values()].some((d) => d.dirty && d.path.startsWith(n.path + '/'))
              return (
                <button
                  key={n.path}
                  className="tnode"
                  role="treeitem"
                  aria-expanded={open}
                  title={n.path}
                  data-path={n.path}
                  style={{ paddingLeft: pad }}
                  onClick={() => {
                    s.at = n.path
                    void toggle(n)
                  }}
                  onContextMenu={(e) => openMenu(e, n)}
                >
                  <span className="twist"><Ic name="chev" size={11} /></span>
                  <span className="ticon"><Ic name="folder" size={14} /></span>
                  <span className="tname">{n.name}</span>
                  {dirty && <span className="udot" title="Has unsaved files" />}
                  {changed && <span className="gs M" title="Has changed files">•</span>}
                </button>
              )
            }
            const d = s.docs.get(n.path)
            const st = status.get(n.path)
            return (
              <div key={n.path} className="trow">
                <button
                  className={`tnode${d?.dirty ? ' dirty' : ''}`}
                  role="treeitem"
                  aria-current={cur === n.path}
                  title={n.path + (d?.dirty ? ' · unsaved changes' : '')}
                  data-path={n.path}
                  style={{ paddingLeft: pad + 13 }}
                  onClick={() => {
                    s.at = dirOf(n.path)
                    void openFile(s, n.path, { loose: true })
                  }}
                  onContextMenu={(e) => openMenu(e, n)}
                  onDoubleClick={() => keepTab(s, n.path)}
                >
                  <FileTag path={n.path} />
                  <span className="tname">{n.name}</span>
                  {d?.dirty && <span className="udot" title="Unsaved changes" />}
                  {st && <Status code={st} />}
                </button>
                <button
                  className="tact"
                  tabIndex={-1}
                  title={`Open ${n.name} in Interrogator`}
                  aria-label={`Open ${n.name} in Interrogator`}
                  onClick={(e) => {
                    e.stopPropagation()
                    void useStore.getState().openInInterrogator(n.path, s.id)
                  }}
                >
                  <Ic name="annotate" size={12} />
                </button>
              </div>
            )
          })
        ) : (
          <p className="tree-empty">No files here.</p>
        )}
      </div>
      {menu && <Menu anchor={menu.anchor} left close={() => setMenu(null)} items={menu.items} />}
    </div>
  )
}

export const copyPath = (root: string, path: string): void =>
  void navigator.clipboard.writeText(`${root}/${path}`).then(() => say('Path copied'), () => warn('The clipboard is not available here.'))

type Hit = { path: string; line: number; col: number; text: string }

export function SearchView({ s }: { s: Session }): React.JSX.Element {
  const [q, setQ] = useState('')
  const [kase, setKase] = useState(false)
  const [res, setRes] = useState<{ hits: Hit[]; files: number; capped: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [s.focusSearch])
  useEffect(() => {
    if (!q.trim()) return setRes(null)
    let live = true
    setBusy(true)
    const t = setTimeout(() => {
      void window.harness.files.search(s.id, q, kase).then((r) => {
        if (!live) return
        setBusy(false)
        setRes(r.ok ? r.data : { hits: [], files: 0, capped: false })
      })
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, kase, s.id])
  const byFile = useMemo(() => {
    const m = new Map<string, Hit[]>()
    for (const h of res?.hits ?? []) m.set(h.path, [...(m.get(h.path) ?? []), h])
    return [...m]
  }, [res])
  return (
    <div className="sv srch">
      <div className="srch-head">
        <label className="srch-in">
          <Ic name="search" size={13} />
          <input ref={input} value={q} placeholder="Search in all files" aria-label="Search in all files" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
          <button className="iconbtn" aria-pressed={kase} title="Match case" aria-label="Match case" onClick={() => setKase(!kase)}>
            Aa
          </button>
        </label>
        <div className="srch-sum" aria-live="polite">
          {busy ? 'Searching...' : res ? `${res.hits.length}${res.capped ? '+' : ''} ${res.hits.length === 1 ? 'result' : 'results'} in ${res.files} ${res.files === 1 ? 'file' : 'files'}` : 'Text files of the project. Tool output is skipped.'}
        </div>
      </div>
      <div className="srch-body">
        {byFile.map(([path, hits]) => (
          <div key={path}>
            <div className="s-file">
              <FileTag path={path} />
              <b>{path.split('/').pop()}</b>
              <em>{path.split('/').slice(0, -1).join('/')}</em>
              <span className="count">{hits.length}</span>
            </div>
            {hits.slice(0, 50).map((h) => (
              <button key={h.line} className="s-hit" onClick={() => void openFile(s, path, { line: h.line, loose: true })}>
                <span className="s-ln mono">{h.line}</span>
                <span className="s-tx mono">
                  {h.text.slice(0, h.col)}
                  <mark>{h.text.slice(h.col, h.col + q.length)}</mark>
                  {h.text.slice(h.col + q.length)}
                </span>
              </button>
            ))}
            {hits.length > 50 && <div className="s-more">{hits.length - 50} more in this file</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A longer text gets no outline: the grammar reads all of it. */
const OUTLINE_MAX = 1_000_000

/** The outline of the open file, or null when it has none. It reads the text itself, so it also
 *  works while a Markdown file shows as a page. It follows the typing after a short rest. */
export function useOutline(s: Session): Entry[] | null {
  const d = curDoc(s)
  const path = d?.text && !d.deleted ? d.path : null
  const [outline, setOutline] = useState<{ path: string; items: Entry[] } | null>(null)
  useEffect(() => {
    if (!path) return
    let live = true
    let seen: Text | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = async (): Promise<void> => {
      const now = s.docs.get(path)
      const doc = now?.state?.doc ?? now?.saved
      if (!doc || doc === seen) return
      seen = doc
      const language = doc.length > OUTLINE_MAX ? null : await load(path)
      if (live && seen === doc) setOutline({ path, items: language ? entriesOf(language.language.parser.parse(doc.toString()), doc) : [] })
    }
    const later = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => void read(), 400)
    }
    void read()
    s.cursorListeners.add(later)
    return () => {
      live = false
      clearTimeout(timer)
      s.cursorListeners.delete(later)
    }
  }, [s, path, d?.saved])
  return outline && outline.path === path && outline.items.length ? outline.items : null
}

/** The outline of the open file, under the side view. It shows by itself for a file that has
 *  one. A click goes to the line; in the page view of a Markdown file, to the heading. */
export function Outline({ s, items }: { s: Session; items: Entry[] }): React.JSX.Element {
  const d = curDoc(s)!
  const go = (it: Entry, i: number): void => {
    if (modeOf(s, s.active, d.path).kind === 'preview') {
      const heading = document.querySelectorAll('.fx .grp.active .md-page :is(h1,h2,h3,h4,h5,h6)')[i]
      if (heading) return heading.scrollIntoView({ block: 'start' })
    }
    void openFile(s, d.path, { line: it.line })
  }
  return (
    <section className="ol" data-closed={!s.outline || undefined} aria-label={`Outline of ${d.name}`}>
      <button
        className="ol-head"
        aria-expanded={s.outline}
        title={s.outline ? 'Hide the outline' : 'Show the outline'}
        onClick={() => {
          s.outline = !s.outline
          save_pref('editor.outline', s.outline)
          emit(s)
        }}
      >
        <Ic name={s.outline ? 'down' : 'chev'} size={12} />
        <span className="ol-title">Outline</span>
        <small>{d.name}</small>
      </button>
      {s.outline && (
        <div className="ol-body scroll">
          {items.map((it, i) => (
            <button key={i} className="ol-item" style={{ paddingLeft: 8 + it.depth * 13 }} title={it.name} onClick={() => go(it, i)}>
              <span className="ol-k">{it.k}</span>
              <span>{it.name}</span>
              <em>{it.line}</em>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
