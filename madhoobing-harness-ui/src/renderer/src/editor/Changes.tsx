// The Changes view: what differs from the last commit, and the recent commits, grouped by
// ticket, by agent or by author. The agent of an uncommitted file comes from the agents'
// transcripts; git records an author for a commit, never an agent, so "By agent" lists no
// commits and says why. File history lists the commits of the open
// file, and the history of one line from `git log -L`.
import { useEffect, useMemo, useState } from 'react'
import type { ChangedFile, LineBlame, RecentCommit } from '@shared/git'
import { useStore } from '../store'
import { FileTag, Ic, Stat, Status, initials } from './bits'
import { bare } from './cm'
import { ago, curDoc, emit, isReviewed, openFile, setReviewed, type Session } from './model'

interface Card {
  key: string
  ticket: string | null
  title: string
  who: string
  when: string
  status: string
  files: { path: string; plus: number; minus: number }[]
  from: string
  to: string
}

const dirOf = (p: string): string => p.split('/').slice(0, -1).join('/')
const nameOf = (p: string): string => p.split('/').pop() ?? p

/** Commits as cards: one per ticket (or "not from a ticket"), or one per author. The diff of
 *  a card runs from the parent of its oldest commit to its newest. */
function cards(commits: RecentCommit[], by: 'ticket' | 'author', titles: Record<string, { title: string; status: string }>): Card[] {
  const groups = new Map<string, RecentCommit[]>()
  for (const c of commits) {
    const key = by === 'ticket' ? (c.ticket ?? '') : c.author
    groups.set(key, [...(groups.get(key) ?? []), c])
  }
  return [...groups].map(([key, list]) => {
    const files = new Map<string, { path: string; plus: number; minus: number }>()
    for (const c of list)
      for (const f of c.files) {
        const x = files.get(f.path) ?? { path: f.path, plus: 0, minus: 0 }
        x.plus += f.plus
        x.minus += f.minus
        files.set(f.path, x)
      }
    const authors = [...new Set(list.map((c) => c.author))]
    const t = key && by === 'ticket' ? titles[key] : undefined
    return {
      key: key || '-',
      ticket: by === 'ticket' ? key || null : null,
      title: by === 'ticket' ? (t?.title ?? (key ? list[0].subject.replace(/^[FBC]\d{3}\s*/, '') : 'Commits with no ticket id')) : `${list.length} ${list.length === 1 ? 'commit' : 'commits'}`,
      who: by === 'ticket' ? authors.join(', ') : key,
      when: list[0].date,
      status: t?.status ?? (by === 'ticket' && key ? 'Committed' : ''),
      files: [...files.values()].sort((a, b) => a.path.localeCompare(b.path)),
      from: `${list[list.length - 1].hash}^`,
      to: list[0].hash,
    }
  })
}

/** Uncommitted files as cards: by the ticket of the agent that wrote each one (or by the
 *  agent), with the files no agent session wrote last in "Not from a ticket". */
function workCards(files: ChangedFile[], by: 'ticket' | 'agent' | 'author') {
  const groups = new Map<string, { key: string; ticket: string | null; agents: string[]; when: string; files: ChangedFile[] }>()
  for (const f of files) {
    const w = f.by
    const key = !w ? 'none' : by === 'ticket' ? (w.ticket ?? `agent:${w.agent}`) : `agent:${w.agent}`
    const g = groups.get(key) ?? { key, ticket: w && by === 'ticket' ? w.ticket : null, agents: [], when: '', files: [] }
    g.files.push(f)
    if (w && !g.agents.includes(w.agent)) g.agents.push(w.agent)
    if (w && w.at > g.when) g.when = w.at
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => (a.key === 'none' ? 1 : b.key === 'none' ? -1 : b.when.localeCompare(a.when)))
}


const STATUS: Record<string, string> = { todo: 'To do', 'in-progress': 'In progress', 'in-review': 'In review', done: 'Done' }

