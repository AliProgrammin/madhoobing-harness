// Cmd K: one list of the projects, the chats and the slices of all projects, the actions of the app,
// and the folders and files of the open project. Pure, so the order is testable.

import { CAPTAIN } from '@shared/captain'

export type HitKind = 'project' | 'chat' | 'slice' | 'action' | 'folder' | 'file'

export interface Hit {
  kind: HitKind
  /** The project id, the chat key, the absolute path of the slice, the id of the action, or the path of
   *  the folder or the file. */
  id: string
  /** Empty for an action of the app. */
  projectId: string
  label: string
  sub: string
  /** The agent of a chat, for its icon. */
  agent?: string
}

export interface Searchable {
  projects: { id: string; name: string }[]
  chats: { key: string; projectId: string; title: string; agent?: string }[]
  slices: { path: string; projectId: string; title: string; state: string }[]
  actions: { id: string; label: string }[]
  /** The open project, and the paths of its files relative to its root. */
  projectId: string | null
  files: string[]
  /** The files that the user opened last, newest first. */
  recent: string[]
}

const WEIGHT: Record<HitKind, number> = { project: 0, chat: 1, slice: 2, action: 3, folder: 4, file: 5 }

/** The folders that hold the files, each one time: `a/b/c.ts` gives `a` and `a/b`. */
export function foldersOf(files: string[]): string[] {
  const out = new Set<string>()
  for (const f of files) {
    let at = f.lastIndexOf('/')
    while (at > 0) {
      const dir = f.slice(0, at)
      if (out.has(dir)) break
      out.add(dir)
      at = dir.lastIndexOf('/')
    }
  }
  return [...out]
}

const nameOf = (p: string): string => p.slice(p.lastIndexOf('/') + 1)

/** How well a name and its path match the words typed: 0 is the same name, 1 a name that
 *  starts with them, 2 a name that holds them, 3 a path that holds them, and -1 no match. */
export function score(name: string, path: string, query: string): number {
  const q = query.trim().toLowerCase()
  if (!q) return 3
  const n = name.toLowerCase()
  if (n === q) return 0
  if (n.startsWith(q)) return 1
  if (n.includes(q)) return 2
  if (path.toLowerCase().includes(q)) return 3
  // Each word somewhere in the path, in any order: "chat ledger", "todo tickets".
  const words = q.split(/\s+/)
  const hay = path.toLowerCase()
  return words.length > 1 && words.every((w) => hay.includes(w)) ? 4 : -1
}

/** The hits for what was typed, best first. With nothing typed: the recent files, as in VS Code, then the
 *  projects, the chats and the actions.
 *  A better match comes first; on a tie a project, then a chat, a slice, an action, a folder, a file;
 *  then the shorter path. */
export function search(from: Searchable, query: string, limit = 60): Hit[] {
  const nameById = new Map(from.projects.map((p) => [p.id, p.name]))
  const nameFor = (id: string): string => nameById.get(id) ?? 'a project'
  const typed = query.trim()
  const all: Hit[] = [
    ...from.projects.map((p) => ({ kind: 'project' as const, id: p.id, projectId: p.id, label: p.name, sub: p.id === CAPTAIN ? 'Talks to all projects' : 'Project' })),
    ...from.chats.map((c) => ({ kind: 'chat' as const, id: c.key, projectId: c.projectId, label: c.title, sub: `Chat in ${nameFor(c.projectId)}`, agent: c.agent })),
    ...from.actions.map((a) => ({ kind: 'action' as const, id: a.id, projectId: '', label: a.label, sub: 'Action' })),
  ]
  if (typed) for (const s of from.slices) all.push({ kind: 'slice', id: s.path, projectId: s.projectId, label: s.title, sub: `Slice in ${nameFor(s.projectId)} · ${s.state}` })
  if (from.projectId && typed) {
    const where = nameFor(from.projectId)
    for (const d of foldersOf(from.files)) all.push({ kind: 'folder', id: d, projectId: from.projectId, label: nameOf(d), sub: `Folder in ${where} · ${d}` })
    for (const f of from.files) all.push({ kind: 'file', id: f, projectId: from.projectId, label: nameOf(f), sub: `File in ${where} · ${f}` })
  }
  const recent: Hit[] = typed || !from.projectId ? [] : from.recent.slice(0, 6).map((f) => ({ kind: 'file', id: f, projectId: from.projectId!, label: nameOf(f), sub: `Recent file · ${f}` }))
  const pathOf = (h: Hit): string => (h.kind === 'folder' || h.kind === 'file' ? h.id : h.kind === 'chat' || h.kind === 'slice' ? `${h.label} ${nameFor(h.projectId)}` : h.label)
  const found = all
    .map((h) => ({ h, s: score(h.label, pathOf(h), typed) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || WEIGHT[a.h.kind] - WEIGHT[b.h.kind] || (typed ? pathOf(a.h).length - pathOf(b.h).length : 0))
    .map((x) => x.h)
  return [...recent, ...found].slice(0, limit)
}
