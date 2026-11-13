// The CodeMirror 6 setup of the Files editor: one EditorState per document with the change
// marks, the inline change, the blame note and the find box of the mock.
import {
  Annotation,
  Compartment,
  EditorState,
  Facet,
  RangeSet,
  StateEffect,
  StateField,
  Transaction,
} from '@codemirror/state'
import {
  Decoration,
  EditorView,
  GutterMarker,
  ViewPlugin,
  WidgetType,
  drawSelection,
  dropCursor,
  gutterLineClass,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  type DecorationSet,
  type Panel,
  type ViewUpdate,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import {
  SearchCursor,
  SearchQuery,
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  gotoLine,
  highlightSelectionMatches,
  search,
  searchKeymap,
  setSearchQuery,
} from '@codemirror/search'
import { classHighlighter } from '@lezer/highlight'
import { diffLines, kindOf, lines, mapToOld, type Range } from './diff'
import { joinLines, shown } from '../../../shared/lines'
import { load } from './lang'
import { IC, initials } from './bits'
import {
  ago,
  emit,
  openFile,
  revertHunk,
  save,
  savedLines,
  say,
  warn,
  setCursor,
  showLineHistory,
  textOf,
  type Doc,
  type Session,
} from './model'

export interface DocRef { s: Session; path: string }
export const docRef = Facet.define<DocRef, DocRef | null>({ combine: (v) => v[0] ?? null })
const synced = Annotation.define<boolean>()
export const langSlot = new Compartment()
export const wrapSlot = new Compartment()

/** A commit subject without the ticket id at its start: the id shows on its own. */
export const bare = (subject: string): string => subject.replace(/^[FBC]\d{3}\s+/, '')

const docOf = (state: EditorState): Doc | null => {
  const r = state.facet(docRef)
  return r ? (r.s.docs.get(r.path) ?? null) : null
}

/* ── change marks: HEAD against the tab, and unsaved edits against the disk ── */

export interface Marks { hunks: Range[]; own: Range[]; cls: Map<number, string> }
const noMarks: Marks = { hunks: [], own: [], cls: new Map() }
export const setMarks = StateEffect.define<Marks>()
export const refreshMarks = StateEffect.define<null>()

class LineMark extends GutterMarker {
  constructor(readonly elementClass: string) {
    super()
  }
}
const MARK: Record<string, LineMark> = Object.fromEntries(['m-add', 'm-mod', 'm-del', 'm-own'].map((c) => [c, new LineMark(c)]))

export function computeMarks(d: Doc, state: EditorState): Marks {
  if (!d.headKnown) return noMarks
  const now = lines(textOf(state))
  const hunks = diffLines(d.head ?? [], now)
  const own = state.doc.eq(d.saved) ? [] : diffLines(savedLines(d), now)
  const cls = new Map<number, string>()
  for (const h of hunks) {
    const k = kindOf(h)
    if (k === 'del') {
      const l = Math.max(0, h.b0 - 1)
      if (!cls.has(l)) cls.set(l, 'm-del')
    } else for (let i = h.b0; i < h.b1; i++) cls.set(i, k === 'add' ? 'm-add' : 'm-mod')
  }
  for (const h of own) {
    if (h.b0 === h.b1) cls.set(Math.max(0, h.b0 - 1), 'm-own')
    else for (let i = h.b0; i < h.b1; i++) cls.set(i, 'm-own')
  }
  return { hunks, own, cls }
}

export const marksField = StateField.define<{ m: Marks; set: RangeSet<GutterMarker> }>({
  create: () => ({ m: noMarks, set: RangeSet.empty }),
  update(v, tr) {
    for (const e of tr.effects)
      if (e.is(setMarks)) {
        const n = tr.state.doc.lines
        const set = RangeSet.of(
          [...e.value.cls].filter(([l]) => l < n).sort((a, b) => a[0] - b[0]).map(([l, c]) => MARK[c].range(tr.state.doc.line(l + 1).from)),
        )
        return { m: e.value, set }
      }
    return tr.docChanged ? { m: v.m, set: v.set.map(tr.changes) } : v
  },
  provide: (f) => gutterLineClass.from(f, (v) => v.set),
})

const tracker = ViewPlugin.fromClass(
  class {
    timer: ReturnType<typeof setTimeout> | undefined
    constructor(view: EditorView) {
      this.schedule(view, 0)
    }
    update(u: ViewUpdate): void {
      if (u.docChanged || u.transactions.some((t) => t.effects.some((e) => e.is(refreshMarks)))) this.schedule(u.view, 160)
    }
    schedule(view: EditorView, ms: number): void {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => {
        const d = docOf(view.state)
        if (d) view.dispatch({ effects: setMarks.of(computeMarks(d, view.state)) })
      }, ms)
    }
    destroy(): void {
      clearTimeout(this.timer)
    }
  },
)

