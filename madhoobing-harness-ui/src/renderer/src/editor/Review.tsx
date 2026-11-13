// The diff tab: a file against HEAD, or one commit against its parent. Each change has a
// header, "Change N of M", and in the work tree a "Revert this change" that writes the HEAD
// lines back to disk. Unchanged runs fold. Only the rows on screen are drawn.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { highlightCode, classHighlighter } from '@lezer/highlight'
import { useWindow } from '../window'
import { diffLines, kindOf, lines, type Range } from './diff'
import { load } from './lang'
import { joinLines, shown } from '../../../shared/lines'
import {
  ago,
  emit,
  isReviewed,
  revertFile,
  revertHunk,
  savedLines,
  setMode,
  setReviewed,
  save_pref,
  unsavedBlocksRevert,
  type Doc,
  type Mode,
  type Session,
} from './model'
import { Ic, Stat, Status, initials } from './bits'
import { useStore } from '../store'

type Row =
  | { t: 'line'; kind: 'ctx' | 'add' | 'del'; an: number; bn: number }
  | { t: 'pair'; L: [number, 'ctx' | 'del'] | null; R: [number, 'ctx' | 'add'] | null }
  | { t: 'head'; i: number; h: Range }
  | { t: 'fold'; key: string; n: number }

const H = { line: 20, head: 40, fold: 34 }

const esc = (t: string): string => t.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))

/** Each line of `text` as html with the token classes of its grammar. */
async function paint(path: string, text: string): Promise<string[] | null> {
  const support = await load(path)
  if (!support || text.length > 2_000_000) return null
  const tree = support.language.parser.parse(text)
  const out: string[] = ['']
  highlightCode(
    text,
    tree,
    classHighlighter,
    (t, cls) => {
      out[out.length - 1] += cls ? `<i class="${cls}">${esc(t)}</i>` : esc(t)
    },
    () => out.push(''),
  )
  return out
}

