// The Changes tab: what differs from the last commit. On the left the commit box and the changed
// files, in one list, in folders, or by task, agent or person; on the right the change of one file
// (Review.tsx). By task and by person, the commits of the last 30 days show under the files. The
// agent of a change comes from the logs of the agents: git records an author for a commit, never
// an agent. The same list shows the history of a file, and the commits that are on no server yet.
//
// All rows have a fixed height, and only the rows in view are drawn: 5,000 changed files open as
// fast as five.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Project } from '@shared/types'
import type { ChangedFile, LineBlame, RecentCommit, Unpushed } from '@shared/git'
import { useStore } from '../store'
import { useWindow } from '../window'
import './editor.css'
import './changes.css'
import { Ic, Stat } from './bits'
import { commit, files as count, pick, picked, push, writeLine } from './commit'
import { folderRows } from './folders'
import { Menu } from './Menu'
import { Review, type Steps } from './Review'
import { ago, dirOf, emit, follow, isReviewed, look, nameOf, save_pref, say, setReviewed, useSession, type GroupBy, type Look, type Session } from './model'

/** The ways to look at the changes: the word on the button and what it does. */
const VIEWS: [GroupBy, string, string][] = [
  ['all', 'List', 'Each changed file, in one list'],
  ['folder', 'Folder', 'The changed files in their folders'],
  ['task', 'Task', 'The changed files by the task they belong to'],
  ['agent', 'Agent', 'The changed files by the agent that changed them'],
  ['author', 'Person', 'The changed files by the person who changed them'],
]
const WORD = { M: 'Changed', A: 'New', D: 'Deleted' }
const sum = (list: { plus: number; minus: number }[]): { plus: number; minus: number } => list.reduce((n, f) => ({ plus: n.plus + f.plus, minus: n.minus + f.minus }), { plus: 0, minus: 0 })

export interface Group {
  key: string
  name: string
  note: string
  files: ChangedFile[]
}

/** The changed files by task, agent or person. The newest work is first, and what no agent wrote
 *  is last (by person: "You" is first). */
export function groupsOf(files: ChangedFile[], by: GroupBy, titles: Record<string, string>): Group[] {
  const out = new Map<string, Group & { when: string }>()
  for (const f of files) {
    const w = f.by
    const [key, name, note] =
      by === 'task'
        ? w?.task ? [w.task, titles[w.task] ?? w.task, ''] : ['', 'No task', '']
        : by === 'agent'
          ? w ? [`${w.tool} ${w.agent}`, w.tool, w.agent] : ['', 'No agent', 'you, or another program']
          : w ? [w.tool, `${w.tool}, for you`, ''] : ['', 'You', '']
    const g = out.get(key) ?? { key, name, note, files: [], when: '' }
    g.files.push(f)
    if (w && w.at > g.when) g.when = w.at
    out.set(key, g)
  }
  const none = by === 'author' ? -1 : 1
  return [...out.values()].sort((a, b) => (!a.key ? none : !b.key ? -none : b.when.localeCompare(a.when)))
}

interface Card {
  key: string
  name: string
  note: string
  files: { path: string; plus: number; minus: number }[]
  look: Omit<Look, 'path' | 'at'>
}

/** The recent commits as one card for each task, or for each person. The change of a card runs
 *  from before its oldest commit to its newest. */
