// One editor pane: one EditorView for the group it sits in. A tab switch swaps the
// document's state into the same view; nothing is kept for a tab that does not show.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EditorView } from '@codemirror/view'
import type { StateEffect } from '@codemirror/state'
import { createState, detectIndent, langSlot, loadLanguage, marksField, refreshMarks, reportCursor, wrapSlot } from './cm'
import { textOf, type Doc, type Session } from './model'

type Tagged = HTMLElement & { harnessPath?: string }
const scrolls = new Map<string, StateEffect<unknown>>()

export function EditorPane({ s, group, doc }: { s: Session; group: number; doc: Doc }): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<EditorView | null>(null)
  const bus = useMemo(() => new EventTarget(), [])

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      dispatchTransactions(trs, v) {
        v.update(trs)
        bus.dispatchEvent(new Event('update'))
      },
    })
    v.scrollDOM.addEventListener('scroll', () => bus.dispatchEvent(new Event('scroll')), { passive: true })
    s.views.set(group, v)
    setView(v)
    return () => {
      if (s.views.get(group) === v) s.views.delete(group)
      v.destroy()
    }
  }, [s, group, bus])

  // Show the document: its own state, or a mirror when another pane shows it already.
  useLayoutEffect(() => {
    if (!view) return
    const others = [...s.views.values()].filter((v) => v !== view && (v.dom as Tagged).harnessPath === doc.path)
    let state = doc.state
    if (others.length) state = createState(s, doc, textOf(others[0].state), s.wrap)
    else if (!state) state = doc.state = createState(s, doc, doc.saved.sliceString(0, doc.saved.length, doc.eol), s.wrap)
    view.setState(state)
    ;(view.dom as Tagged).harnessPath = doc.path
    const key = `${group}:${doc.path}`
    const snap = scrolls.get(key)
    if (snap) view.dispatch({ effects: snap })
    const lang = langSlot.get(state)
    if (Array.isArray(lang) && !lang.length) void loadLanguage(view, doc.path)
    bus.dispatchEvent(new Event('update'))
    requestAnimationFrame(() => reportCursor(s, view, detectIndent(view.state)))
    if (s.active === group && document.activeElement?.closest('.tree-body, .g-tabs, .cv-body, .srch-body')) view.focus()
    return () => {
      scrolls.set(key, view.scrollSnapshot())
      // The state this pane leaves is the document's, unless another pane still shows it.
      const rest = [...s.views.values()].filter((v) => v !== view && (v.dom as Tagged).harnessPath === doc.path)
      doc.state = rest.length ? rest[0].state : view.state
      ;(view.dom as Tagged).harnessPath = undefined
    }
  }, [view, doc, s, group, bus])

  useEffect(() => {
    if (view) view.dispatch({ effects: wrapSlot.reconfigure(s.wrap ? EditorView.lineWrapping : []) })
  }, [view, s.wrap, doc])

  // A new HEAD or a save changes the marks without a change to the text. A new writer of the
  // file changes the blame note of an uncommitted line: it names the same agent and ticket as
  // the Changes view.
  const by = s.changes?.files.find((f) => f.path === doc.path)?.by
  const writer = by ? `${by.agent}:${by.ticket}` : ''
  useEffect(() => {
    if (view && (view.dom as Tagged).harnessPath === doc.path) view.dispatch({ effects: refreshMarks.of(null) })
  }, [view, doc, doc.saved, doc.headKnown, doc.head, s.changes?.head, writer])

  // A line named from outside: a search hit, an outline entry, a history row.
  const reveal = s.reveal
  useEffect(() => {
    if (!view || !reveal || reveal.group !== group || reveal.path !== doc.path) return
    s.reveal = null
    const line = view.state.doc.line(Math.min(view.state.doc.lines, Math.max(1, reveal.line)))
    const at = line.from + Math.min(line.length, Math.max(0, (reveal.col ?? 1) - 1))
    view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'center' }) })
    view.focus()
  }, [view, reveal, group, doc.path, s])

  return (
    <div className="g-view">
      <div className="ev-host" ref={host} />
      {view && <Ruler view={view} bus={bus} />}
      {view && s.minimap && <Minimap view={view} bus={bus} />}
    </div>
  )
}

/** The marks of the file on the right edge of the text, where the scrollbar is. */
function Ruler({ view, bus }: { view: EditorView; bus: EventTarget }): React.JSX.Element {
  const [runs, setRuns] = useState<{ k: string; a: number; b: number; n: number }[]>([])
  useEffect(() => {
    const draw = (): void => setRuns(runsOf(view))
    draw()
    bus.addEventListener('update', draw)
    return () => bus.removeEventListener('update', draw)
  }, [view, bus])
  return (
    <div className="ruler" aria-hidden="true">
      {runs.map((r) => (
        <i key={`${r.a}:${r.k}`} className={`k-${r.k}`} style={{ top: `${(r.a / r.n) * 100}%`, height: `${((r.b - r.a) / r.n) * 100}%` }} />
      ))}
    </div>
  )
}