export function Review({ s, group, doc, mode }: { s: Session; group: number; doc: Doc; mode: Extract<Mode, { kind: 'review' }> }): React.JSX.Element {
  const work = mode.to === 'disk'
  const [texts, setTexts] = useState<{ a: string[]; b: string[] } | null>(null)
  const [error, setError] = useState('')
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const [paintA, setPaintA] = useState<string[] | null>(null)
  const [paintB, setPaintB] = useState<string[] | null>(null)

  const saved = doc.saved
  useEffect(() => {
    let live = true
    setError('')
    if (work) {
      setTexts(doc.headKnown || doc.deleted ? { a: doc.head ?? [], b: savedLines(doc) } : null)
      if (!doc.headKnown && !doc.deleted)
        setError(doc.ignored ? 'Git ignores this file, so it has no last commit to compare with.' : 'This project is not in a Git repository, so the file has no last commit to compare with.')
      return
    }
    void Promise.all([window.harness.git.textAt(s.id, doc.path, mode.from), window.harness.git.textAt(s.id, doc.path, mode.to)]).then(([a, b]) => {
      if (!live) return
      if (!a.ok || !b.ok) return setError((!a.ok && a.error) || (!b.ok && b.error) || '')
      if (a.data.binary || b.data.binary) return setError('Binary file. A text diff is not available.')
      setTexts({ a: lines(a.data.text), b: lines(b.data.text) })
    })
    return () => {
      live = false
    }
  }, [s.id, doc, doc.head, doc.headKnown, saved, work, mode.from, mode.to])

  useEffect(() => {
    let live = true
    setPaintA(null)
    setPaintB(null)
    if (!texts) return
    void paint(doc.path, joinLines(texts.a)).then((p) => live && setPaintA(p))
    void paint(doc.path, joinLines(texts.b)).then((p) => live && setPaintB(p))
    return () => {
      live = false
    }
  }, [texts, doc.path])

  const hunks = useMemo(() => (texts ? diffLines(texts.a, texts.b) : []), [texts])
  // The class of the diff is not `split`: the app's own `.split i` rule draws each token of a
  // line as a 6px chip, and the tokens stack.
  const layout = s.layout

  const rows = useMemo<Row[]>(() => {
    if (!texts) return []
    const out: Row[] = []
    let ai = 0
    let bi = 0
    const ctx = (a: number, b: number): Row => (layout === 'inline' ? { t: 'line', kind: 'ctx', an: a, bn: b } : { t: 'pair', L: [a, 'ctx'], R: [b, 'ctx'] })
    const same = (to: number, first: boolean, last: boolean): void => {
      const n = to - bi
      if (n <= 0) return
      const key = `${ai}`
      const lead = first ? 0 : 3
      const tail = last ? 0 : 3
      if (n <= lead + tail + 2 || opened.has(key)) for (let k = 0; k < n; k++) out.push(ctx(ai + k, bi + k))
      else {
        for (let k = 0; k < lead; k++) out.push(ctx(ai + k, bi + k))
        out.push({ t: 'fold', key, n: n - lead - tail })
        for (let k = n - tail; k < n; k++) out.push(ctx(ai + k, bi + k))
      }
      ai += n
      bi += n
    }
    hunks.forEach((h, i) => {
      same(h.b0, i === 0, false)
      out.push({ t: 'head', i, h })
      if (layout === 'inline') {
        for (let q = h.a0; q < h.a1; q++) out.push({ t: 'line', kind: 'del', an: q, bn: -1 })
        for (let q = h.b0; q < h.b1; q++) out.push({ t: 'line', kind: 'add', an: -1, bn: q })
      } else
        for (let q = 0; q < Math.max(h.a1 - h.a0, h.b1 - h.b0); q++)
          out.push({ t: 'pair', L: h.a0 + q < h.a1 ? [h.a0 + q, 'del'] : null, R: h.b0 + q < h.b1 ? [h.b0 + q, 'add'] : null })
      ai = h.a1
      bi = h.b1
    })
    same(texts.b.length, false, true)
    return out
  }, [texts, hunks, opened, layout])

  const count = useCallback(() => rows.length, [rows])
  const height = useCallback((i: number) => H[rows[i].t === 'pair' ? 'line' : rows[i].t], [rows])
  const { ref, win } = useWindow(count, height, 20)

  const a = texts?.a ?? []
  const b = texts?.b ?? []
  const cell = (side: 'a' | 'b', n: number): string => {
    const p = side === 'a' ? paintA : paintB
    const t = side === 'a' ? a[n] : b[n]
    return (p && p[n] !== undefined ? p[n] : esc(shown(t ?? ''))) || ' '
  }
  const status = s.changes?.files.find((f) => f.path === doc.path)
  const ticketTitle = useStore((x) => x.states[s.id]?.tickets.find((t) => t.id === status?.by?.ticket)?.title)
  const reviewed = isReviewed(s, doc.path)

  return (
    <>
      <div className="cbar">
        <div className="who">
          {work ? (
            <>
              {status && <Status code={status.status} />}
              {status ? (
                <>
                  {status.by ? (
                    <>
                      <span className="ag a1">{initials(status.by.agent)}</span>
                      <b>{status.by.agent}</b>
                      <span>{status.status === 'A' ? 'created' : status.status === 'D' ? 'deleted' : 'changed'} this file{status.by.ticket ? ' for' : ''}</span>
                      {status.by.ticket && (
                        <span className="tk-id">
                          <i>{status.by.ticket}</i>
                          {ticketTitle && <span>{ticketTitle}</span>}
                        </span>
                      )}
                      <span className="when">{ago(status.by.at)}</span>
                    </>
                  ) : (
                    <>
                      <span className="ag a0">you</span>
                      <span>Not from a ticket: your own edits, or edits made outside Harness.</span>
                    </>
                  )}
                  <Stat plus={status.plus} minus={status.minus} />
                </>
              ) : (
                <span>No changes since the last commit.</span>
              )}
              {doc.dirty && <span className="when">· your unsaved edits are not in this diff</span>}
            </>
          ) : (
            <>
              {mode.ticket && (
                <span className="tk-id">
                  <i>{mode.ticket}</i>
                </span>
              )}
              <b>{mode.author}</b>
              <span className="cbar-sub">{mode.title}</span>
              {mode.date && <span className="when">{ago(mode.date)}</span>}
              <code className="when">{mode.to.slice(0, 7)}</code>
            </>
          )}
        </div>
        <div className="acts">
          <div className="seg" role="group" aria-label="Diff layout">
            {(['inline', 'split'] as const).map((l) => (
              <button
                key={l}
                aria-pressed={layout === l}
                onClick={() => {
                  s.layout = l
                  save_pref('editor.layout', l)
                  emit(s)
                }}
              >
                {l === 'inline' ? 'Inline' : 'Side by side'}
              </button>
            ))}
          </div>
          {!doc.deleted && doc.text && (
            <button className="btn btn-sm" onClick={() => setMode(s, group, doc.path, { kind: 'edit' })}>
              Edit file
            </button>
          )}
          {work && status && (
            <>
              <RevertFile s={s} doc={doc} status={status.status} />
              <button
                className="btn btn-sm"
                aria-pressed={reviewed}
                onClick={() => setReviewed(s, [doc.path], !reviewed)}
              >
                <Ic name="check" size={12} />
                {reviewed ? 'Reviewed' : 'Mark reviewed'}
              </button>
            </>
          )}
        </div>
      </div>
      <div className="g-main">
        {error ? (
          <div className="rv-none">{error}</div>
        ) : !texts ? (
          <div className="rv-none">Reading the diff...</div>
        ) : !hunks.length ? (
          <div className="rv-none">{doc.dirty ? 'Only unsaved edits here. Save the file to see them as a change.' : 'No changes. This file matches the last commit.'}</div>
        ) : (
          <div className={`rv scroll ${layout === 'split' ? 'rv-sbs' : 'rv-inline'}`} ref={ref} tabIndex={-1} aria-label={`Changes in ${doc.name}`}>
            <div style={{ height: win.top }} />
            {rows.slice(win.start, win.end).map((r, k) => {
              const key = win.start + k
              if (r.t === 'fold')
                return (
                  <button key={key} className="dfold" onClick={() => setOpened(new Set(opened).add(r.key))}>
                    <Ic name="more" size={13} />
                    {r.n.toLocaleString()} unchanged lines
                  </button>
                )
              if (r.t === 'head') {
                const kd = kindOf(r.h)
                const na = r.h.a1 - r.h.a0
                const nb = r.h.b1 - r.h.b0
                return (
                  <div key={key} className="dh">
                    <b>
                      Change {r.i + 1} of {hunks.length}
                    </b>
                    <em>
                      {kd === 'del'
                        ? `${na} ${na === 1 ? 'line' : 'lines'} removed`
                        : `${kd === 'add' ? 'added' : 'changed'} · ${nb > 1 ? `lines ${r.h.b0 + 1}–${r.h.b1}` : `line ${r.h.b0 + 1}`}`}
                    </em>
                    <div className="acts">
                      {work && !doc.deleted && (
                        <button
                          className="btn btn-sm btn-rev"
                          title="Put the lines of the last commit back"
                          onClick={() => void revertHunk(s, doc.path, r.h)}
                        >
                          <Ic name="undo" size={12} />
                          Revert this change
                        </button>
                      )}
                    </div>
                  </div>
                )
              }
              if (r.t === 'line')
                return (
                  <div key={key} className={`dl ${r.kind}`}>
                    <span className="dn">{r.an >= 0 ? r.an + 1 : ''}</span>
                    <span className="dn">{r.bn >= 0 ? r.bn + 1 : ''}</span>
                    <span className="ds">{r.kind === 'add' ? '+' : r.kind === 'del' ? '−' : ''}</span>
                    <span className="dt" dangerouslySetInnerHTML={{ __html: r.kind === 'del' ? cell('a', r.an) : cell('b', r.bn) }} />
                  </div>
                )
              return (
                <div key={key} className="dl2">
                  {r.L ? (
                    <div className={`half ${r.L[1]}`}>
                      <span className="dn">{r.L[0] + 1}</span>
                      <span className="ds">{r.L[1] === 'del' ? '−' : ''}</span>
                      <span className="dt" dangerouslySetInnerHTML={{ __html: cell('a', r.L[0]) }} />
                    </div>
                  ) : (
                    <div className="half nil" />
                  )}
                  {r.R ? (
                    <div className={`half ${r.R[1]}`}>
                      <span className="dn">{r.R[0] + 1}</span>
                      <span className="ds">{r.R[1] === 'add' ? '+' : ''}</span>
                      <span className="dt" dangerouslySetInnerHTML={{ __html: cell('b', r.R[0]) }} />
                    </div>
                  ) : (
                    <div className="half nil" />
                  )}
                </div>
              )
            })}
            <div style={{ height: win.bottom }} />
          </div>
        )}
      </div>
    </>
  )
}