/** The index of the change that line `l` (0-based) belongs to, or -1. */
export function hunkAt(m: Marks, l: number): number {
  return m.hunks.findIndex((h) => (h.b0 === h.b1 ? Math.max(0, h.b0 - 1) === l : l >= h.b0 && l < h.b1))
}

/* ── the inline change, under its lines ───────────────────────────────── */

export const openPeek = StateEffect.define<{ index: number } | null>()

class PeekWidget extends WidgetType {
  constructor(readonly index: number, readonly key: string) {
    super()
  }
  eq(o: PeekWidget): boolean {
    return o.index === this.index && o.key === this.key
  }
  toDOM(view: EditorView): HTMLElement {
    const d = docOf(view.state)!
    const r = view.state.facet(docRef)!
    const m = view.state.field(marksField).m
    const h = m.hunks[this.index]
    const own = m.own.some((o) => o.b0 <= Math.max(h.b1, h.b0 + 1) && Math.max(o.b1, o.b0 + 1) >= h.b0)
    const writer = r.s.changes?.files.find((f) => f.path === r.path)?.by
    const k = kindOf(h)
    const n = k === 'del' ? h.a1 - h.a0 : h.b1 - h.b0
    const what = `${n} ${n === 1 ? 'line' : 'lines'} ${k === 'add' ? 'added' : k === 'del' ? 'removed' : 'changed'}`
    const wrap = document.createElement('div')
    wrap.className = 'pk'
    wrap.setAttribute('role', 'group')
    wrap.setAttribute('aria-label', `Change ${this.index + 1} of ${m.hunks.length}`)
    const head = el('div', 'pk-head')
    head.append(
      el('b', '', `Change ${this.index + 1} of ${m.hunks.length}`),
      el('span', '', what),
      own
        ? who('Your edit, not saved', 'you')
        : writer
          ? who(`${writer.agent}${writer.ticket ? ` · ${writer.ticket}` : ''} · ${ago(writer.at)}`, writer.agent)
          : who('Not from a ticket, not committed', 'you'),
      el('span', 'spacer'),
    )
    const btn = (label: string, cls: string, run: () => void, title = '', icon = ''): HTMLButtonElement => {
      const b = el('button', cls, icon ? '' : label) as HTMLButtonElement
      if (icon) b.innerHTML = svg(icon, cls.includes('iconbtn') ? 13 : 12) + (cls.includes('iconbtn') ? '' : label)
      if (title) {
        b.title = title
        b.setAttribute('aria-label', title)
      }
      b.onclick = (e) => {
        e.preventDefault()
        run()
      }
      return b
    }
    head.append(
      btn('', 'iconbtn', () => stepChange(view, -1, true), 'Previous change (Shift+F7)', 'up'),
      btn('', 'iconbtn', () => stepChange(view, 1, true), 'Next change (F7)', 'down'),
      btn(own ? 'Undo my edit' : 'Revert this change', 'btn btn-sm btn-rev', () => {
        if (own) {
          const cur = lines(textOf(view.state))
          const saved = savedLines(d)
          const mine = diffLines(saved, cur).filter((o) => o.b0 <= Math.max(h.b1, h.b0 + 1) && Math.max(o.b1, o.b0 + 1) >= h.b0)
          const out = [...cur]
          for (const o of [...mine].reverse()) out.splice(o.b0, o.b1 - o.b0, ...saved.slice(o.a0, o.a1))
          view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: joinLines(out).split(d.eol).join('\n') }, effects: openPeek.of(null) })
          say(`Undid your edit in ${d.name}`)
        } else {
          view.dispatch({ effects: openPeek.of(null) })
          void revertHunk(r.s, r.path, h)
        }
      }, '', 'undo'),
      btn('Open diff', 'btn btn-sm', () => {
        view.dispatch({ effects: openPeek.of(null) })
        void openFile(r.s, r.path, { mode: { kind: 'review', from: 'HEAD', to: 'disk' } })
      }),
      btn('', 'iconbtn', () => {
        view.dispatch({ effects: openPeek.of(null) })
        view.focus()
      }, 'Close', 'x'),
    )
    const body = el('div', 'pk-body')
    const before = d.head ?? []
    const now = lines(textOf(view.state))
    const row = (kind: string, text: string, num: number): HTMLElement => {
      const line = el('div', `dl ${kind}`)
      line.append(el('span', 'dn', String(num)), el('span', 'ds', kind === 'add' ? '+' : '−'), el('span', 'dt', shown(text ?? '') || ' '))
      return line
    }
    for (let i = h.a0; i < h.a1; i++) body.append(row('del', before[i], i + 1))
    for (let i = h.b0; i < h.b1; i++) body.append(row('add', now[i], i + 1))
    wrap.append(head, body)
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        view.dispatch({ effects: openPeek.of(null) })
        view.focus()
      }
    })
    return wrap
  }
  ignoreEvent(): boolean {
    return true
  }
}

