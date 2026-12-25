// The Files editor's state for one project, outside React: the open documents, the editor
// groups and their tabs, and what git says changed. It outlives the Files tab, so a switch
// to the Board and back keeps the tabs. A document keeps its EditorState (text, undo
// history, selection); only a pane on screen has an EditorView, so a background tab costs
// its text and nothing more.
import { useSyncExternalStore } from 'react'
import { Text, type ChangeSpec, type EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { EditorChanges, LineBlame } from '@shared/git'
import type { CheckRun } from '@shared/types'
import { READ_ONLY } from '../../../shared/types'
import { useStore, type ToastAction } from '../store'
import { diffLines, lines, type Range } from './diff'
import type { Naming } from './entries'

/** What a tab shows: the editor or the markdown page. A change shows in the Changes tab. */
export type Mode = { kind: 'edit' } | { kind: 'preview' }

/** What the Changes tab shows beside its list: a file against the last commit (`to` is `disk`),
 *  or the change of one commit. `from` is HEAD or `<hash>^`. */
export interface Look {
  path: string
  from: string
  to: string
  /** The change in the file to start on. */
  at: 'first' | 'last'
  title?: string
  author?: string
  date?: string
  /** The files of the commit, so that the next change goes on in the next file. */
  files?: string[]
  /** Why the file cannot show. */
  error?: string
}

export interface Notice {
  /** A failure, or a warning that waits for a choice. */
  kind: 'err' | 'warn'
  title: string
  text: string
  /** `cancel` is the action Escape runs. */
  actions: { label: string; primary?: boolean; cancel?: boolean; run: () => void }[]
}

export interface Doc {
  path: string
  name: string
  /** Text the editor can show. False for an image, a pdf, or a file with no text viewer. */
  text: boolean
  editable: boolean
  /** In HEAD but gone from disk. */
  deleted: boolean
  /** The bytes are not text. With `text` false the editor offers "Open as text anyway". */
  binary: boolean
  size: number
  url: string
  ext: string
  /** The text on disk, as last read or written. */
  saved: Text
  /** The file's mtime at that read, to see a write from outside. */
  stamp: number | null
  eol: '\n' | '\r\n'
  state: EditorState | null
  /** The lines at HEAD. `null` when the file is not in HEAD; unknown outside a repository. */
  head: string[] | null
  headKnown: boolean
  /** Git ignores the file. */
  ignored: boolean
  dirty: boolean
  notice: Notice | null
}

export interface Group {
  tabs: string[]
  cur: string | null
  modes: Record<string, Mode>
  /** The tab that the next click in the tree uses again. A double click or an edit keeps it. */
  loose?: string | null
}

export type Side = 'explorer' | 'search'

export type GroupBy = 'all' | 'folder' | 'task' | 'agent' | 'author'

export interface Session {
  id: string
  version: number
  listeners: Set<() => void>
  docs: Map<string, Doc>
  groups: Group[]
  active: number
  side: Side | null
  /** The panel is narrow: the side view floats over the editor, and one group shows. */
  narrow: boolean
  /** A file opened, so the floating side view is away. A wide panel shows it all the time. */
  tucked: boolean
  open: Set<string>
  /** The folder of the last row that the user used in the tree. New files go there. */
  at: string
  /** The name field in the tree. */
  naming: Naming | null
  wrap: boolean
  minimap: boolean
  /** The outline under the side view is open. */
  outline: boolean
  layout: 'inline' | 'split'
  changes: EditorChanges | null
  /** mtime of each changed file, the signature a "reviewed" mark holds. */
  stamps: Record<string, number | null>
  /** path -> the signature it had when marked reviewed. Kept per project in localStorage. */
  reviewed: Record<string, string>
  look: Look | null
  /** The change that loads now. */
  wanted: Look | null
  /** The changed files that the next commit leaves out. A new change is always in. */
  skip: Set<string>
  /** The line of the next commit. */
  message: string
  /** What the commit box does now. */
  busy: 'write' | 'commit' | 'push' | null
  /** The list of the Changes tab: the changed files, the commits of the file on the right, or the
   *  commits that are on no server yet. */
  listed: 'changes' | 'history' | 'unpushed'
  /** The list of the Changes tab shows. */
  list: boolean
  /** The folders and groups of that list that the user opened or closed. */
  turned: Set<string>
  /** All files in one list, or in their folders; or cards: uncommitted changes group by the
   *  task or the agent of their writer, commits by task or by git author. Git records no
   *  agent for a commit. */
  groupBy: GroupBy
  /** The files opened last, newest first. Kept per project in localStorage. */
  recent: string[]
  /** The line whose history the File history view shows (1-based, at HEAD). */
  lineHistory: { path: string; line: number; list: LineBlame[] | null } | null
  /** A line (and a 1-based column) to scroll to once a group's pane shows its document. */
  reveal: { group: number; path: string; line: number; col?: number } | null
  /** The live views, by group index, so an action can reach the editor on screen. */
  views: Map<number, EditorView>
  cursor: Cursor
  cursorListeners: Set<() => void>
  focusSearch: number
  /** The Problems and Output panel under the editor. */
  panel: boolean
  panelTab: 'problems' | 'output'
  /** The last run of the project's checks, and the commands Run runs. */
  checks: CheckRun | null
  checkCommands: { label: string; command: string }[] | null
}

export interface Cursor {
  line: number
  col: number
  selected: number
  indent: string
}

const sessions = new Map<string, Session>()

const pref = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key)
    return v === null ? fallback : (JSON.parse(v) as T)
  } catch {
    return fallback
  }
}

