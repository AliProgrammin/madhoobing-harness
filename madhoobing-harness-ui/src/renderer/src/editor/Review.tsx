// The change of one file, on the right of the Changes tab: a file against the last commit, or as one
// commit left it. One bar names the file and goes to the next change, and on to the next file.
// Each change has "Undo this change", which puts the lines of the last commit back on disk.
// Unchanged lines fold. Only the rows on screen are drawn. A long line runs on, and one bar moves
// all lines sideways, both columns together; Wrap breaks it instead.
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { highlightCode, classHighlighter } from '@lezer/highlight'
import { useStore } from '../store'
import { useWindow } from '../window'
import { diffLines, lines, type Range } from './diff'
import { load } from './lang'
import { joinLines, shown } from '../../../shared/lines'
import {
  ago,
  emit,
  isReviewed,
  revertFile,
  revertHunk,
  save,
  savedLines,
  save_pref,
  showHistory,
  unsaved,
  type Doc,
  type Look,
  type Session,
} from './model'
import { Ic, Notice, Stat } from './bits'
import { Menu, SEPARATOR, type Item } from './Menu'

type Row =
  | { t: 'line'; kind: 'ctx' | 'add' | 'del'; an: number; bn: number }
  | { t: 'pair'; L: [number, 'ctx' | 'del'] | null; R: [number, 'ctx' | 'add'] | null }
  | { t: 'head'; i: number; h: Range }
  | { t: 'fold'; key: string; n: number }

const H = { line: 20, head: 40, fold: 34 }
/** Two columns need this width. In a narrower panel the change shows in one column. */
const TWO = 460
/** The pixels of a row that are not its text: the line numbers, the sign, the padding and room
 *  for the vertical scroll bar. */
const EDGE = { inline: 132, split: 91 }

/** How many characters wide a line is: a tab goes to the next stop, a wide letter counts as 2. */
export function columns(line: string): number {
  let n = 0
  for (const c of shown(line)) n += c === '\t' ? 4 - (n % 4) : c >= '\u1100' ? 2 : 1
  return n
}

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

/** The lines of a file on disk and at the last commit, or null while Git cannot compare them. */
const own = (doc: Doc | null): { a: string[]; b: string[] } | null => (doc && doc.text && (doc.headKnown || doc.deleted) ? { a: doc.head ?? [], b: savedLines(doc) } : null)

export interface Steps {
  step: (by: 1 | -1) => void
}