export function ChangesView({ s }: { s: Session }): React.JSX.Element {
  const state = useStore((x) => x.states[s.id])
  const titles = useMemo(() => {
    const out: Record<string, { title: string; status: string }> = {}
    for (const t of state?.tickets ?? []) out[t.id] = { title: t.title, status: STATUS[t.status] ?? t.status }
    return out
  }, [state])
  const ch = s.changes
  const [more, setMore] = useState<Set<string>>(new Set())
  const cur = curDoc(s)?.path ?? null

  if (s.changesTab === 'history') return <HistoryView s={s} />
  const tab = (
    <div className="cv-head">
      <TabSwitch s={s} />
      <button
        className="iconbtn"
        title="Review before-and-after changes in Interrogator"
        aria-label="Review changes in Interrogator"
        onClick={() => void useStore.getState().reviewInPlannotator(s.id)}
      >
        <Ic name="annotate" size={14} />
      </button>
    </div>
  )
  if (!ch) return <div className="cv">{tab}<div className="cv-none">Reading git...</div></div>
  if (!ch.repository)
    return (
      <div className="cv">
        {tab}
        <div className="cv-none">
          <b>No git repository</b>This project is not in a Git repository, so there is no last commit to compare with.
        </div>
      </div>
    )
  const files = ch.files
  const left = files.filter((f) => !isReviewed(s, f.path))
  const unsaved = [...s.docs.values()].filter((d) => d.dirty)
  const groups = s.groupBy === 'agent' ? [] : cards(ch.commits ?? [], s.groupBy, titles)
  const open = (path: string, from: string, to: string, extra: Partial<{ title: string; ticket: string | null; author: string; date: string }> = {}): void =>
    void openFile(s, path, { mode: { kind: 'review', from, to, ...extra } })
  const fileRows = (key: string, list: { path: string; plus: number; minus: number; binary?: boolean; status?: 'M' | 'A' | 'D' }[], diff: (p: string) => void, review: boolean) => {
    const shown = more.has(key) || list.length <= 9 ? list : list.slice(0, 8)
    return (
      <>
        {shown.map((f) => {
          const rev = review && isReviewed(s, f.path)
          return (
            <div key={f.path} className={`cf${cur === f.path ? ' cur' : ''}${rev ? ' rev' : ''}`}>
              <button className="cf-open" title={`${f.path} · open the diff`} onClick={() => diff(f.path)}>
                {f.status && <Status code={f.status} />}
                <FileTag path={f.path} />
                <span className="n">{nameOf(f.path)}</span>
                <em>{dirOf(f.path)}</em>
                {f.binary ? <span className="stat" title="Binary file: git counts no lines">bin</span> : <Stat plus={f.plus} minus={f.minus} />}
              </button>
                <button
                  className="cf-rev"
                  title={`Open ${nameOf(f.path)} in Interrogator`}
                  aria-label={`Open ${nameOf(f.path)} in Interrogator`}
                  onClick={() => void useStore.getState().openInPlannotator(f.path, s.id)}
                >
                  <Ic name="annotate" size={12} />
                </button>
                {review && (
                <button
                  className="cf-rev"
                  aria-pressed={rev}
                  title={rev ? 'Reviewed. Click to undo.' : 'Mark reviewed'}
                  aria-label={rev ? `${nameOf(f.path)} is reviewed. Undo.` : `Mark ${nameOf(f.path)} reviewed`}
                  onClick={() => setReviewed(s, [f.path], !rev)}
                >
                  <Ic name="check" size={13} />
                </button>
              )}
            </div>
          )
        })}
        {shown.length < list.length && (
          <button className="cf-more" onClick={() => setMore(new Set(more).add(key))}>
            Show {list.length - shown.length} more files
          </button>
        )}
      </>
    )
  }
  const work = workCards(files, s.groupBy)
  const allRev = files.length > 0 && !left.length

  return (
    <div className="cv">
      {tab}
      <div className="cv-tools">
        <span className="cv-by" role="group" aria-label="Group changes by">
          {(['ticket', 'agent', 'author'] as const).map((b) => (
            <button
              key={b}
              aria-pressed={s.groupBy === b}
              title={b === 'ticket' ? 'Group by the ticket of each change' : b === 'agent' ? 'Group uncommitted changes by the agent that wrote them' : 'Group by the git author of each commit'}
              onClick={() => { s.groupBy = b; emit(s) }}
            >
              {b === 'ticket' ? 'By ticket' : b === 'agent' ? 'By agent' : 'By author'}
            </button>
          ))}
        </span>
      </div>
      <div className="cv-sum" aria-live="polite">
        {files.length ? `${files.length} changed ${files.length === 1 ? 'file' : 'files'} · ${left.length} not reviewed` : 'No uncommitted changes'}
      </div>
      <div className="cv-body scroll">
        {allRev && (
          <div className="cv-done">
            <Ic name="check" size={14} />
            All {files.length} files are reviewed
          </div>
        )}
        {unsaved.length > 0 && (
          <section className="tk-card" data-group="unsaved">
            <div className="tk-head">
              <div className="tk-top">
                <span className="ag a0">you</span>
                <span>Not saved yet</span>
                <span className="tk-st">in the editor only</span>
              </div>
            </div>
            {unsaved.map((d) => (
              <div key={d.path} className="cf">
                <button className="cf-open" title={d.path} onClick={() => void openFile(s, d.path, { mode: { kind: 'edit' } })}>
                  <span className="udot" />
                  <FileTag path={d.path} />
                  <span className="n">{d.name}</span>
                  <em>{dirOf(d.path)}</em>
                </button>
              </div>
            ))}
          </section>
        )}
        {work.map((g) => {
          const rev = g.files.every((f) => isReviewed(s, f.path))
          return (
            <section key={g.key} className="tk-card" data-group={g.key}>
              <div className="tk-head">
                <div className="tk-top">
                  {g.ticket && <span className="tk-id">{g.ticket}</span>}
                  {g.agents.length ? (
                    g.agents.map((a) => (
                      <span key={a} className="ag a1" title={a}>
                        {initials(a)}
                      </span>
                    ))
                  ) : (
                    <span className="ag a0">you</span>
                  )}
                  <span className="tk-who">{g.agents.length ? g.agents.join(', ') : 'Not from a ticket'}</span>
                  <span className="tk-st">{g.ticket ? (titles[g.ticket]?.status ?? 'Not committed') : `${g.files.length} ${g.files.length === 1 ? 'file' : 'files'}`}</span>
                </div>
                {g.ticket && <div className="tk-title">{titles[g.ticket]?.title ?? g.ticket}</div>}
                {!g.ticket && g.agents.length > 0 && <div className="tk-title">No ticket</div>}
                {!g.agents.length && <div className="tk-note">Your own edits, and edits made outside Harness.</div>}
                {g.agents.length > 0 && (
                  <div className="tk-meta">
                    <span>
                      {g.files.length} {g.files.length === 1 ? 'file' : 'files'} · {ago(g.when)}
                    </span>
                    <Stat plus={g.files.reduce((n, f) => n + f.plus, 0)} minus={g.files.reduce((n, f) => n + f.minus, 0)} />
                  </div>
                )}
                <div className="tk-act">
                  <button className="btn-flat" aria-pressed={rev} onClick={() => setReviewed(s, g.files.map((f) => f.path), !rev)}>
                    {rev ? 'All reviewed. Undo' : 'Mark all reviewed'}
                  </button>
                </div>
              </div>
              {fileRows(g.key, g.files, (p) => open(p, 'HEAD', 'disk'), true)}
            </section>
          )
        })}
        {!files.length && !unsaved.length && (
          <div className="cv-none">
            <div className="state-glyph">
              <Ic name="check" size={20} />
            </div>
            <b>No changes</b>The files match the last commit. Agent changes show here as soon as an agent saves a file.
          </div>
        )}
        {(groups.length > 0 || (s.groupBy === 'agent' && !!ch.commits?.length)) && (
          <div className="eyebrow cv-eyebrow">
            <span>{s.groupBy === 'author' ? 'Recent commits by author' : 'Recent commits'}</span>
            <span className="rule" />
          </div>
        )}
        {s.groupBy === 'agent' && !!ch.commits?.length && (
          <div className="tk-note cv-note">Git records the author of a commit, not the agent. Group by ticket or by author to see the recent commits.</div>
        )}
        {groups.map((g) => (
          <section key={g.key} className="tk-card" data-group={g.key}>
            <div className="tk-head">
              <div className="tk-top">
                {g.ticket ? <span className="tk-id">{g.ticket}</span> : null}
                <span className="ag a1">{(g.who[0] ?? '?').toUpperCase()}</span>
                <span className="tk-who">{g.who}</span>
                <span className="tk-st">{g.status}</span>
              </div>
              <div className="tk-title">{g.title}</div>
              <div className="tk-meta">
                <span>
                  {g.files.length} {g.files.length === 1 ? 'file' : 'files'} · {ago(g.when)}
                </span>
                <Stat plus={g.files.reduce((n, f) => n + f.plus, 0)} minus={g.files.reduce((n, f) => n + f.minus, 0)} />
              </div>
            </div>
            {fileRows(g.key, g.files, (p) => open(p, g.from, g.to, { title: g.title, ticket: g.ticket, author: g.who, date: g.when }), false)}
          </section>
        ))}
      </div>
    </div>
  )
}