export function session(id: string): Session {
  let s = sessions.get(id)
  if (!s) {
    s = {
      id,
      version: 0,
      listeners: new Set(),
      docs: new Map(),
      groups: [{ tabs: [], cur: null, modes: {} }],
      active: 0,
      side: 'explorer',
      narrow: false,
      tucked: false,
      open: new Set(),
      at: '',
      naming: null,
      wrap: pref('editor.wrap', false),
      minimap: pref('editor.minimap', true),
      outline: pref('editor.outline', true),
      layout: pref('editor.layout', 'inline'),
      changes: null,
      stamps: {},
      reviewed: pref(`editor.reviewed:${id}`, {}),
      look: null,
      wanted: null,
      skip: new Set(),
      message: '',
      busy: null,
      listed: 'changes',
      list: pref('editor.list', true),
      turned: new Set(),
      groupBy: pref('editor.groupBy', 'all'),
      recent: pref(`editor.recent:${id}`, []),
      lineHistory: null,
      reveal: null,
      views: new Map(),
      cursor: { line: 1, col: 1, selected: 0, indent: '' },
      cursorListeners: new Set(),
      focusSearch: 0,
      panel: false,
      panelTab: 'problems',
      checks: null,
      checkCommands: null,
    }
    sessions.set(id, s)
  }
  return s
}

export function emit(s: Session): void {
  s.version++
  for (const f of s.listeners) f()
}

export function useSession(id: string): Session {
  const s = session(id)
  useSyncExternalStore(
    (cb) => {
      s.listeners.add(cb)
      return () => s.listeners.delete(cb)
    },
    () => s.version,
  )
  return s
}

/** The side view that the user sees now. */
export const sideShown = (s: Session): Side | null => (s.narrow && s.tucked ? null : s.side)

export function showSide(s: Session, side: Side | null): void {
  s.side = side
  s.tucked = false
  if (side === 'search') s.focusSearch++
  emit(s)
}

export const toggleSide = (s: Session, side: Side): void => showSide(s, sideShown(s) === side ? null : side)

export function setCursor(s: Session, c: Partial<Cursor>): void {
  s.cursor = { ...s.cursor, ...c }
  for (const f of s.cursorListeners) f()
}

export function useCursor(s: Session): Cursor {
  return useSyncExternalStore(
    (cb) => {
      s.cursorListeners.add(cb)
      return () => s.cursorListeners.delete(cb)
    },
    () => s.cursor,
  )
}

export const say = (message: string, action?: ToastAction): void => useStore.getState().say(message, action)
/** A toast for a refusal or an error: it shows a warning mark. */
export const warn = (message: string, action?: ToastAction): void => useStore.getState().warn(message, action)
export const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
export const dirOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))
export const MARKDOWN = /\.(md|markdown)$/i
export const save_pref = (key: string, value: unknown): void => localStorage.setItem(key, JSON.stringify(value))