/** Revert, delete or restore the whole file, after a question. */
function RevertFile({ s, doc, status }: { s: Session; doc: Doc; status: 'M' | 'A' | 'D' }): React.JSX.Element {
  const [ask, setAsk] = useState(false)
  const label = status === 'A' ? 'Delete file' : status === 'D' ? 'Restore file' : 'Revert file'
  return (
    <>
      <button className="btn btn-sm btn-rev" onClick={() => !unsavedBlocksRevert(s, doc.path) && setAsk(true)}>
        {label}
      </button>
      {ask && (
        <div className="ov" role="dialog" aria-modal="true" aria-label={label} onKeyDown={(e) => e.key === 'Escape' && setAsk(false)}>
          <div className="dlg">
            <h3>{status === 'A' ? `Delete ${doc.name}?` : status === 'D' ? `Restore ${doc.name}?` : `Revert all changes in ${doc.name}?`}</h3>
            <p>
              {status === 'A'
                ? 'The file is new. Reverting it deletes it from disk.'
                : status === 'D'
                  ? 'The file comes back as it was at the last commit.'
                  : 'The file goes back to the last commit. The changes in this file are lost.'}
            </p>
            <div className="dlg-acts">
              <button
                className="btn btn-primary"
                autoFocus
                onClick={() => {
                  setAsk(false)
                  void revertFile(s, doc.path)
                }}
              >
                {label}
              </button>
              <button className="btn" onClick={() => setAsk(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