export function cardsOf(commits: RecentCommit[], by: GroupBy, titles: Record<string, string>): Card[] {
  const groups = new Map<string, RecentCommit[]>()
  for (const c of commits) {
    const key = by === 'task' ? (c.task ?? '') : c.author
    groups.set(key, [...(groups.get(key) ?? []), c])
  }
  return [...groups].map(([key, list]) => {
    const files = new Map<string, Card['files'][number]>()
    for (const c of list)
      for (const f of c.files) {
        const x = files.get(f.path) ?? { path: f.path, plus: 0, minus: 0 }
        files.set(f.path, { path: f.path, plus: x.plus + f.plus, minus: x.minus + f.minus })
      }
    const all = [...files.values()].sort((a, b) => a.path.localeCompare(b.path))
    const name = by === 'author' ? key : key ? (titles[key] ?? list[0].subject.replace(/^[\w-]+:?\s+/, '')) : 'Commits with no task'
    const commitsText = `${list.length} ${list.length === 1 ? 'commit' : 'commits'}`
    return {
      key: `commits:${key}`,
      name,
      note: `${commitsText}, ${count(all.length)} - ${ago(list[0].date)}`,
      files: all,
      look: { from: `${list[list.length - 1].hash}^`, to: list[0].hash, title: list.length === 1 ? list[0].subject : `${name}: ${commitsText}`, author: [...new Set(list.map((c) => c.author))].join(', '), date: list[0].date, files: all.map((f) => f.path) },
    }
  })
}

type Row =
  | { t: 'file'; f: ChangedFile; depth: number }
  | { t: 'group'; key: string; name: string; note: string; n: number; paths: string[]; open: boolean; depth: number; folder?: boolean }
  | { t: 'title'; text: string }
  | { t: 'card'; card: Card; open: boolean }
  | { t: 'old'; card: Card; f: Card['files'][number] }
  | { t: 'draft'; path: string }
const HEIGHT = { file: 28, group: 30, title: 34, card: 44, old: 26, draft: 28 }