/** The text a state holds, with the line breaks of the file. */
export const textOf = (state: EditorState): string => state.sliceDoc()

export function curDoc(s: Session, group = s.active): Doc | null {
  const g = s.groups[group]
  return g?.cur ? (s.docs.get(g.cur) ?? null) : null
}

export function modeOf(s: Session, group: number, path: string): Mode {
  return s.groups[group]?.modes[path] ?? { kind: MARKDOWN.test(path) ? 'preview' : 'edit' }
}

/* ── documents ─────────────────────────────────────────────────────────── */

function textToDoc(text: string, eol: string): Text {
  return Text.of(text.split(eol))
}

/** The document, or the reason why it cannot open. */
export async function loadDoc(s: Session, path: string, asText = false): Promise<Doc | string> {
  const name = path.split('/').pop() ?? path
  const r = await window.harness.files.read(s.id, path, asText)
  if (!r.ok) {
    if (s.changes?.files.some((f) => f.path === path && f.status === 'D')) {
      const d: Doc = { path, name, text: true, editable: false, deleted: true, binary: false, size: 0, url: '', ext: '', saved: Text.empty, stamp: null, eol: '\n', state: null, head: null, headKnown: false, ignored: false, dirty: false, notice: null }
      await loadHead(s, d)
      return d
    }
    return r.error
  }
  const { text, url, ext, size } = r.data
  const eol = text?.includes('\r\n') ? '\r\n' : '\n'
  const stamp = (await window.harness.files.stamps(s.id, [path]).catch(() => null))
  const d: Doc = {
    path,
    name,
    text: text !== null,
    // A binary file opened as text anyway is for reading only.
    editable: text !== null && !r.data.binary,
    deleted: false,
    binary: r.data.kind === 'binary' || !!r.data.binary,
    size,
    url,
    ext,
    saved: text === null ? Text.empty : textToDoc(text, eol),
    stamp: stamp?.ok ? (stamp.data[path] ?? null) : null,
    eol,
    state: null,
    head: null,
    headKnown: false,
    ignored: false,
    dirty: false,
    notice: null,
  }
  if (d.text) await loadHead(s, d)
  return d
}

export async function loadHead(s: Session, d: Doc): Promise<void> {
  if (!s.changes?.repository) {
    d.head = null
    d.headKnown = false
    return
  }
  const r = await window.harness.git.textAt(s.id, d.path, 'HEAD')
  if (!r.ok || r.data.binary) {
    d.headKnown = false
    return
  }
  // A file git ignores has no last commit to compare with: no marks, no diff.
  d.ignored = !!r.data.ignored
  d.head = r.data.text === null ? null : lines(r.data.text)
  d.headKnown = !d.ignored
}

/** Read a binary file as text, for reading only: the mock's "Open as text anyway". */
export async function openAsText(s: Session, path: string): Promise<void> {
  const d = await loadDoc(s, path, true)
  if (typeof d === 'string') return warn(d)
  s.docs.set(path, d)
  say(`${d.name} is open as read-only text`)
  emit(s)
}

/** HEAD lines against the text in the tab: what the gutter marks and the diff use. */
export function hunksOf(d: Doc, state: EditorState | null = d.state): Range[] {
  if (!d.headKnown) return []
  const now = state ? lines(textOf(state)) : savedLines(d)
  return diffLines(d.head ?? [], now)
}

export function savedLines(d: Doc): string[] {
  return d.deleted ? [] : lines(d.saved.sliceString(0, d.saved.length, d.eol))
}

/** The page opens a file in a group, as a tab. A file that is open already gets focus. With
 *  `loose`, the tab is the one that the next click uses again. */