function TabSwitch({ s }: { s: Session }): React.JSX.Element {
  return (
    <div className="seg" role="group" aria-label="What to show" style={{ flex: 1 }}>
      {(['changes', 'history'] as const).map((t) => (
        <button key={t} style={{ flex: 1, justifyContent: 'center' }} aria-pressed={s.changesTab === t} onClick={() => { s.changesTab = t; emit(s) }}>
          {t === 'changes' ? 'Changes' : 'File history'}
        </button>
      ))}
    </div>
  )
}

function CommitRow({ s, path, c, hit }: { s: Session; path: string; c: LineBlame; hit?: boolean }): React.JSX.Element {
  return (
    <button
      className={`hs${hit ? ' hit' : ''}`}
      data-sha={c.hash}
      onClick={() =>
        void openFile(s, path, { mode: { kind: 'review', from: `${c.hash}^`, to: c.hash, title: c.ticket ? bare(c.subject) : c.subject, ticket: c.ticket, author: c.author, date: c.date } })
      }
    >
      <span className="hs-top">
        {c.ticket && <span className="tk-id">{c.ticket}</span>}
        <span className="ag a1">{(c.author[0] ?? '?').toUpperCase()}</span>
        <span>{c.author}</span>
        <em>{ago(c.date)}</em>
      </span>
      <span className="hs-sub">{c.ticket ? bare(c.subject) : c.subject}</span>
      <span className="hs-meta">
        <span>{c.hash.slice(0, 7)}</span>
        <span>{c.ticket ? 'ticket' : 'no ticket'}</span>
      </span>
    </button>
  )
}