const peekField = StateField.define<{ index: number; deco: DecorationSet } | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) {
      if (e.is(openPeek)) {
        if (!e.value) return null
        const m = tr.state.field(marksField).m
        const h = m.hunks[e.value.index]
        if (!h) return null
        const at = Math.min(tr.state.doc.lines, Math.max(1, h.b0 === h.b1 ? h.b0 : h.b1))
        const pos = tr.state.doc.line(at).to
        const deco = Decoration.set([Decoration.widget({ widget: new PeekWidget(e.value.index, `${h.a0}:${h.b0}:${h.b1}`), block: true, side: 1 }).range(pos)])
        return { index: e.value.index, deco }
      }
    }
    return v && tr.docChanged ? null : v
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v?.deco ?? Decoration.none),
})

/** The inline change is as wide as the visible text, right of the gutter, so its buttons are
 *  never under the minimap or past the right edge of a long line. */
const peekSize = ViewPlugin.fromClass(
  class {
    constructor(view: EditorView) {
      this.measure(view)
    }
    update(u: ViewUpdate): void {
      if (u.geometryChanged) this.measure(u.view)
    }
    measure(view: EditorView): void {
      view.requestMeasure({
        key: this,
        read: (v) => ({ left: (v.dom.querySelector('.cm-gutters') as HTMLElement | null)?.offsetWidth ?? 0, width: v.scrollDOM.clientWidth }),
        write: (m, v) => {
          v.dom.style.setProperty('--pk-l', `${m.left}px`)
          v.dom.style.setProperty('--pk-w', `${Math.max(0, m.width - m.left)}px`)
        },
      })
    }
  },
)

/** Go to the next (1) or previous (-1) change; `peek` opens it under its lines. */
export function stepChange(view: EditorView, dir: 1 | -1, peek = false): void {
  const m = view.state.field(marksField).m
  const d = docOf(view.state)
  if (!m.hunks.length) return warn(`${d?.name ?? 'This file'} has no changes.`)
  const open = view.state.field(peekField)
  const l = view.state.doc.lineAt(view.state.selection.main.head).number - 1
  let i: number
  if (open) i = (open.index + dir + m.hunks.length) % m.hunks.length
  else {
    i = dir > 0 ? m.hunks.findIndex((h) => h.b0 > l) : m.hunks.length - 1 - [...m.hunks].reverse().findIndex((h) => Math.max(h.b1, h.b0 + 1) <= l)
    if (i < 0 || i >= m.hunks.length) i = dir > 0 ? 0 : m.hunks.length - 1
  }
  const line = view.state.doc.line(Math.min(view.state.doc.lines, m.hunks[i].b0 + 1))
  view.dispatch({
    selection: { anchor: line.from },
    effects: [EditorView.scrollIntoView(line.from, { y: 'center' }), ...(peek || open ? [openPeek.of({ index: i })] : [])],
  })
}