export async function openFile(
  s: Session,
  path: string,
  o: { group?: number; mode?: Mode; line?: number; col?: number; loose?: boolean } = {},
): Promise<void> {
  const gi = Math.min(o.group ?? s.active, s.groups.length - 1)
  let d = s.docs.get(path)
  if (!d) {
    const loaded = await loadDoc(s, path)
    if (typeof loaded === 'string') return warn(loaded)
    // A deleted file has no text to edit: its old text shows as a change.
    if (loaded.deleted) return showChange(s, path)
    d = s.docs.get(path) ?? loaded
    s.docs.set(path, d)
  }
  const g = s.groups[gi]
  if (!g.tabs.includes(path)) {
    const again = o.loose && g.loose && !s.docs.get(g.loose)?.dirty ? g.tabs.indexOf(g.loose) : -1
    if (again >= 0) {
      const old = g.loose!
      g.tabs[again] = path
      delete g.modes[old]
      drop(s, old)
    } else g.tabs.splice(g.cur ? g.tabs.indexOf(g.cur) + 1 : g.tabs.length, 0, path)
    if (o.loose) g.loose = path
  } else if (!o.loose && g.loose === path) g.loose = null
  g.cur = path
  s.recent = [path, ...s.recent.filter((p) => p !== path)].slice(0, 10)
  save_pref(`editor.recent:${s.id}`, s.recent)
  if (o.mode) g.modes[path] = o.mode
  else if (o.line !== undefined && g.modes[path]?.kind !== 'edit') g.modes[path] = { kind: 'edit' }
  s.active = gi
  if (o.line !== undefined) s.reveal = { group: gi, path, line: o.line, col: o.col }
  s.tucked = true
  emit(s)
}

/** Keep the loose tab of a file: the user edits it, or asked to keep it. */
export function keepTab(s: Session, path: string): void {
  for (const g of s.groups) if (g.loose === path) { g.loose = null; emit(s) }
}

/** Forget a document that no tab and no change shows. */
function drop(s: Session, path: string): void {
  if (s.look?.path !== path && !s.groups.some((g) => g.tabs.includes(path))) s.docs.delete(path)
}

export function setMode(s: Session, group: number, path: string, mode: Mode): void {
  s.groups[group].modes[path] = mode
  emit(s)
}

export function closeTab(s: Session, group: number, path: string, force = false): void {
  const g = s.groups[group]
  const d = s.docs.get(path)
  const elsewhere = s.groups.some((x, i) => i !== group && x.tabs.includes(path))
  if (d?.dirty && !elsewhere && !force) {
    d.notice = {
      kind: 'warn',
      title: `${d.name} has unsaved changes`,
      text: 'Save them, or close the tab and lose them.',
      actions: [
        { label: 'Save and close', primary: true, run: () => void save(s, path).then(() => { if (!d.dirty) closeTab(s, group, path, true) }) },
        { label: 'Close without saving', run: () => { d.notice = null; closeTab(s, group, path, true) } },
        { label: 'Cancel', cancel: true, run: () => { d.notice = null; emit(s) } },
      ],
    }
    g.cur = path
    emit(s)
    return
  }
  const i = g.tabs.indexOf(path)
  if (i < 0) return
  g.tabs.splice(i, 1)
  delete g.modes[path]
  if (g.loose === path) g.loose = null
  if (g.cur === path) g.cur = g.tabs[Math.min(i, g.tabs.length - 1)] ?? null
  drop(s, path)
  if (!g.tabs.length && s.groups.length > 1) unsplit(s, group)
  emit(s)
}

export function split(s: Session): void {
  if (s.groups.length > 1) return warn('The editor is split in two already.')
  const cur = s.groups[s.active].cur
  s.groups.push({ tabs: cur ? [cur] : [], cur, modes: cur ? { [cur]: modeOf(s, s.active, cur) } : {} })
  s.active = 1
  emit(s)
}

export function unsplit(s: Session, group: number): void {
  if (s.groups.length < 2) return
  const [gone] = s.groups.splice(group, 1)
  // A tab that only the closed side had moves to the side that stays, unsaved edits and all.
  const keep = s.groups[0]
  for (const p of gone.tabs) if (!keep.tabs.includes(p)) { keep.tabs.push(p); keep.modes[p] = gone.modes[p] ?? modeOf(s, 0, p) }
  if (!keep.cur) keep.cur = gone.cur
  s.active = 0
  s.views.delete(1)
  emit(s)
}

/* ── text in and out ───────────────────────────────────────────────────── */

/** Replace the text of a document, as the smallest change, through its live view when it
 *  has one, so the cursor and the undo history stay. */
