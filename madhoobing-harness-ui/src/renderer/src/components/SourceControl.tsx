import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Project } from '@shared/types'
import type { GitChange, GitStatus } from '@shared/git'
import { Icon } from '../icons'
import { useWindow } from '../window'
import { useStore } from '../store'

interface Selection { path: string; staged: boolean }
type Row = { heading: string; paths: string[]; staged: boolean } | { change: GitChange; staged: boolean }

export function SourceControl({ project, onClose }: { project: Project; onClose: () => void }): React.JSX.Element {
  const [status, setStatus] = useState<GitStatus | null>(null)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [reviewedToken, setReviewedToken] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('')
  const [selection, setSelection] = useState<Selection | null>(null)
  const [diff, setDiff] = useState<{ text: string; binary: boolean; truncated: boolean } | null>(null)
  const [diffError, setDiffError] = useState('')
  const [message, setMessage] = useState(() => localStorage.getItem(`gitMessage:${project.id}`) || '')
  const live = useRef(true)
  const reading = useRef(false)
  const mutating = useRef(false)

  const refresh = useCallback(async () => {
    if (reading.current || mutating.current) return
    reading.current = true
    try {
      const res = await window.harness.git.status(project.id)
      if (!live.current) return
      if (!res.ok) setLoadError(res.error)
      else {
        setStatus(old => JSON.stringify(old) === JSON.stringify(res.data) ? old : res.data)
        setReviewedToken(old => old ?? res.data.indexToken)
        setLoadError(''); setRefreshVersion(n => n + 1)
      }
    } finally { reading.current = false }
  }, [project.id])

  useEffect(() => { setDiff(null); setDiffError('') }, [selection])
  useEffect(() => {
    live.current = true
    void refresh()
    const timer = setInterval(() => { if (!document.hidden) void refresh() }, 3000)
    return () => { live.current = false; clearInterval(timer) }
  }, [refresh])

  useEffect(() => { localStorage.setItem(`gitMessage:${project.id}`, message) }, [project.id, message])

  const staged = useMemo(() => (status?.changes || []).filter(c => c.index !== ' ' && c.index !== '?' && c.index !== '!'), [status])
  const changed = useMemo(() => (status?.changes || []).filter(c => c.worktree !== ' ' && c.worktree !== '!'), [status])
  const needsReview = !!staged.length && reviewedToken !== status?.indexToken
  const rows = useMemo<Row[]>(() => {
    const match = (c: GitChange) => c.path.toLowerCase().includes(filter.toLowerCase())
    const result: Row[] = []
    for (const [heading, files, isStaged] of [['Staged changes', staged, true], ['Changes', changed, false]] as const) {
      const visible = files.filter(match)
      result.push({ heading, paths: visible.map(c => c.path), staged: isStaged })
      result.push(...visible.map(change => ({ change, staged: isStaged })))
    }
    return result
  }, [staged, changed, filter])
  const count = useCallback(() => rows.length, [rows])
  const height = useCallback(() => 30, [])
  const { ref, win } = useWindow(count, height)

  useEffect(() => {
    if (!selection) { setDiff(null); setDiffError(''); return }
    let current = true
    void window.harness.git.diff(project.id, selection.path, selection.staged).then(res => {
      if (!current) return
      if (res.ok) { setDiff(res.data); setDiffError('') }
      else setDiffError(res.error)
    })
    return () => { current = false }
  }, [project.id, selection, refreshVersion])

  const act = async (work: () => Promise<{ ok: boolean; error?: string }>, success: string, committed = false) => {
    if (mutating.current) return
    mutating.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const res = await work()
      if (!live.current) return
      if (!res.ok) setError(res.error || 'Git could not complete this action.')
      else { setNotice(success); if (committed) { setMessage(''); setSelection(null) } }
    } finally {
      mutating.current = false
      if (live.current) { setBusy(false); await refresh() }
    }
  }
  const changeIndex = (paths: string[], unstage: boolean) => void act(
    () => unstage ? window.harness.git.unstage(project.id, paths) : window.harness.git.stage(project.id, paths),
    `${paths.length} ${paths.length === 1 ? 'file' : 'files'} ${unstage ? 'unstaged' : 'staged'}.`,
  )

  return (
    <aside className="source-control" aria-label="Source Control" aria-busy={busy}>
      <header className="sc-head">
        <Icon name="branch" size={15} /><strong>Source Control</strong>
        <span className="spacer" />
        <button className="btn-flat" title="Review before-and-after changes in Interrogator" onClick={() => void useStore.getState().reviewInPlannotator(project.id)}>Plannotator</button>
        <button className="iconbtn" title="Refresh Source Control" aria-label="Refresh Source Control" disabled={busy} onClick={() => void refresh()}><Icon name="reload" /></button>
        <button className="iconbtn" title="Hide Source Control" aria-label="Hide Source Control" onClick={onClose}><Icon name="x" /></button>
      </header>
      {(error || loadError) && <p className="sc-error" role="alert">{error || loadError}</p>}
      {notice && <p className="sc-notice" role="status">{notice}</p>}
      {!status ? <p className="sc-empty">{loadError ? 'Use Refresh to try again.' : 'Reading repository...'}</p> : !status.repository ?
        <p className="sc-empty">This project is not in a Git repository.</p> : <>
        <div className="sc-repo" title={status.root}><Icon name="branch" size={13} /><strong>{status.branch || 'Detached HEAD'}</strong><span className="sc-count">{status.changes.length}</span></div>
        <div className="sc-root" title={status.root}>{status.root}</div>
        <form className="sc-commit" onSubmit={e => {
          e.preventDefault()
          if (status && staged.length && message.trim() && !needsReview && reviewedToken) void act(() => window.harness.git.commit(project.id, message, reviewedToken), 'Commit created.', true)
        }}>
          <textarea aria-label="Commit message" placeholder={`Message for ${status.branch || 'this commit'}`} value={message} onChange={e => setMessage(e.target.value)} rows={2} disabled={busy} />
          {needsReview && <div className="sc-review" role="status"><span>Staged changes updated. Review them before committing.</span><button type="button" className="btn btn-sm" disabled={busy} onClick={() => { setFilter(''); setSelection({path:staged[0].path,staged:true}); setReviewedToken(status.indexToken) }}>Review staged changes</button></div>}
          <button className="btn btn-primary" type="submit" disabled={busy || needsReview || !staged.length || !message.trim() || status.changes.some(c => c.conflict)}><Icon name="check" size={14} />{busy ? 'Working...' : `Commit staged (${staged.length})`}</button>
          <span className="sc-hint">Repository commit hooks run normally and can update files.</span>
        </form>
        <label className="sc-filter"><Icon name="search" size={13} /><input aria-label="Filter changed files" placeholder="Filter files" value={filter} onChange={e => setFilter(e.target.value)} /></label>
        <div className="sc-files scroll" ref={ref}>
          {!status.changes.length && <p className="sc-empty">Working tree clean.</p>}
          {status.changes.length > 0 && <>
            <div style={{ height: win.top }} />
            {rows.slice(win.start, win.end).map(row => 'heading' in row ?
              <div className="sc-section" key={row.heading}><strong>{row.heading}</strong><span className="sc-count">{row.paths.length}</span><span className="spacer" /><button className="btn-flat" disabled={busy || !row.paths.length} onClick={() => changeIndex(row.paths, row.staged)}>{row.staged ? 'Unstage all' : 'Stage all'}</button></div> :
              <div className="sc-file" key={`${row.staged}:${row.change.path}`} data-selected={selection?.path === row.change.path && selection.staged === row.staged || undefined}>
                <button className="sc-file-open" title={row.change.originalPath ? `${row.change.originalPath} → ${row.change.path}` : row.change.path} onClick={() => setSelection({ path: row.change.path, staged: row.staged })}>
                  <Icon name="file" size={13} /><span>{row.change.path}</span><b data-code={row.change.conflict ? '!' : row.staged ? row.change.index : row.change.worktree}>{row.change.conflict ? '!' : row.staged ? row.change.index : row.change.worktree}</b>
                </button>
                <button className="sc-index" disabled={busy} aria-label={`${row.staged ? 'Unstage' : 'Stage'} ${row.change.path}`} title={row.staged ? 'Unstage file' : 'Stage file'} onClick={() => changeIndex([row.change.path], row.staged)}>{row.staged ? '−' : '+'}</button>
              </div>,
            )}
            <div style={{ height: win.bottom }} />
          </>}
        </div>
        {selection && <section className="sc-diff" aria-label="File diff">
          <div className="sc-section"><strong title={selection.path}>{selection.path}</strong><span className="sc-hint">{selection.staged ? 'Staged' : 'Working tree'}</span><button className="btn-flat" title="Open this file in Interrogator" onClick={() => void useStore.getState().openInPlannotator(selection.path, project.id)}>Plannotator</button><button className="btn-flat" title="Open this file in the Files editor, at its first change" onClick={() => void useStore.getState().openFile(selection.path, project.id, firstLine(diff?.text))}>Open in the editor</button><button className="iconbtn" aria-label="Close diff" onClick={() => setSelection(null)}><Icon name="x" size={12} /></button></div>
          {diffError ? <p className="sc-error" role="alert">{diffError}</p> : !diff ? <p className="sc-empty">Reading diff...</p> : diff.binary ? <p className="sc-empty">Binary file. A text diff is not available.</p> : <DiffText text={diff.text || 'No text changes.'} />}
          {diff?.truncated && <p className="sc-hint sc-limit">Preview limit reached. Use your editor to review the full diff.</p>}
        </section>}
        <details className="sc-outgoing" open>
          <summary>Outgoing commits <span className="sc-count">{status.upstream ? status.ahead : '—'}</span></summary>
          {!status.upstream ? <p className="sc-empty">No upstream branch is configured.</p> : <>
            <p className="sc-hint">{status.upstream} · {status.ahead} ahead · {status.behind} behind</p>
            <div className="sc-history scroll">{status.outgoing.map(c => <div className="sc-commit-row" key={c.hash} title={`${c.hash}\n${c.author}\n${c.date}`}><span className="sc-node" /><span>{c.subject}</span><code>{c.hash.slice(0, 7)}</code></div>)}</div>
            {!status.ahead && <p className="sc-empty">No outgoing commits.</p>}
            {status.ahead > status.outgoing.length && <p className="sc-hint">Showing the latest {status.outgoing.length} commits.</p>}
          </>}
        </details>
      </>}
    </aside>
  )
}

/** The line of the first change in a diff: the first added or removed line of its first
 *  hunk (`@@ -a,b +c,d @@`), counted in the new text. Undefined when there is no hunk. */
function firstLine(text: string | undefined): number | undefined {
  let n = 0
  for (const l of text?.split('\n') ?? []) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l)
    if (hunk) n = Number(hunk[1])
    else if (n && (l.startsWith('+') || l.startsWith('-'))) return Math.max(1, n)
    else if (n && l.startsWith(' ')) n++
  }
  return undefined
}

function DiffText({ text }: { text: string }): React.JSX.Element {
  const lines = useMemo(() => text.split('\n'), [text])
  const count = useCallback(() => lines.length, [lines])
  const height = useCallback(() => 19, [])
  const { ref, win } = useWindow(count, height)
  return <div className="sc-diff-lines scroll" ref={ref}><div style={{ height: win.top }} />{lines.slice(win.start, win.end).map((line, i) => <div className="sc-diff-line" key={win.start + i} data-kind={line.startsWith('+') ? 'add' : line.startsWith('-') ? 'remove' : line.startsWith('@@') ? 'hunk' : undefined}>{line || ' '}</div>)}<div style={{ height: win.bottom }} /></div>
}