/* ── the blame note at the end of the current line ────────────────────── */

const setNote = StateEffect.define<{ line: number; text: string; head: number } | null>()
class NoteWidget extends WidgetType {
  constructor(readonly text: string, readonly head: number) {
    super()
  }
  eq(o: NoteWidget): boolean {
    return o.text === this.text && o.head === this.head
  }
  toDOM(view: EditorView): HTMLElement {
    const span = el('span', 'bl', this.text)
    if (this.head > 0) {
      span.title = 'Show the history of this line'
      span.onmousedown = (e) => {
        e.preventDefault()
        const r = view.state.facet(docRef)
        if (r) void showLineHistory(r.s, r.path, this.head)
      }
    }
    return span
  }
  ignoreEvent(): boolean {
    return false
  }
}
const noteField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(v, tr) {
    for (const e of tr.effects)
      if (e.is(setNote)) {
        if (!e.value || e.value.line > tr.state.doc.lines) return Decoration.none
        const pos = tr.state.doc.line(e.value.line).to
        return Decoration.set([Decoration.widget({ widget: new NoteWidget(e.value.text, e.value.head), side: 1 }).range(pos)])
      }
    return tr.docChanged ? Decoration.none : v
  },
  provide: (f) => EditorView.decorations.from(f),
})

/** Blame answers by document and HEAD line, read once each. */
const blames = new Map<string, Promise<string | null>>()
const blamer = ViewPlugin.fromClass(
  class {
    timer: ReturnType<typeof setTimeout> | undefined
    line = -1
    update(u: ViewUpdate): void {
      const marksMoved = u.transactions.some((t) => t.effects.some((e) => e.is(setMarks)))
      const line = u.state.doc.lineAt(u.state.selection.main.head).number
      if (!marksMoved && !u.docChanged && line === this.line) return
      this.line = line
      clearTimeout(this.timer)
      this.timer = setTimeout(() => void this.note(u.view, line), 260)
    }
    async note(view: EditorView, line: number): Promise<void> {
      const r = view.state.facet(docRef)
      const d = docOf(view.state)
      if (!r || !d || !d.headKnown) return
      const m = view.state.field(marksField).m
      const k = m.cls.get(line - 1)
      let text: string | null
      let head = 0
      if (k === 'm-own') text = 'You · not saved'
      else if (k && k !== 'm-del') {
        const w = r.s.changes?.files.find((f) => f.path === r.path)?.by
        text = w ? `${w.ticket ? w.ticket + ' · ' : ''}${w.agent} · not committed` : 'Not committed · not from a ticket'
      }
      else {
        const old = mapToOld(m.hunks, line - 1)
        if (old < 0 || !d.head) return
        head = old + 1
        const key = `${r.s.id}:${r.s.changes?.head}:${r.path}:${head}`
        if (!blames.has(key)) {
          if (blames.size > 2000) blames.clear()
          blames.set(
            key,
            window.harness.git.blame(r.s.id, r.path, head).then((b) =>
              b.ok && b.data ? `${b.data.ticket ? b.data.ticket + ' · ' : ''}${b.data.author} · ${ago(b.data.date)} · ${bare(b.data.subject)}` : null,
            ),
          )
        }
        text = await blames.get(key)!
      }
      if (view.state.doc.lineAt(view.state.selection.main.head).number !== line) return
      view.dispatch({ effects: setNote.of(text ? { line, text, head } : null) })
    }
    destroy(): void {
      clearTimeout(this.timer)
    }
  },
)