function runsOf(view: EditorView): { k: string; a: number; b: number; n: number }[] {
  const cls = view.state.field(marksField, false)?.m.cls
  const n = view.state.doc.lines
  if (!cls) return []
  const out: { k: string; a: number; b: number; n: number }[] = []
  for (const [l, c] of [...cls].sort((x, y) => x[0] - y[0])) {
    const k = c.slice(2)
    const last = out[out.length - 1]
    if (last && last.k === k && last.b === l) last.b = l + 1
    else out.push({ k, a: l, b: l + 1, n })
  }
  return out
}

/** A picture of the whole file: one bar per line, drawn again only when the text changes.
 *  Click or drag to jump. */
function Minimap({ view, bus }: { view: EditorView; bus: EventTarget }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const slider = useRef<HTMLDivElement>(null)
  const marks = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let key = ''
    let frame = 0
    const scale = (): number => Math.min(3, (box.current?.clientHeight ?? 1) / Math.max(1, view.state.doc.lines))
    const place = (): void => {
      const sc = view.scrollDOM
      const full = view.state.doc.lines * scale()
      if (!slider.current) return
      slider.current.style.top = `${(sc.scrollTop / Math.max(1, sc.scrollHeight)) * full}px`
      slider.current.style.height = `${Math.max(10, (sc.clientHeight / Math.max(1, sc.scrollHeight)) * full)}px`
    }
    const draw = (): void => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const b = box.current
        const c = canvas.current
        if (!b || !c) return
        const h = b.clientHeight
        const w = b.clientWidth
        const doc = view.state.doc
        const theme = document.documentElement.dataset.theme ?? ''
        const k = `${doc.length}:${doc.lines}:${h}:${w}:${theme}:${view.state.field(marksField, false)?.m.cls.size}`
        if (k !== key || view.state.doc !== lastDoc) {
          key = k
          lastDoc = view.state.doc
          const n = doc.lines
          const sc = scale()
          const dpr = devicePixelRatio || 1
          c.width = w * dpr
          c.height = h * dpr
          const x = c.getContext('2d')!
          x.setTransform(dpr, 0, 0, dpr, 0, 0)
          x.clearRect(0, 0, w, h)
          x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-2').trim() || '#888'
          const bar = (i: number, y: number, hh: number): void => {
            const l = doc.line(i + 1).text
            const t = l.trimStart()
            if (!t) return
            x.globalAlpha = /^(#|\/\/|\/\*|\*|<!--)/.test(t) ? 0.16 : 0.38
            x.fillRect(5 + Math.min(30, l.length - t.length) * 0.75, y, Math.min(t.length, 76) * 0.75, hh)
          }
          if (sc >= 1) for (let i = 0; i < n; i++) bar(i, i * sc, Math.max(1, sc - 1))
          else for (let y = 0; y < h; y++) bar(Math.min(n - 1, Math.floor(y / sc)), y, 1)
          if (marks.current)
            marks.current.innerHTML = runsOf(view)
              .map((r) => `<i class="k-${r.k}" style="top:${r.a * sc}px;height:${Math.max(2, (r.b - r.a) * sc)}px"></i>`)
              .join('')
        }
        place()
      })
    }
    let lastDoc = view.state.doc
    draw()
    bus.addEventListener('update', draw)
    bus.addEventListener('scroll', place)
    const ro = new ResizeObserver(draw)
    if (box.current) ro.observe(box.current)
    const themeWatch = new MutationObserver(draw)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      cancelAnimationFrame(frame)
      bus.removeEventListener('update', draw)
      bus.removeEventListener('scroll', place)
      ro.disconnect()
      themeWatch.disconnect()
    }
  }, [view, bus])

  const jump = (e: { clientY: number }): void => {
    const b = box.current!
    const r = b.getBoundingClientRect()
    const sc = Math.min(3, r.height / Math.max(1, view.state.doc.lines))
    const full = view.state.doc.lines * sc
    view.scrollDOM.scrollTop = ((e.clientY - r.top) / full) * view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight / 2
  }
  return (
    <div
      className="mini"
      ref={box}
      title="Minimap. Click to jump."
      onMouseDown={(e) => {
        e.preventDefault()
        jump(e)
        const move = (x: MouseEvent): void => jump(x)
        const up = (): void => {
          removeEventListener('mousemove', move)
          removeEventListener('mouseup', up)
        }
        addEventListener('mousemove', move)
        addEventListener('mouseup', up)
      }}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <div className="mm" ref={marks} />
      <div className="mini-s" ref={slider} />
    </div>
  )
}