export function replaceText(s: Session, d: Doc, text: string): void {
  const view = [...s.views.values()].find((v) => v.state === d.state || viewDoc(v) === d.path)
  const state = view?.state ?? d.state
  if (!state) {
    d.saved = textToDoc(text, d.eol)
    return
  }
  const old = state.doc.toString()
  const next = text.split(d.eol).join('\n')
  if (old === next) return
  let a = 0
  while (a < old.length && a < next.length && old[a] === next[a]) a++
  let b = 0
  while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++
  const changes: ChangeSpec = { from: a, to: old.length - b, insert: next.slice(a, next.length - b) }
  if (view) view.dispatch({ changes, userEvent: 'reload' })
  else d.state = state.update({ changes }).state
}

export const viewDoc = (v: EditorView): string | undefined => (v.dom as HTMLElement & { harnessPath?: string }).harnessPath

const saves = new WeakMap<Doc, Promise<void>>()
/** Write the tab's text to disk. A file an agent wrote since it was read asks first. A second save waits for
 *  the first one, else it takes the write of the first one for a change by another program. */
export function save(s: Session, path: string, force = false): Promise<void> {
  const d = s.docs.get(path)
  if (!d) return Promise.resolve()
  const next = (saves.get(d) ?? Promise.resolve()).then(() => writeTab(s, d, path, force))
  saves.set(d, next.catch(() => undefined))
  return next
}

async function writeTab(s: Session, d: Doc, path: string, force: boolean): Promise<void> {
  if (!d.state || !d.editable) return
  if (!force && d.stamp !== null) {
    const st = await window.harness.files.stamps(s.id, [path])
    const now = st.ok ? st.data[path] : null
    if (now !== null && now !== undefined && now !== d.stamp) {
      d.notice = {
        kind: 'warn',
        title: `${d.name} changed on disk while you edited`,
        text: 'Another program or an agent wrote this file. Your edits are not saved yet.',
        actions: [
          { label: 'Overwrite with mine', primary: true, run: () => { d.notice = null; void save(s, path, true) } },
          { label: 'Take the version on disk', run: () => { d.notice = null; void reload(s, path, true) } },
          { label: 'Cancel', cancel: true, run: () => { d.notice = null; emit(s) } },
        ],
      }
      emit(s)
      return
    }
  }
  const { doc } = d.state
  const r = await window.harness.files.write(s.id, path, textOf(d.state))
  if (!r.ok) return saveFailed(s, d, r.error)
  d.saved = doc
  d.dirty = !d.state.doc.eq(doc) // the person can type while the file is written
  d.notice = null
  const st = await window.harness.files.stamps(s.id, [path])
  d.stamp = st.ok ? (st.data[path] ?? null) : null
  say(`Saved ${d.name}`)
  emit(s)
  void refreshChanges(s)
}

/** The "Couldn't save" bar: the reason, and the three ways out of the mock. The text stays
 *  in the tab until the person picks one. */
function saveFailed(s: Session, d: Doc, reason: string): void {
  d.notice = {
    kind: 'err',
    title: `Couldn't save ${d.name}`,
    text: `${reason} Your changes are still in this tab.`,
    actions: [
      ...(reason === READ_ONLY ? [{ label: 'Make writable and save', primary: true, run: () => void makeWritable(s, d) }] : []),
      { label: 'Save a copy', primary: reason !== READ_ONLY, run: () => void saveCopy(s, d) },
      { label: 'Discard changes', run: () => discard(s, d) },
    ],
  }
  emit(s)
}

async function makeWritable(s: Session, d: Doc): Promise<void> {
  const r = await window.harness.files.makeWritable(s.id, d.path)
  if (!r.ok) return saveFailed(s, d, r.error)
  d.notice = null
  await save(s, d.path)
}

/** Write the tab's text beside the file, as `name.copy.ext` (or `name.copy-2.ext` when that
 *  is taken), open the copy, and give the tab back the text on disk. */