/* ── find in the file: the floating box of the mock ───────────────────── */

function findPanel(view: EditorView): Panel {
  const dom = el('div', 'g-find')
  dom.setAttribute('role', 'search')
  const input = el('input', 'f-in') as HTMLInputElement
  input.placeholder = 'Find in file'
  input.setAttribute('aria-label', 'Find in file')
  input.spellcheck = false
  const count = el('span', 'f-count mono')
  count.setAttribute('aria-live', 'polite')
  const icon = (label: string, title: string, run: () => void, cls = '', name = ''): HTMLButtonElement => {
    const b = el('button', `iconbtn ${cls}`, label) as HTMLButtonElement
    if (name) b.innerHTML = svg(name, 13)
    b.title = title
    b.setAttribute('aria-label', title)
    b.onclick = run
    return b
  }
  const kase = icon('Aa', 'Match case', () => {
    kase.setAttribute('aria-pressed', String(kase.getAttribute('aria-pressed') !== 'true'))
    commit()
  })
  kase.setAttribute('aria-pressed', 'false')
  const commit = (): void => {
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: input.value, caseSensitive: kase.getAttribute('aria-pressed') === 'true' })) })
    tally()
  }
  const tally = (): void => {
    const q = getSearchQuery(view.state)
    if (!q.search) {
      count.textContent = ''
      count.classList.remove('none')
      return
    }
    const cur = new SearchCursor(view.state.doc, q.search, 0, view.state.doc.length, q.caseSensitive ? undefined : (x) => x.toLowerCase())
    let n = 0
    let at = 0
    const sel = view.state.selection.main.from
    while (!cur.next().done && n < 5000) {
      n++
      if (cur.value.from <= sel) at = n
    }
    count.textContent = n ? `${at || 1} of ${n >= 5000 ? '5000+' : n}` : 'No results'
    count.classList.toggle('none', !n)
  }
  input.oninput = commit
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      ;(e.shiftKey ? findPrevious : findNext)(view)
      tally()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      closeSearchPanel(view)
      view.focus()
    }
  }
  dom.append(
    input,
    count,
    kase,
    icon('', 'Previous match (Shift+Enter)', () => { findPrevious(view); tally() }, '', 'up'),
    icon('', 'Next match (Enter)', () => { findNext(view); tally() }, '', 'down'),
    icon('', 'Close find', () => { closeSearchPanel(view); view.focus() }, '', 'x'),
  )
  return {
    dom,
    top: true,
    mount() {
      input.value = getSearchQuery(view.state).search
      input.select()
      input.focus()
      tally()
    },
    update(u) {
      if (u.selectionSet || u.docChanged) tally()
    },
  }
}

/* ── the state of one document ─────────────────────────────────────────── */

/** Spaces or tabs, by the first indented lines of the file. */
export function detectIndent(state: EditorState): string {
  let best = 0
  for (let i = 1; i <= Math.min(state.doc.lines, 400); i++) {
    const t = state.doc.line(i).text
    if (t.startsWith('\t')) return 'Tab'
    const n = t.length - t.trimStart().length
    if (n > 0 && t.trim() && (!best || n < best)) best = n
  }
  return `Spaces: ${best === 2 || best === 4 || best === 8 ? best : best ? best : 4}`
}