function HistoryView({ s }: { s: Session }): React.JSX.Element {
  const path = curDoc(s)?.path ?? null
  const [list, setList] = useState<LineBlame[] | null>(null)
  const head = s.changes?.head
  useEffect(() => {
    let live = true
    setList(null)
    if (!path) return
    void window.harness.git.fileHistory(s.id, path).then((r) => live && setList(r.ok ? r.data : []))
    return () => {
      live = false
    }
  }, [s.id, path, head])
  const status = s.changes?.files.find((f) => f.path === path)
  const lh = s.lineHistory && s.lineHistory.path === path ? s.lineHistory : null
  return (
    <div className="cv">
      <div className="cv-head">
        <TabSwitch s={s} />
      </div>
      <div className="cv-sum">
        {path && list ? `${list.length} ${list.length === 1 ? 'commit' : 'commits'}${status ? ' · changes not committed' : ''}` : ''}
      </div>
      <div className="cv-body scroll">
        {!path ? (
          <div className="cv-none">
            <b>No file open</b>Open a file to see its commits.
          </div>
        ) : (
          <>
            <div className="hs-file">
              <FileTag path={path} />
              <b>{nameOf(path)}</b>
            </div>
            {lh && (
              <section className="lh" aria-label={`History of line ${lh.line}`}>
                <div className="eyebrow">
                  <span>Line {lh.line} at the last commit</span>
                  <span className="rule" />
                  <button className="btn-flat" onClick={() => { s.lineHistory = null; emit(s) }}>Close</button>
                </div>
                {!lh.list ? (
                  <div className="cv-none">Reading git log -L...</div>
                ) : !lh.list.length ? (
                  <div className="cv-none">No commit changed this line.</div>
                ) : (
                  lh.list.map((c, i) => <CommitRow key={c.hash} s={s} path={path} c={c} hit={i === 0} />)
                )}
              </section>
            )}
            {lh && <div className="eyebrow"><span>All commits of the file</span><span className="rule" /></div>}
            {status && (
              <button className="hs" onClick={() => void openFile(s, path, { mode: { kind: 'review', from: 'HEAD', to: 'disk' } })}>
                <span className="hs-top">
                  {status.by?.ticket && <span className="tk-id">{status.by.ticket}</span>}
                  <span className={`ag ${status.by ? 'a1' : 'a0'}`}>{status.by ? initials(status.by.agent) : 'you'}</span>
                  <span>{status.by ? status.by.agent : 'Not from a ticket'}</span>
                  <em>{status.by ? ago(status.by.at) : 'not committed'}</em>
                </span>
                <span className="hs-sub">{status.by ? 'Changes not committed' : 'Your own edits, and edits made outside Harness'}</span>
                <span className="hs-meta">
                  <span>not committed</span>
                  <Stat plus={status.plus} minus={status.minus} />
                </span>
              </button>
            )}
            {list === null ? (
              <div className="cv-none">Reading git log...</div>
            ) : list.length ? (
              list.map((c) => <CommitRow key={c.hash} s={s} path={path} c={c} />)
            ) : (
              <div className="cv-none">This file has no commit yet.</div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