async function saveCopy(s: Session, d: Doc): Promise<void> {
  if (!d.state) return
  const slash = d.path.lastIndexOf('/')
  const dot = d.path.lastIndexOf('.')
  const [base, ext] = dot > slash + 1 ? [d.path.slice(0, dot), d.path.slice(dot)] : [d.path, '']
  const names = Array.from({ length: 20 }, (_, i) => `${base}.copy${i ? `-${i + 1}` : ''}${ext}`)
  const st = await window.harness.files.stamps(s.id, names)
  const name = st.ok ? names.find((n) => st.data[n] === null) : undefined
  if (!name) return saveFailed(s, d, st.ok ? 'Twenty copies of this file exist already.' : st.error)
  const r = await window.harness.files.write(s.id, name, textOf(d.state))
  if (!r.ok) return saveFailed(s, d, r.error)
  discard(s, d, false)
  await openFile(s, name)
  say(`Saved a copy as ${name.split('/').pop()}`)
}

/** Put the text on disk back in the tab: the person chose to lose the edits. */
function discard(s: Session, d: Doc, tell = true): void {
  d.notice = null
  replaceText(s, d, d.saved.sliceString(0, d.saved.length, d.eol))
  d.dirty = false
  emit(s)
  if (tell) say(`Discarded the changes in ${d.name}`)
}

/** Read a document from disk again. A clean tab takes the new text; a tab with edits keeps
 *  them unless `discard`. */
export async function reload(s: Session, path: string, discard = false): Promise<void> {
  const d = s.docs.get(path)
  if (!d) return
  const r = await window.harness.files.read(s.id, path)
  if (!r.ok) {
    const gone = s.changes?.files.some((f) => f.path === path && f.status === 'D') || /ENOENT|no such file/i.test(r.error)
    if (gone && d.dirty && !discard) {
      // The text in the tab is now the only copy: keep it, and let Save write the file again.
      d.saved = Text.empty
      d.stamp = null
      d.notice = {
        kind: 'warn',
        title: `${d.name} was deleted on disk`,
        text: 'Your unsaved text is still in this tab. Save writes the file again.',
        actions: [
          { label: 'Save', primary: true, run: () => void save(s, path) },
          { label: 'Close without saving', run: () => { d.notice = null; for (let i = s.groups.length - 1; i >= 0; i--) if (s.groups[i].tabs.includes(path)) closeTab(s, i, path, true) } },
        ],
      }
      emit(s)
      return
    }
    if (gone) {
      d.deleted = true
      d.editable = false
      d.saved = Text.empty
      d.dirty = false
      emit(s)
    }
    return
  }
  const st = await window.harness.files.stamps(s.id, [path])
  d.stamp = st.ok ? (st.data[path] ?? null) : null
  // A picture or a document: the viewer reads it again.
  if (r.data.text === null || !d.text) {
    d.size = r.data.size
    return emit(s)
  }
  d.deleted = false
  d.editable = true
  d.saved = textToDoc(r.data.text, d.eol)
  if (!d.dirty || discard) {
    replaceText(s, d, r.data.text)
    d.dirty = false
  }
  emit(s)
}

/* ── git ───────────────────────────────────────────────────────────────── */

const reading = new Map<Session, Promise<void>>()
/** Read what git says changed. A second call while one runs waits for it. With `again`, the read
 *  starts after the one that runs now: the caller changed something. */
export function refreshChanges(s: Session, again = false): Promise<void> {
  const now = reading.get(s)
  if (now) return again ? now.then(() => refreshChanges(s)) : now
  const next = readChanges(s).finally(() => reading.delete(s))
  reading.set(s, next)
  return next
}

async function readChanges(s: Session): Promise<void> {
  const before = s.changes
  const old = s.stamps
  const r = await window.harness.git.changes(s.id, before?.head ?? null)
  if (!r.ok) return
  s.changes = { ...r.data, commits: r.data.commits ?? before?.commits ?? [] }
  const paths = r.data.files.map((f) => f.path)
  const st = paths.length ? await window.harness.files.stamps(s.id, paths) : null
  s.stamps = st?.ok ? st.data : {}
  // A file that has no change any more starts again with its check mark.
  const changed = new Set(paths)
  for (const p of s.skip) if (!changed.has(p)) s.skip.delete(p)
  // A commit moves HEAD: every open document reads its HEAD text again.
  if (!before || before.head !== r.data.head || before.repository !== r.data.repository)
    await Promise.all([...s.docs.values()].filter((d) => d.text).map((d) => loadHead(s, d)))
  if (!before || JSON.stringify([before, old]) !== JSON.stringify([s.changes, s.stamps])) emit(s)
}