export function createState(s: Session, d: Doc, text: string, wrap: boolean): EditorState {
  const probe = EditorState.create({ doc: text.split(d.eol).join('\n') })
  const indent = detectIndent(probe)
  const unit = indent === 'Tab' ? '\t' : ' '.repeat(Number(indent.split(' ')[1]) || 4)
  const state = EditorState.create({
    doc: probe.doc,
    extensions: [
      docRef.of({ s, path: d.path }),
      EditorState.lineSeparator.of(d.eol),
      EditorState.readOnly.of(!d.editable),
      EditorState.tabSize.of(unit === '\t' ? 4 : unit.length),
      indentUnit.of(unit),
      lineNumbers({
        domEventHandlers: {
          mousedown(view, block) {
            const l = view.state.doc.lineAt(block.from).number - 1
            const m = view.state.field(marksField).m
            const i = hunkAt(m, l)
            if (i < 0) return false
            view.dispatch({ effects: openPeek.of({ index: i }) })
            return true
          },
        },
      }),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      drawSelection(),
      dropCursor(),
      indentOnInput(),
      bracketMatching(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      syntaxHighlighting(classHighlighter),
      search({ createPanel: findPanel, top: true }),
      langSlot.of([]),
      wrapSlot.of(wrap ? EditorView.lineWrapping : []),
      marksField,
      peekField,
      peekSize,
      noteField,
      tracker,
      blamer,
      keymap.of([
        { key: 'Mod-s', preventDefault: true, run: () => (void save(s, d.path), true) },
        { key: 'F7', run: (v) => (stepChange(v, 1), true) },
        { key: 'Shift-F7', run: (v) => (stepChange(v, -1), true) },
        { key: 'Alt-F7', run: (v) => (openPeekHere(v), true) },
        { key: 'Mod-g', run: gotoLine },
        { key: 'Escape', run: (v) => (v.state.field(peekField) ? (v.dispatch({ effects: openPeek.of(null) }), true) : false) },
        ...searchKeymap,
        ...historyKeymap,
        indentWithTab,
        ...defaultKeymap,
      ]),
      EditorView.updateListener.of((u) => sync(s, d, u)),
    ],
  })
  return state
}

function openPeekHere(view: EditorView): void {
  const m = view.state.field(marksField).m
  const i = hunkAt(m, view.state.doc.lineAt(view.state.selection.main.head).number - 1)
  if (i >= 0) view.dispatch({ effects: openPeek.of({ index: i }) })
  else stepChange(view, 1, true)
}

/** After each update: keep the document's state current, mirror edits to a second pane on
 *  the same file, and tell the status bar where the cursor is. */
function sync(s: Session, d: Doc, u: ViewUpdate): void {
  if (d.state === u.startState) d.state = u.state
  if (u.docChanged) {
    const dirty = !u.state.doc.eq(d.saved)
    if (dirty !== d.dirty) {
      d.dirty = dirty
      emit(s)
    }
    if (!u.transactions.some((t) => t.annotation(synced)))
      for (const v of s.views.values())
        if (v !== u.view && (v.dom as HTMLElement & { harnessPath?: string }).harnessPath === d.path)
          for (const t of u.transactions)
            if (t.docChanged) v.dispatch({ changes: t.changes, annotations: [synced.of(true), Transaction.addToHistory.of(false)] })
  }
  if (u.selectionSet || u.docChanged || u.viewportChanged || u.focusChanged) reportCursor(s, u.view)
}

/** Where the cursor is and how many lines the view draws, for the status bar. */
export function reportCursor(s: Session, view: EditorView, indent?: string): void {
  if (s.views.get(s.active) !== view) return
  const st = view.state
  const head = st.selection.main.head
  const line = st.doc.lineAt(head)
  // The lines in the DOM: the viewport, which CodeMirror keeps a little larger than the screen.
  const a = st.doc.lineAt(view.viewport.from).number
  const b = st.doc.lineAt(view.viewport.to).number
  setCursor(s, {
    line: line.number,
    col: head - line.from + 1,
    selected: st.selection.main.to - st.selection.main.from,
    drawn: b - a + 1,
    total: st.doc.lines,
    ...(indent ? { indent } : {}),
  })
}

/** Load the grammar of the file into its state, once. */
export async function loadLanguage(view: EditorView, path: string): Promise<void> {
  const support = await load(path)
  if (support && view.state.facet(docRef)?.path === path) view.dispatch({ effects: langSlot.reconfigure(support) })
}


const svg = (name: string, size: number): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[name] ?? ''}</svg>`

function el(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}

function who(text: string, agent: string): HTMLElement {
  const w = el('span', 'who')
  w.append(el('span', `ag ${agent === 'you' ? 'a0' : 'a1'}`, agent === 'you' ? 'you' : initials(agent)), el('span', '', text))
  return w
}