/** `doc` is the file on disk, or null for a commit. `onFile` goes to the file after or before. */
export function Review({
  s,
  look,
  doc,
  steps,
  onFile,
  onSeen,
}: {
  s: Session
  look: Look
  doc: Doc | null
  steps: React.Ref<Steps>
  onFile: (by: 1 | -1) => void
  onSeen: () => void
}): React.JSX.Element {
  const work = look.to === 'disk'
  const { path } = look
  const name = path.split('/').pop() ?? path
  const [texts, setTexts] = useState(() => (work ? own(doc) : null))
  const [error, setError] = useState('')
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const [paintA, setPaintA] = useState<string[] | null>(null)
  const [paintB, setPaintB] = useState<string[] | null>(null)
  const [at, setAt] = useState(0)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const [ask, setAsk] = useState(false)

  const saved = doc?.saved
  useEffect(() => {
    let live = true
    setError('')
    if (work) {
      setTexts(own(doc))
      if (!doc) return
      if (!doc.text) setError('This file is not text. Open it in Files to see it.')
      else if (!doc.headKnown && !doc.deleted) setError(doc.ignored ? 'Git ignores this file, so there is no old text.' : 'This project is not in Git yet, so there is no old text.')
      return
    }
    void Promise.all([window.harness.git.textAt(s.id, path, look.from), window.harness.git.textAt(s.id, path, look.to)]).then(([a, b]) => {
      if (!live) return
      if (!a.ok || !b.ok) return setError((!a.ok && a.error) || (!b.ok && b.error) || '')
      if (a.data.binary || b.data.binary) return setError('This file is not text, so Harness cannot show what changed in it.')
      setTexts({ a: lines(a.data.text), b: lines(b.data.text) })
    })
    return () => {
      live = false
    }
  }, [s.id, path, doc, doc?.head, doc?.headKnown, doc?.deleted, saved, work, look.from, look.to])

  useEffect(() => {
    let live = true
    setPaintA(null)
    setPaintB(null)
    if (!texts) return
    void paint(path, joinLines(texts.a)).then((p) => live && setPaintA(p))
    void paint(path, joinLines(texts.b)).then((p) => live && setPaintB(p))
    return () => {
      live = false
    }
  }, [texts, path])

  const hunks = useMemo(() => (texts ? diffLines(texts.a, texts.b) : []), [texts])
  // The class of the diff is not `split`: the app's own `.split i` rule draws each token of a
  // line as a 6px chip, and the tokens stack.
  const main = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, ch: 7.5 })
  useLayoutEffect(() => {
    const el = main.current!
    const read = (): void => setSize({ width: el.clientWidth, ch: probe.current!.getBoundingClientRect().width / 10 || 7.5 })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const narrow = size.width > 0 && size.width < TWO
  const layout = narrow ? 'inline' : s.layout
  const wrap = s.wrap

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
  const room = Math.max(8, Math.floor(((layout === 'split' ? size.width / 2 : size.width) - EDGE[layout]) / size.ch))
  const height = useCallback(
    (i: number) => {
      const r = rows[i]
      if (r.t === 'head' || r.t === 'fold') return H[r.t]
      if (!wrap || !texts) return H.line
      const tall = (line: string | undefined): number => Math.max(1, Math.ceil(columns(line ?? '') / room))
      const n = r.t === 'line' ? tall(r.kind === 'del' ? texts.a[r.an] : texts.b[r.bn]) : Math.max(r.L ? tall(texts.a[r.L[0]]) : 1, r.R ? tall(texts.b[r.R[0]]) : 1)
      return n * H.line
    },
    [rows, wrap, texts, room],
  )
  const { ref, win } = useWindow(count, height, 20)

  // The longest line sets how far the bar goes. A swipe, Shift and the wheel, or the arrow keys
  // move the bar, and the bar moves the text.
  const longest = useMemo(() => (texts ? [...texts.a, ...texts.b].reduce((n, l) => Math.max(n, columns(l)), 0) : 0), [texts])
  const slide = useCallback(() => ref.current?.style.setProperty('--sx', `${-(bar.current?.scrollLeft ?? 0)}px`), [ref])
  useLayoutEffect(() => {
    slide()
  })
  useEffect(() => {
    const el = main.current!
    const wheel = (e: WheelEvent): void => {
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
      if (!bar.current || !dx || (!e.shiftKey && Math.abs(dx) <= Math.abs(e.deltaY))) return
      e.preventDefault()
      bar.current.scrollLeft += dx
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  // The changes, by the row of their head. F7 goes to the next one, and past the last one on to
  // the next file. When the user scrolls, the first change in view becomes the current one.
  const tops = useMemo(() => {
    let y = 0
    const out: number[] = []
    rows.forEach((r, i) => {
      if (r.t === 'head') out.push(y)
      y += height(i)
    })
    return out
  }, [rows, height])
  const now = Math.min(at, Math.max(0, hunks.length - 1))
  const go = (i: number): void => {
    setAt(i)
    const el = ref.current
    if (el) el.scrollTop = Math.max(0, tops[i] - 3 * H.line)
  }
  useImperativeHandle(steps, () => ({ step: (by) => (hunks[now + by] ? go(now + by) : onFile(by)) }))
  const started = useRef(false)
  useLayoutEffect(() => {
    if (started.current || !hunks.length) return
    started.current = true
    if (look.at === 'last') go(hunks.length - 1)
  }, [hunks])
  const scrolled = (): void => {
    const el = ref.current
    if (!el || !tops.length) return
    const seen = (y: number): boolean => y >= el.scrollTop - H.head && y < el.scrollTop + el.clientHeight - H.head
    if (seen(tops[now])) return
    const first = tops.findIndex(seen)
    if (first >= 0) setAt(first)
  }

  const a = texts?.a ?? []
  const b = texts?.b ?? []
  const cell = (side: 'a' | 'b', n: number): string => {
    const p = side === 'a' ? paintA : paintB
    const t = side === 'a' ? a[n] : b[n]
    return (p && p[n] !== undefined ? p[n] : esc(shown(t ?? ''))) || ' '
  }
  const file = work ? s.changes?.files.find((f) => f.path === path) : undefined
  const task = useStore((x) => x.states[s.id]?.work.find((w) => w.id === file?.by?.task)?.title)
  const seen = work && isReviewed(s, path)
  const plus = file?.plus ?? hunks.reduce((n, h) => n + h.b1 - h.b0, 0)
  const minus = file?.minus ?? hunks.reduce((n, h) => n + h.a1 - h.a0, 0)
  const line = hunks[now] ? hunks[now].b0 + 1 : undefined

  const items: Item[] = [
    { label: 'Edit this file', off: work ? !doc || doc.deleted : false, run: () => useStore.getState().set('pendingFile', { path, line: work && doc?.text ? line : undefined }) },
    {
      label: wrap ? 'Do not wrap long lines' : 'Wrap long lines',
      run: () => {
        s.wrap = !s.wrap
        save_pref('editor.wrap', s.wrap)
        emit(s)
      },
    },
    { label: 'History of this file', run: () => showHistory(s, path) },
    { label: 'Comment in Interrogator', off: !work || !!doc?.deleted, run: () => void useStore.getState().openInInterrogator(path, s.id) },
    ...(file ? [SEPARATOR, { label: UNDO[file.status], danger: true, run: () => !unsaved(s, (p) => p === path) && setAsk(true) }] : []),
  ]
  const who = file?.by ? `${file.by.tool}, for you${task ? ` - ${task}` : ''} - ${ago(file.by.at)}` : file ? 'You, or another program' : undefined

  return (
    <>
      <div className="cg-bar">
        <button
          className="iconbtn"
          aria-pressed={s.list}
          aria-label={s.list ? 'Hide the list' : 'Show the list'}
          title={`${s.list ? 'Hide' : 'Show'} the list (${MOD()}+B)`}
          onClick={() => toggleList(s)}
        >
          <Ic name="side" size={14} />
        </button>
        <b className="nm" title={path}>{name}</b>
        <span className="dr" title={path}>{path.split('/').slice(0, -1).join('/')}</span>
        {!file?.binary && <Stat plus={plus} minus={minus} />}
        {file?.by?.live && <span className="live" title={`${file.by.tool} works on this file now`} />}
        <span className="sp" />
        {hunks.length > 0 && <span className="cnt" aria-live="polite">Change {now + 1} of {hunks.length}</span>}
        <button className="iconbtn" aria-label="Previous change" title="Previous change (Shift+F7)" onClick={() => (hunks[now - 1] ? go(now - 1) : onFile(-1))}>
          <Ic name="up" size={14} />
        </button>
        <button className="iconbtn" aria-label="Next change" title="Next change (F7)" onClick={() => (hunks[now + 1] ? go(now + 1) : onFile(1))}>
          <Ic name="down" size={14} />
        </button>
        <span className="cg-two" role="group" aria-label="Columns">
          {(['inline', 'split'] as const).map((l) => (
            <button
              key={l}
              aria-pressed={layout === l}
              disabled={l === 'split' && narrow}
              aria-label={l === 'inline' ? 'One column' : 'Two columns'}
              title={l === 'inline' ? 'One column' : narrow ? 'Make this part wider to see two columns' : 'Two columns: old and new'}
              onClick={() => setColumns(s, l)}
            >
              <Ic name={l === 'inline' ? 'one' : 'split'} size={14} />
            </button>
          ))}
        </span>
        {file && (
          <button className="btn btn-sm" aria-pressed={seen} title="A mark for you. It stops nothing." onClick={onSeen}>
            {seen ? 'Seen' : 'Mark as seen'}
          </button>
        )}
        <button className="iconbtn" aria-label="More for this file" title="More" aria-haspopup="menu" aria-expanded={!!menu} onClick={(e) => setMenu(menu ? null : e.currentTarget)}>
          <Ic name="more" size={14} />
        </button>
      </div>
      {!work && (
        <div className="cg-of">
          <Ic name="branch" size={12} />
          <b title={look.title}>{look.title}</b>
          <span>{[look.author, look.date && ago(look.date)].filter(Boolean).join(' - ')}</span>
          <button className="btn-flat" onClick={() => { s.look = null; s.listed = 'changes'; emit(s) }}>Back to your changes</button>
        </div>
      )}
      {doc?.dirty && (
        <div className="cg-of">
          <Ic name="warn" size={12} />
          <span>Your last text in this file is not saved, so it is not in this change.</span>
          <button className="btn-flat" onClick={() => void save(s, path)}>Save it</button>
        </div>
      )}
      {doc?.notice && <Notice notice={doc.notice} />}
      <div className="g-main" ref={main}>
        <span className="rv-probe" aria-hidden="true" ref={probe}>0000000000</span>
        {error ? (
          <div className="rv-none">
            {error}
            {work && !doc?.deleted && (
              <p>
                <button className="btn btn-sm" onClick={() => useStore.getState().set('pendingFile', { path })}>Open in Files</button>
              </p>
            )}
          </div>
        ) : !texts ? (
          <div className="rv-none" role="status">Loading</div>
        ) : !hunks.length ? (
          <div className="rv-none">
            <b>{name} has no change</b>
            {file ? 'Only its line ends or its rights are different.' : 'It is the same as in the last commit.'}
          </div>
        ) : (
          <div
            className={`rv scroll ${layout === 'split' ? 'rv-sbs' : 'rv-inline'}${wrap ? ' rv-wrap' : ''}`}
            ref={ref}
            tabIndex={-1}
            aria-label={`Changes in ${name}`}
            onScroll={scrolled}
            onKeyDown={(e) => {
              if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !bar.current) return
              e.preventDefault()
              bar.current.scrollLeft += e.key === 'ArrowLeft' ? -60 : 60
            }}
          >
            <div style={{ height: win.top }} />
            {rows.slice(win.start, win.end).map((r, k) => {
              const key = win.start + k
              if (r.t === 'fold')
                return (
                  <button key={key} className="dfold" title="Show these lines" onClick={() => setOpened(new Set(opened).add(r.key))}>
                    <Ic name="more" size={13} />
                    {r.n.toLocaleString()} lines with no change
                  </button>
                )
              if (r.t === 'head')
                return (
                  <div key={key} className="dh" data-on={r.i === now || undefined} onClick={() => setAt(r.i)}>
                    <b>{where(r.h)}</b>
                    {work && !doc?.deleted && file && (
                      <button className="btn btn-sm" title="Put the text of the last commit back here" onClick={() => void revertHunk(s, path, r.h)}>
                        <Ic name="undo" size={12} />
                        <span>Undo<span className="wide"> this change</span></span>
                      </button>
                    )}
                  </div>
                )
              if (r.t === 'line')
                return (
                  <div key={key} className={`dl ${r.kind}`}>
                    <span className="dn">{r.an >= 0 ? r.an + 1 : ''}</span>
                    <span className="dn">{r.bn >= 0 ? r.bn + 1 : ''}</span>
                    <span className="ds">{r.kind === 'add' ? '+' : r.kind === 'del' ? '-' : ''}</span>
                    <Line html={r.kind === 'del' ? cell('a', r.an) : cell('b', r.bn)} />
                  </div>
                )
              return (
                <div key={key} className="dl2">
                  {r.L ? (
                    <div className={`half ${r.L[1]}`}>
                      <span className="dn">{r.L[0] + 1}</span>
                      <span className="ds">{r.L[1] === 'del' ? '-' : ''}</span>
                      <Line html={cell('a', r.L[0])} />
                    </div>
                  ) : (
                    <div className="half nil" />
                  )}
                  {r.R ? (
                    <div className={`half ${r.R[1]}`}>
                      <span className="dn">{r.R[0] + 1}</span>
                      <span className="ds">{r.R[1] === 'add' ? '+' : ''}</span>
                      <Line html={cell('b', r.R[0])} />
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
        {!wrap && hunks.length > 0 && !error && (
          <div className="rv-x scroll" ref={bar} onScroll={slide} aria-hidden="true">
            <div style={{ width: `calc(100% + max(0px, ${longest}ch + ${EDGE[layout]}px - ${layout === 'split' ? 50 : 100}%))` }} />
          </div>
        )}
      </div>
      {menu && <Menu anchor={menu} close={() => setMenu(null)} note={who} items={items} />}
      {ask && file && <UndoFile s={s} path={path} status={file.status} close={() => setAsk(false)} />}
    </>
  )
}

/** Where a change is, in words. */
function where(h: Range): string {
  const n = h.b1 - h.b0
  if (!n) return `Line ${h.b0 + 1}: ${h.a1 - h.a0 === 1 ? '1 line' : `${h.a1 - h.a0} lines`} removed`
  return n === 1 ? `Line ${h.b0 + 1}` : `Lines ${h.b0 + 1} to ${h.b1}`
}

export function setColumns(s: Session, layout: Session['layout']): void {
  s.layout = layout
  save_pref('editor.layout', layout)
  emit(s)
}

export function toggleList(s: Session): void {
  s.list = !s.list
  save_pref('editor.list', s.list)
  emit(s)
}

const MOD = (): string => (window.harness.platform === 'darwin' ? 'Cmd' : 'Ctrl')

/** The text of one line. The inner part moves sideways, the outer part cuts it at the column. */
const Line = ({ html }: { html: string }): React.JSX.Element => (
  <span className="dt">
    <span className="dx" dangerouslySetInnerHTML={{ __html: html }} />
  </span>
)

const UNDO = { M: 'Undo all changes in this file', A: 'Delete this new file', D: 'Bring this file back' }

/** Undo the whole file, after a question: what is not in a commit cannot come back. */
function UndoFile({ s, path, status, close }: { s: Session; path: string; status: 'M' | 'A' | 'D'; close: () => void }): React.JSX.Element {
  const name = path.split('/').pop()
  return (
    <div
      className="ov"
      role="dialog"
      aria-modal="true"
      aria-label={UNDO[status]}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        close()
      }}
    >
      <div className="dlg">
        <h3>{status === 'A' ? `Delete ${name}?` : status === 'D' ? `Bring ${name} back?` : `Undo all changes in ${name}?`}</h3>
        <p>
          {status === 'A'
            ? 'This file is new and in no commit. When you delete it, it cannot come back.'
            : status === 'D'
              ? 'The file comes back as it was in the last commit.'
              : 'The file becomes as it was in the last commit. The new text cannot come back.'}
        </p>
        <div className="dlg-acts">
          <button
            className="btn btn-primary"
            autoFocus
            onClick={() => {
              close()
              void revertFile(s, path)
            }}
          >
            {status === 'A' ? 'Delete it' : status === 'D' ? 'Bring it back' : 'Undo all'}
          </button>
          <button className="btn" onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