/** Follow git and the disk while a panel of the project shows: agents write while you read. */
const following = new Map<Session, { panels: number; timer: ReturnType<typeof setInterval> }>()
export function follow(s: Session): () => void {
  void refreshChanges(s)
  const f = following.get(s) ?? {
    panels: 0,
    timer: setInterval(() => {
      if (document.hidden) return
      void refreshChanges(s)
      void followDisk(s)
    }, 3000),
  }
  f.panels++
  following.set(s, f)
  return () => {
    if (--f.panels) return
    clearInterval(f.timer)
    following.delete(s)
  }
}

/** Show a file in the Changes tab: against the last commit, or as one commit left it. */
export async function look(s: Session, path: string, o: Partial<Look> = {}): Promise<void> {
  const next: Look = { from: 'HEAD', to: 'disk', at: 'first', ...o, path }
  // The last file that somebody asked for wins, also when an earlier one takes longer to read.
  s.wanted = next
  if (next.to === 'disk') {
    if (!s.changes) await refreshChanges(s)
    const d = s.docs.get(path)
    const loaded = d ? null : await loadDoc(s, path)
    if (d && !d.dirty) await followDoc(s, d)
    if (s.wanted !== next) return
    if (typeof loaded === 'string') next.error = loaded
    else if (loaded && !s.docs.has(path)) s.docs.set(path, loaded)
  }
  s.wanted = null
  const before = s.look?.path
  s.look = next
  if (before && before !== path) drop(s, before)
  emit(s)
}

/** Show a change, and the Changes tab with it. The workspace moves its stage. */
export function showChange(s: Session, path: string, o: Partial<Look> = {}): void {
  s.listed = 'changes'
  void look(s, path, o)
  useStore.getState().set('pendingTool', 'changes')
}

/** The commits of a file, in the list of the Changes tab. */
export function showHistory(s: Session, path: string): void {
  showChange(s, path)
  s.listed = 'history'
  s.lineHistory = null
}

/** A document that no panel followed for a while: read it again when its file changed. */
async function followDoc(s: Session, d: Doc): Promise<void> {
  const r = await window.harness.files.stamps(s.id, [d.path])
  if (r.ok && (r.data[d.path] ?? null) !== d.stamp) await reload(s, d.path)
}

/** Look at the files on screen: a clean tab follows a write from outside; a tab with edits
 *  says the file changed. */
export async function followDisk(s: Session): Promise<void> {
  const shown = [...new Set([...s.groups.map((g) => g.cur), s.look?.to === 'disk' ? s.look.path : null].filter((p): p is string => !!p))]
    .map((p) => s.docs.get(p))
    .filter((d): d is Doc => !!d && !d.deleted)
  if (!shown.length) return
  const r = await window.harness.files.stamps(s.id, shown.map((d) => d.path))
  if (!r.ok) return
  for (const d of shown) {
    const now = r.data[d.path]
    if (now === undefined || now === d.stamp) continue
    if (now === null) {
      await reload(s, d.path)
      continue
    }
    if (!d.dirty) await reload(s, d.path)
    else if (!d.notice) {
      d.stamp = now
      d.notice = {
        kind: 'warn',
        title: `${d.name} changed on disk while you edited`,
        text: 'Your edits are not saved yet. Choose which text to keep.',
        actions: [
          { label: 'Keep mine', primary: true, cancel: true, run: () => { d.notice = null; emit(s) } },
          { label: 'Take the version on disk', run: () => { d.notice = null; void reload(s, d.path, true) } },
        ],
      }
      emit(s)
    }
  }
}

export const signature = (s: Session, path: string): string => String(s.stamps[path] ?? 'gone')
export const isReviewed = (s: Session, path: string): boolean => s.reviewed[path] === signature(s, path)
export function setReviewed(s: Session, paths: string[], on: boolean): void {
  for (const p of paths) {
    if (on) s.reviewed[p] = signature(s, p)
    else delete s.reviewed[p]
  }
  save_pref(`editor.reviewed:${s.id}`, s.reviewed)
  emit(s)
}

