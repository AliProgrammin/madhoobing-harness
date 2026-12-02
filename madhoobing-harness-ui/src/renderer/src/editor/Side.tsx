// The side views of the editor that are not about git: the file tree, search in all files,
// and the outline of the open file.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ensureSyntaxTree } from '@codemirror/language'
import type { FileNode } from '@shared/types'
import { FileTag, Ic, Status } from './bits'
import { curDoc, emit, openFile, type Session } from './model'
import { useStore } from '../store'

/** Only what the harness owns, or everything. The harness view is the one you want most
 *  days: tickets, milestones, memory and the agreed artifacts. */
const HARNESS = new Set(['.factory', 'AGENTS.md', 'README.md', '.claude'])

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

export function TreeView({ s, tree, setTree }: { s: Session; tree: FileNode[]; setTree: React.Dispatch<React.SetStateAction<FileNode[]>> }): React.JSX.Element {
  const body = useRef<HTMLDivElement>(null)
  const shown = s.scope === 'all' ? tree : tree.filter((n) => HARNESS.has(n.name))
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

  const rows: { n: FileNode; depth: number }[] = []
  const walk = (nodes: FileNode[], depth: number): void => {
    for (const n of nodes) {
      rows.push({ n, depth })
      if (n.dir && s.open.has(n.path) && n.children) walk(n.children, depth + 1)
    }
  }
  walk(shown, 0)

  const keys = (e: React.KeyboardEvent): void => {
    const all = [...(body.current?.querySelectorAll<HTMLButtonElement>('.tnode') ?? [])]
    const i = all.indexOf(e.target as HTMLButtonElement)
    if (i < 0) return
    const to = e.key === 'ArrowDown' ? all[i + 1] : e.key === 'ArrowUp' ? all[i - 1] : e.key === 'Home' ? all[0] : e.key === 'End' ? all[all.length - 1] : null
    if (to) {
      e.preventDefault()
      to.focus()
    }
  }

  return (
    <div className="sv tree">
      <div className="tree-head">
        <div className="seg" role="group" aria-label="Which files to show" style={{ flex: 1 }}>
          {(['harness', 'all'] as const).map((k) => (
            <button key={k} style={{ flex: 1, justifyContent: 'center' }} aria-pressed={s.scope === k} onClick={() => { s.scope = k; emit(s) }}>
              {k === 'harness' ? 'Harness' : 'All files'}
            </button>
          ))}
        </div>
      </div>
      <div className="tree-body scroll" role="tree" aria-label="Files" ref={body} onKeyDown={keys}>
        {rows.length ? (
          rows.map(({ n, depth }) => {
            const pad = 6 + depth * 13
            if (n.dir) {
              const open = s.open.has(n.path)
              const changed = !open && [...status.keys()].some((p) => p.startsWith(n.path + '/'))
              const dirty = !open && [...s.docs.values()].some((d) => d.dirty && d.path.startsWith(n.path + '/'))
              return (
                <button key={n.path} className="tnode" role="treeitem" aria-expanded={open} title={n.path} style={{ paddingLeft: pad }} onClick={() => void toggle(n)}>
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
                  style={{ paddingLeft: pad + 13 }}
                  onClick={() => void openFile(s, n.path)}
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
                    void useStore.getState().openInPlannotator(n.path, s.id)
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
    </div>
  )
}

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
          {busy ? 'Searching...' : res ? `${res.hits.length}${res.capped ? '+' : ''} results in ${res.files} ${res.files === 1 ? 'file' : 'files'}` : 'Text files of the project. Tool output is skipped.'}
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
              <button key={h.line} className="s-hit" onClick={() => void openFile(s, path, { line: h.line })}>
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

/** Symbols of the open file from its grammar's syntax tree. */
const SYMBOL: Record<string, string> = {
  FunctionDeclaration: 'f', FunctionDefinition: 'f', MethodDeclaration: 'f', ClassDeclaration: 'C', ClassDefinition: 'C',
  InterfaceDeclaration: 'I', TypeAliasDeclaration: 'T', EnumDeclaration: 'E', VariableDeclaration: 'c',
  ATXHeading1: '#', ATXHeading2: '#', ATXHeading3: '#', ATXHeading4: '#', SetextHeading1: '#', SetextHeading2: '#',
  RuleSet: 'r', Pair: 'k',
}
const NAME = new Set(['VariableDefinition', 'TypeDefinition', 'PropertyDefinition', 'VariableName', 'PropertyName', 'TagName', 'Definition'])

export function OutlineView({ s }: { s: Session }): React.JSX.Element {
  const d = curDoc(s)
  const state = d?.state
  const items = useMemo(() => {
    if (!state) return null
    const tree = ensureSyntaxTree(state, state.doc.length, 300)
    if (!tree) return null
    const out: { k: string; name: string; line: number; depth: number }[] = []
    const stack: number[] = []
    tree.iterate({
      enter: (n) => {
        const k = SYMBOL[n.name]
        if (!k || out.length > 600) return
        // A Pair counts only at the top of a JSON file, a variable only at the top level.
        if ((k === 'k' || k === 'c') && stack.length > 0) return
        while (stack.length && stack[stack.length - 1] <= n.from) stack.pop()
        let name = ''
        if (k === '#') name = state.sliceDoc(n.from, n.to).replace(/^#+\s*|\n[=-]+$/g, '').trim()
        else {
          const c = n.node.firstChild
          for (let x = c; x; x = x.nextSibling) if (NAME.has(x.name) || (k === 'k' && x.name === 'PropertyName')) { name = state.sliceDoc(x.from, x.to); break }
          if (k === 'r') name = state.sliceDoc(n.from, Math.min(n.to, state.doc.lineAt(n.from).to)).replace(/\{.*$/, '').trim()
        }
        if (!name) return
        out.push({ k: k === 'c' ? 'c' : k, name: name.slice(0, 80), line: state.doc.lineAt(n.from).number, depth: k === '#' ? Number(/\d/.exec(n.name)?.[0] ?? 1) - 1 : stack.length })
        stack.push(n.to)
      },
    })
    return out
  }, [state])
  return (
    <div className="sv">
      <div className="ol-head">
        <div className="eyebrow">
          <span className="ol-title">{d ? `Outline · ${d.name}` : 'Outline'}</span>
          <span className="rule" />
        </div>
      </div>
      <div className="ol-body scroll">
        {!d ? (
          <p className="ol-none">Open a file to see its outline.</p>
        ) : !items ? (
          <p className="ol-none">No outline for this kind of file.</p>
        ) : !items.length ? (
          <p className="ol-none">Nothing to list in this file.</p>
        ) : (
          items.map((it, i) => (
            <button key={i} className="ol-item" style={{ paddingLeft: 8 + it.depth * 13 }} onClick={() => void openFile(s, d.path, { line: it.line })}>
              <span className="ol-k">{it.k}</span>
              <span>{it.name}</span>
              <em>{it.line}</em>
            </button>
          ))
        )}
      </div>
    </div>
  )
}
