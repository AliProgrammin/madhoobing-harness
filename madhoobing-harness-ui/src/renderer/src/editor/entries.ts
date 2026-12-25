// New files and folders, other names, and the Trash, for the tree of Files. Open tabs follow a rename.
// Nothing here loses text: a file with edits that are not saved is saved first.
import { closeTab, dirOf, emit, loadDoc, nameOf, openFile, refreshChanges, say, showSide, unsaved, warn, type Session } from './model'

/** The name field that shows in the tree: for something new in the folder `dir`, or for the new name
 *  of `path`. */
export interface Naming {
  kind: 'file' | 'folder' | 'rename'
  dir: string
  path: string
}

const join = (dir: string, name: string): string => (dir ? `${dir}/${name}` : name)
const under = (path: string, top: string): boolean => path === top || path.startsWith(`${top}/`)

/** Each folder from the project down to this one: `a/b` gives `a` and `a/b`. */
export const chain = (dir: string): string[] => (dir ? dir.split('/').map((_, i, all) => all.slice(0, i + 1).join('/')) : [])

export function askNew(s: Session, kind: 'file' | 'folder', dir: string): void {
  for (const d of chain(dir)) s.open.add(d)
  s.naming = { kind, dir, path: '' }
  showSide(s, 'explorer')
}

export function askRename(s: Session, path: string): void {
  if (unsaved(s, (p) => under(p, path))) return
  s.naming = { kind: 'rename', dir: dirOf(path), path }
  showSide(s, 'explorer')
}

/** Do what the name field asks for. An empty name does nothing. It gives the folder to read again, or
 *  null when nothing changed. After a refusal the field stays, so that the user can correct the name;
 *  it goes when the user left it (`away`). */
export async function finishNaming(s: Session, typed: string, away: boolean): Promise<string | null> {
  const n = s.naming
  const name = typed.trim().replace(/^\/+|\/+$/g, '')
  if (!n) return null
  if (!name || (n.path && name === nameOf(n.path))) {
    s.naming = null
    emit(s)
    return null
  }
  const to = join(n.dir, name)
  const r = n.kind === 'rename' ? await window.harness.files.rename(s.id, n.path, to) : await window.harness.files.create(s.id, to, n.kind === 'folder')
  if (!r.ok) {
    warn(r.error)
    if (away) s.naming = null
    emit(s)
    return null
  }
  s.naming = null
  if (n.kind === 'rename') await moveTabs(s, n.path, to)
  else if (n.kind === 'file') await openFile(s, to, { line: 1 })
  s.at = n.kind === 'folder' ? to : dirOf(to)
  emit(s)
  void refreshChanges(s, true)
  return n.kind === 'folder' ? to : dirOf(to)
}

/** The tabs, the open folders and the list of recent files go to the new name. */
async function moveTabs(s: Session, from: string, to: string): Promise<void> {
  const moved = (p: string): string => (under(p, from) ? to + p.slice(from.length) : p)
  for (const d of [...s.docs.values()].filter((x) => under(x.path, from))) {
    const next = await loadDoc(s, moved(d.path))
    s.docs.delete(d.path)
    if (typeof next !== 'string') s.docs.set(next.path, next)
  }
  for (const g of s.groups) {
    g.tabs = g.tabs.map(moved).filter((p) => s.docs.has(p))
    g.modes = Object.fromEntries(Object.entries(g.modes).map(([p, mode]) => [moved(p), mode]))
    g.loose = g.loose ? moved(g.loose) : null
    g.cur = g.cur && s.docs.has(moved(g.cur)) ? moved(g.cur) : (g.tabs[0] ?? null)
  }
  s.open = new Set([...s.open].map(moved))
  s.recent = s.recent.map(moved)
  if (s.look && under(s.look.path, from)) s.look = null
}

/** Put a file or a folder in the Trash of the computer. It can come back from there. True when it is gone. */
export async function trash(s: Session, path: string): Promise<boolean> {
  if (unsaved(s, (p) => under(p, path))) return false
  const r = await window.harness.files.trash(s.id, path)
  if (!r.ok) {
    warn(r.error)
    return false
  }
  for (let i = s.groups.length - 1; i >= 0; i--) for (const p of (s.groups[i]?.tabs ?? []).filter((x) => under(x, path))) closeTab(s, i, p, true)
  s.recent = s.recent.filter((p) => !under(p, path))
  if (under(s.at, path)) s.at = dirOf(path)
  if (s.look && under(s.look.path, path)) s.look = null
  say(`${nameOf(path)} is in the Trash`)
  emit(s)
  void refreshChanges(s, true)
  return true
}