/** Put the HEAD lines of one change back in the file on disk, then show the result. */
export async function revertHunk(s: Session, path: string, h: Range): Promise<boolean> {
  const d = s.docs.get(path)
  if (!d) return false
  if (d.dirty) {
    warn(`Save or undo your edits in ${d.name} first.`)
    return false
  }
  const before = d.head ?? []
  const now = savedLines(d)
  const text = d.saved.sliceString(0, d.saved.length, d.eol)
  const r = await window.harness.git.revertHunk(s.id, path, { ...h, old: before.slice(h.a0, h.a1), now: now.slice(h.b0, h.b1) })
  if (!r.ok) {
    d.notice = {
      kind: 'err',
      title: 'Harness did not undo this change',
      text: `${r.error} You now see the file as it is.`,
      actions: [{ label: 'Dismiss', primary: true, cancel: true, run: () => { d.notice = null; emit(s) } }],
    }
    await reload(s, path)
    await refreshChanges(s, true)
    emit(s)
    return false
  }
  await reload(s, path)
  await refreshChanges(s, true)
  const after = d.saved.sliceString(0, d.saved.length, d.eol)
  say(`${d.name} has its old text back here`, { label: 'Take it back', run: () => void undoRevert(s, path, text, after) })
  return true
}

/** The Undo of a revert: the text before it goes back on disk, unless the file changed since. */
async function undoRevert(s: Session, path: string, before: string, after: string): Promise<void> {
  const name = path.split('/').pop()
  const r = await window.harness.files.read(s.id, path)
  if (!r.ok || r.data.text !== after) return warn(`${name} changed since then, so Harness left it as it is.`)
  const w = await window.harness.files.write(s.id, path, before)
  if (!w.ok) return warn(w.error)
  if (s.docs.has(path)) await reload(s, path)
  await refreshChanges(s, true)
  say(`The change is in ${name} again`)
}

/** True when a file has edits that are not saved, and the action would lose them. It tells the user. */
export function unsaved(s: Session, has: (path: string) => boolean): boolean {
  const d = [...s.docs.values()].find((x) => x.dirty && has(x.path))
  if (d) warn(`Save or undo your edits in ${d.name} first.`)
  return !!d
}

export async function revertFile(s: Session, path: string): Promise<void> {
  if (unsaved(s, (p) => p === path)) return
  const r = await window.harness.git.revertFile(s.id, path)
  if (!r.ok) return warn(r.error)
  const d = s.docs.get(path)
  await refreshChanges(s, true)
  if (d && s.changes?.repository && d.headKnown && d.head === null) {
    // A new file is gone from disk: its tabs close.
    for (let i = s.groups.length - 1; i >= 0; i--) if (s.groups[i].tabs.includes(path)) closeTab(s, i, path, true)
  } else if (d) {
    d.dirty = false
    await reload(s, path, true)
  }
  say(`${path.split('/').pop()} is as in the last commit`)
  emit(s)
}

export async function showLineHistory(s: Session, path: string, line: number): Promise<void> {
  showHistory(s, path)
  s.lineHistory = { path, line, list: null }
  emit(s)
  const r = await window.harness.git.lineHistory(s.id, path, line, line)
  if (s.lineHistory?.path !== path || s.lineHistory.line !== line) return
  s.lineHistory = { path, line, list: r.ok ? r.data : [] }
  if (!r.ok) warn(r.error)
  emit(s)
}

export function ago(iso: string): string {
  const min = Math.max(0, (Date.now() - new Date(iso).getTime()) / 60000)
  const n = (v: number, one: string, many: string): string => `${Math.floor(v)} ${Math.floor(v) === 1 ? one : many} ago`
  if (min < 1) return 'just now'
  if (min < 60) return `${Math.floor(min)} min ago`
  if (min < 60 * 24) return `${Math.floor(min / 60)} h ago`
  if (min < 60 * 24 * 14) return n(min / 1440, 'day', 'days')
  if (min < 60 * 24 * 60) return n(min / 10080, 'week', 'weeks')
  if (min < 60 * 24 * 365) return n(min / 43200, 'month', 'months')
  return n(min / 525600, 'year', 'years')
}