export function ChangesTool({ project }: { project: Project }): React.JSX.Element {
  const s = useSession(project.id)
  const steps = useRef<Steps>(null)
  useEffect(() => follow(s), [s])
  const ch = s.changes
  const state = useStore((x) => x.states[s.id])
  const titles = useMemo(() => Object.fromEntries((state?.work ?? []).map((w) => [w.id, w.title])), [state?.work])

  const files = ch?.files ?? []
  // All files in the order of the list, also those in a closed folder: F7 skips no change.
  const order = useMemo(() => {
    if (s.groupBy === 'all') return files.map((f) => f.path)
    if (s.groupBy === 'folder') return folderRows(files, new Set(), true).flatMap((r) => (r.t === 'file' ? [r.f.path] : []))
    return groupsOf(files, s.groupBy, titles).flatMap((g) => g.files.map((f) => f.path))
  }, [files, s.groupBy, titles])

  // With nothing chosen, the first file that the user did not see yet shows.
  const first = order.find((p) => !isReviewed(s, p)) ?? order[0]
  useEffect(() => {
    if (!s.look && !s.wanted && first) void look(s, first)
  }, [s, s.look, first])

  const onFile = (by: 1 | -1): void => {
    const all = s.look?.files ?? order
    const next = all[all.indexOf(s.look?.path ?? '') + by]
    if (!next || !s.look) return say(by > 0 ? 'This is the last change.' : 'This is the first change.')
    void look(s, next, { ...s.look, at: by > 0 ? 'first' : 'last' })
  }
  const onSeen = (): void => {
    const path = s.look?.path
    if (!path) return
    const on = !isReviewed(s, path)
    setReviewed(s, [path], on)
    if (!on) return
    const i = order.indexOf(path)
    const next = [...order.slice(i + 1), ...order.slice(0, i)].find((p) => !isReviewed(s, p))
    if (next) void look(s, next)
    else say(order.length === 1 ? 'You saw the change.' : `You saw all ${order.length} files.`)
  }

  useEffect(() => {
    const keys = (e: KeyboardEvent): void => {
      if (e.key !== 'F7' || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return
      e.preventDefault()
      const by = e.shiftKey ? -1 : 1
      if (steps.current) steps.current.step(by)
      else onFile(by)
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })

  if (!ch) return <div className="panel fx cg"><div className="cg-none" role="status">Loading</div></div>
  if (!ch.repository)
    return (
      <div className="panel fx cg">
        <div className="cg-none">
          <b>This project is not in Git yet</b>
          Git keeps each saved step, so that you can see what changed and go back. Ask your agent: "Put this project in Git".
        </div>
      </div>
    )
  const shown = s.look
  const doc = shown?.to === 'disk' ? (s.docs.get(shown.path) ?? null) : null
  return (
    <div className="panel fx cg" data-list={s.list || undefined}>
      <div className="cg-body">
        {s.list && (
          <aside className="cg-left" aria-label="Changed files">
            {s.listed === 'history' ? <History s={s} /> : s.listed === 'unpushed' ? <NotPushed s={s} /> : <FileList s={s} titles={titles} />}
          </aside>
        )}
        <div className="cg-right">
          {shown && (shown.to !== 'disk' || doc) ? (
            <Review key={`${shown.path}\n${shown.from}\n${shown.to}`} s={s} look={shown} doc={doc} steps={steps} onFile={onFile} onSeen={onSeen} />
          ) : shown?.error ? (
            <div className="cg-none">
              <b>{nameOf(shown.path)} cannot show here</b>
              {shown.error}
            </div>
          ) : files.length ? (
            <div className="cg-none" role="status">Loading</div>
          ) : (
            <div className="cg-none">
              <b>Everything is committed</b>
              New changes show here when you or an agent save a file.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** One line and a button. A check mark puts a file in the commit. */
function CommitBox({ s }: { s: Session }): React.JSX.Element {
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const n = picked(s).length
  const label = s.busy === 'write' ? 'Writing the line' : s.busy === 'commit' ? 'Committing' : s.busy === 'push' ? 'Sending' : `Commit ${count(n)}`
  return (
    <div className="cg-save">
      <textarea
        className="cg-msg"
        aria-label="What changed"
        placeholder="What changed? Write one line, or let the agent write it."
        value={s.message}
        onChange={(e) => {
          s.message = e.target.value
          emit(s)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return
          e.preventDefault()
          void commit(s)
        }}
      />
      <div className="cg-r">
        <button className="btn" disabled={!n || !!s.busy} title="An agent reads the checked files and writes the line" onClick={() => void writeLine(s)}>
          <Ic name="spark" size={13} />
          Write it
        </button>
        <button className="btn btn-primary" disabled={!n || !!s.busy} title={`Save the checked files as one step in Git${s.changes?.branch ? `, on ${s.changes.branch}` : ''}. With no line, the agent writes it.`} onClick={() => void commit(s)}>
          {label}
        </button>
        <button className="iconbtn" aria-label="More ways to commit" title="More ways to commit" aria-haspopup="menu" aria-expanded={!!menu} onClick={(e) => setMenu(menu ? null : e.currentTarget)}>
          <Ic name="down" size={12} />
        </button>
      </div>
      {menu && (
        <Menu
          anchor={menu}
          close={() => setMenu(null)}
          items={[
            n ? { label: 'Commit and push', off: !!s.busy, run: () => void commit(s, true) } : { label: 'Push the commits', off: !!s.busy, run: () => void push(s) },
            { label: 'Show commits that are not pushed', run: () => { s.listed = 'unpushed'; emit(s) } },
            { label: 'Comment on all changes in Interrogator', off: !s.changes?.files.length, run: () => void useStore.getState().reviewInInterrogator(s.id) },
          ]}
        />
      )}
    </div>
  )
}

function FileList({ s, titles }: { s: Session; titles: Record<string, string> }): React.JSX.Element {
  const ch = s.changes!
  const { files } = ch
  const drafts = [...s.docs.values()].filter((d) => d.dirty).map((d) => d.path)
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = []
    if (drafts.length) out.push({ t: 'title', text: 'Not saved yet' }, ...drafts.map((path): Row => ({ t: 'draft', path })))
    if (drafts.length && files.length) out.push({ t: 'title', text: 'Changed files' })
    if (s.groupBy === 'all') return [...out, ...files.map((f): Row => ({ t: 'file', f, depth: 0 }))]
    if (s.groupBy === 'folder') {
      for (const r of folderRows(files, s.turned))
        out.push(r.t === 'file' ? { t: 'file', f: r.f, depth: r.depth } : { t: 'group', key: r.path, name: r.name, note: '', n: r.n, paths: files.filter((f) => f.path.startsWith(`${r.path}/`)).map((f) => f.path), open: r.open, depth: r.depth, folder: true })
      return out
    }
    for (const g of groupsOf(files, s.groupBy, titles)) {
      const open = !s.turned.has(`${s.groupBy}:${g.key}`)
      out.push({ t: 'group', key: `${s.groupBy}:${g.key}`, name: g.name, note: g.note, n: g.files.length, paths: g.files.map((f) => f.path), open, depth: 0 })
      if (open) out.push(...g.files.map((f): Row => ({ t: 'file', f, depth: 1 })))
    }
    const cards = s.groupBy === 'agent' ? [] : cardsOf(ch.commits ?? [], s.groupBy, titles)
    if (cards.length) out.push({ t: 'title', text: 'Commits of the last 30 days' })
    for (const card of cards) {
      const open = s.turned.has(card.key)
      out.push({ t: 'card', card, open })
      if (open) out.push(...card.files.map((f): Row => ({ t: 'old', card, f })))
    }
    return out
  }, [files, ch.commits, s.groupBy, titles, s.version, drafts.join('\n')])

  const n = useCallback(() => rows.length, [rows])
  const height = useCallback((i: number) => HEIGHT[rows[i].t], [rows])
  const { ref, win } = useWindow(n, height)
  const seen = files.filter((f) => isReviewed(s, f.path)).length
  const all = files.length > 0 && seen === files.length
  const turn = (key: string): void => {
    if (!s.turned.delete(key)) s.turned.add(key)
    emit(s)
  }
  const isNow = (path: string, to: string): boolean => s.look?.path === path && s.look.to === to

  const draw = (r: Row, i: number): React.JSX.Element => {
    if (r.t === 'title') return <div key={i} className="cg-title">{r.text}</div>
    if (r.t === 'draft')
      return (
        <div key={i} className="cg-f">
          <button className="cg-open" title={`${r.path}\nOpen it in Files to save it`} onClick={() => useStore.getState().set('pendingFile', { path: r.path })}>
            <span className="udot" />
            <span className="n">{nameOf(r.path)}</span>
            <Dir of={r.path} />
          </button>
        </div>
      )
    if (r.t === 'group') {
      const on = r.paths.filter((p) => !s.skip.has(p)).length
      return (
        <div key={i} className="cg-g" style={{ paddingLeft: 7 + r.depth * 13 }}>
          <Check on={on === r.paths.length} some={on > 0} label={`Put all files of ${r.name} in the commit`} onChange={(v) => pick(s, r.paths, v)} />
          <button aria-expanded={r.open} title={r.folder ? r.key : r.name} onClick={() => turn(r.key)}>
            <span className="twist"><Ic name="chev" size={10} /></span>
            {r.folder && <Ic name="folder" size={13} />}
            <span className="n">{r.name}</span>
            {r.note && <span className="d">{r.note}</span>}
            <small>{r.n}</small>
          </button>
        </div>
      )
    }
    if (r.t === 'card')
      return (
        <button key={i} className="cg-card" aria-expanded={r.open} title={r.card.name} onClick={() => turn(r.card.key)}>
          <span className="twist"><Ic name="chev" size={10} /></span>
          <span className="tx">
            <b>{r.card.name}</b>
            <span>{r.card.note}</span>
          </span>
          <Stat {...sum(r.card.files)} />
        </button>
      )
    if (r.t === 'old')
      return (
        <div key={i} className="cg-f old" aria-current={isNow(r.f.path, r.card.look.to) || undefined}>
          <button className="cg-open" title={r.f.path} onClick={() => void look(s, r.f.path, r.card.look)}>
            <span className="n">{nameOf(r.f.path)}</span>
            <Dir of={r.f.path} />
            <Stat plus={r.f.plus} minus={r.f.minus} />
          </button>
        </div>
      )
    const { f } = r
    const was = isReviewed(s, f.path)
    return (
      <div key={f.path} className="cg-f" style={{ paddingLeft: 7 + r.depth * 13 }} data-seen={was || undefined} aria-current={isNow(f.path, 'disk') || undefined}>
        <Check on={!s.skip.has(f.path)} label={`Put ${nameOf(f.path)} in the commit`} onChange={(v) => pick(s, [f.path], v)} />
        <button className="cg-open" title={f.path} onClick={() => void look(s, f.path)}>
          <span className="n">{nameOf(f.path)}</span>
          <Dir of={s.groupBy === 'folder' ? '' : f.path} />
          {f.by?.live && <span className="live" title={`${f.by.tool} works on this file now`} />}
          {!f.binary && <Stat plus={f.plus} minus={f.minus} />}
          <span className="w" data-k={was ? undefined : f.status}>{was ? 'Seen' : WORD[f.status]}</span>
        </button>
      </div>
    )
  }

  return (
    <>
      <CommitBox s={s} />
      <div className="cg-views" role="group" aria-label="How to show the changes">
        {VIEWS.map(([b, word, title]) => (
          <button
            key={b}
            aria-pressed={s.groupBy === b}
            title={title}
            onClick={() => {
              s.groupBy = b
              save_pref('editor.groupBy', b)
              emit(s)
            }}
          >
            {word}
          </button>
        ))}
      </div>
      {files.length > 0 && (
        <div className="cg-sum">
          <span aria-live="polite">{files.length} changed, {seen} seen</span>
          <button onClick={() => setReviewed(s, files.map((f) => f.path), !all)}>{all ? 'Undo' : 'Mark all as seen'}</button>
        </div>
      )}
      <div className="cg-list scroll" ref={ref} onKeyDown={arrows}>
        <div style={{ height: win.top }} />
        {rows.slice(win.start, win.end).map((r, k) => draw(r, win.start + k))}
        <div style={{ height: win.bottom }} />
      </div>
    </>
  )
}

/** The folder of a file, beside its name. With no room for some letters it does not show. */
const Dir = ({ of }: { of: string }): React.JSX.Element => (
  <span className="d">
    <span>{dirOf(of)}</span>
  </span>
)

/** The arrow keys go from row to row, as in the lists of VS Code. */
function arrows(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
  const at = all.indexOf((e.target as HTMLElement).closest('div,button')?.querySelector('button') ?? (e.target as HTMLButtonElement))
  const next = all[(at < 0 ? all.indexOf(e.target as HTMLButtonElement) : at) + (e.key === 'ArrowDown' ? 1 : -1)]
  if (!next) return
  e.preventDefault()
  next.focus()
}

function Check({ on, some = false, label, onChange }: { on: boolean; some?: boolean; label: string; onChange: (on: boolean) => void }): React.JSX.Element {
  return (
    <input
      type="checkbox"
      checked={on}
      aria-label={label}
      title={label}
      ref={(el) => {
        if (el) el.indeterminate = some && !on
      }}
      onChange={(e) => onChange(e.target.checked)}
    />
  )
}

/** The head of a list that is not the changed files, with the way back. */
function Back({ s, title, note }: { s: Session; title: string; note: string }): React.JSX.Element {
  return (
    <div className="cg-back">
      <button
        className="btn-flat"
        onClick={() => {
          s.listed = 'changes'
          s.lineHistory = null
          if (s.look?.to !== 'disk') s.look = null
          emit(s)
        }}
      >
        <Ic name="left" size={12} />
        Changed files
      </button>
      <b title={title}>{title}</b>
      <span>{note}</span>
    </div>
  )
}

function CommitRow({ s, path, c }: { s: Session; path: string | null; c: LineBlame }): React.JSX.Element {
  const text = (
    <>
      <b>{c.subject}</b>
      <span>{c.author} - {ago(c.date)}</span>
    </>
  )
  if (!path) return <div className="cg-commit" title={c.subject}>{text}</div>
  return (
    <button
      className="cg-commit"
      title={c.subject}
      data-sha={c.hash}
      aria-current={s.look?.to === c.hash || undefined}
      onClick={() => void look(s, path, { from: `${c.hash}^`, to: c.hash, title: c.subject, author: c.author, date: c.date })}
    >
      {text}
    </button>
  )
}

/** All commits of the file on the right, and of one of its lines when the user asked for it. */
function History({ s }: { s: Session }): React.JSX.Element {
  const path = s.look?.path ?? null
  const [list, setList] = useState<LineBlame[] | null>(null)
  const head = s.changes?.head
  useEffect(() => {
    let live = true
    setList(null)
    if (path) void window.harness.git.fileHistory(s.id, path).then((r) => live && setList(r.ok ? r.data : []))
    return () => {
      live = false
    }
  }, [s.id, path, head])
  if (!path) return <Back s={s} title="No file" note="Choose a file first." />
  const now = s.changes?.files.find((f) => f.path === path)
  const line = s.lineHistory?.path === path ? s.lineHistory : null
  return (
    <>
      <Back s={s} title={`History of ${nameOf(path)}`} note={list ? `${list.length} ${list.length === 1 ? 'commit' : 'commits'}` : 'Loading'} />
      <div className="cg-list scroll">
        {line && (
          <section aria-label={`History of line ${line.line}`}>
            <div className="cg-title">Line {line.line}</div>
            {!line.list ? <p className="cg-note">Loading</p> : !line.list.length ? <p className="cg-note">No commit changed this line.</p> : line.list.map((c) => <CommitRow key={c.hash} s={s} path={path} c={c} />)}
            <div className="cg-title">The whole file</div>
          </section>
        )}
        {now && (
          <button className="cg-commit" aria-current={s.look?.to === 'disk' || undefined} onClick={() => void look(s, path)}>
            <b>Not committed yet</b>
            <span>{now.by ? `${now.by.tool}, for you - ${ago(now.by.at)}` : 'You, or another program'}</span>
          </button>
        )}
        {list?.map((c) => <CommitRow key={c.hash} s={s} path={path} c={c} />)}
        {list && !list.length && <p className="cg-note">No commit has this file yet.</p>}
      </div>
    </>
  )
}

/** The commits that are on this computer only. */
function NotPushed({ s }: { s: Session }): React.JSX.Element {
  const [r, setR] = useState<Unpushed | string | null>(null)
  const head = s.changes?.head
  useEffect(() => {
    let live = true
    void window.harness.git.unpushed(s.id).then((x) => live && setR(x.ok ? x.data : x.error))
    return () => {
      live = false
    }
  }, [s.id, head, s.busy])
  const n = typeof r === 'object' && r ? r.count : 0
  const remote = typeof r === 'object' && !!r?.remote
  const note = r === null ? 'Loading' : typeof r === 'string' ? r : !r.remote ? `This project has no address on GitHub yet, so ${n === 1 ? 'its commit is' : `all ${n} commits are`} on this computer only.` : n ? `${n} ${n === 1 ? 'commit is' : 'commits are'} on this computer only.` : 'All commits are on the server.'
  return (
    <>
      <Back s={s} title="Commits that are not pushed" note={note} />
      {remote && n > 0 && (
        <div className="cg-r cg-push">
          <button className="btn btn-primary" disabled={!!s.busy} onClick={() => void push(s)}>
            {s.busy === 'push' ? 'Sending' : `Push ${n} ${n === 1 ? 'commit' : 'commits'}`}
          </button>
        </div>
      )}
      <div className="cg-list scroll">
        {typeof r === 'object' && r?.commits.map((c) => <CommitRow key={c.hash} s={s} path={null} c={c} />)}
        {typeof r === 'object' && r && n > r.commits.length && <p className="cg-note">and {n - r.commits.length} older commits</p>}
      </div>
    </>
  )
}

/** How many files changed, on the tab. */
export function ChangeCount({ id }: { id: string }): React.JSX.Element | null {
  const n = useSession(id).changes?.files.length ?? 0
  return n ? <i className="mw-tab-count" aria-label={`${count(n)} changed`}>{n > 999 ? '999+' : n}</i> : null
}
