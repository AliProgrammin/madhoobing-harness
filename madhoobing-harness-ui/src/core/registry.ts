// Which projects this machine knows about. A tiny JSON file in userData - the projects
// themselves stay the source of truth for everything inside them.
import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { Project } from '../shared/types.js'
import { isProject, NOT_A_PROJECT } from './project.js'
import { host } from './host.js'
import { captain } from './captain.js'
import { CAPTAIN } from '../shared/captain.js'

function file(): string {
  return path.join(host().userData, 'projects.json')
}

function idFor(dir: string): string {
  return crypto.createHash('sha1').update(path.resolve(dir)).digest('hex').slice(0, 10)
}

async function saved(): Promise<Project[]> {
  try {
    const raw = JSON.parse(await fs.readFile(file(), 'utf8'))
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

export async function list(): Promise<Project[]> {
  // A folder that moved or was deleted stops being listed rather than erroring later.
  return (await saved()).filter((p) => existsSync(p.path))
}

/** The order of the user. A project that the list does not show now, such as one on a disk that is
 *  not connected, stays after the project that it followed. */
export async function order(ids: string[]): Promise<void> {
  const all = await saved()
  const wanted = Array.isArray(ids) ? ids : []
  let last = -1
  const place = new Map(all.map((p) => {
    const at = wanted.indexOf(p.id)
    if (at >= 0) last = at
    return [p.id, at >= 0 ? at : last + 0.5]
  }))
  await save([...all].sort((a, b) => place.get(a.id)! - place.get(b.id)!))
}

async function save(projects: Project[]): Promise<void> {
  await fs.mkdir(path.dirname(file()), { recursive: true })
  await fs.writeFile(file(), JSON.stringify(projects, null, 2))
}

export async function add(dir: string): Promise<Project> {
  const resolved = path.resolve(dir)
  if (!isProject(resolved)) throw new Error(NOT_A_PROJECT)
  const hidden = await hiddenProjects()
  if (hidden.includes(resolved)) await writePref('hiddenProjects', hidden.filter((p) => p !== resolved))
  const projects = await list()
  const existing = projects.find((p) => p.path === resolved)
  if (existing) return existing

  const project: Project = { id: idFor(resolved), name: path.basename(resolved), path: resolved, addedAt: Date.now() }
  await save([...projects, project])
  return project
}

/** The projects that the user removed since the app started, with their place in the list. */
const removals = new Map<string, { project: Project; at: number }>()

/** Undo of a remove: the project goes back to its place. */
export async function restore(id: string): Promise<Project> {
  const gone = removals.get(id)
  if (!gone || !existsSync(gone.project.path)) throw new Error('This project is not there any more.')
  const projects = await list()
  await writePref('hiddenProjects', (await hiddenProjects()).filter((p) => p !== gone.project.path))
  if (!projects.some((p) => p.id === id)) await save([...projects.slice(0, gone.at), gone.project, ...projects.slice(gone.at)])
  removals.delete(id)
  return gone.project
}

export async function remove(id: string): Promise<void> {
  const projects = await list()
  const removed = projects.find((p) => p.id === id)
  if (removed) removals.set(id, { project: removed, at: projects.indexOf(removed) })
  if (removed) await writePref('hiddenProjects', [...new Set([...(await hiddenProjects()), removed.path])])
  await save(projects.filter((p) => p.id !== id))
}

async function hiddenProjects(): Promise<string[]> {
  const hidden = (await readPrefs()).hiddenProjects
  return Array.isArray(hidden) ? hidden.filter((p): p is string => typeof p === 'string') : []
}

/** Everything under a folder that looks like a harness project, one level deep. Adding a
 *  workspace root beats adding fifteen projects by hand. */
export async function scan(root: string): Promise<Project[]> {
  const found: Project[] = []
  const hidden = new Set(await hiddenProjects())
  let entries: string[] = []
  try {
    entries = await fs.readdir(root)
  } catch {
    return found
  }
  for (const name of entries) {
    if (name.startsWith('.')) continue
    const dir = path.join(root, name)
    if (hidden.has(path.resolve(dir))) continue
    try {
      if (!(await fs.stat(dir)).isDirectory()) continue
    } catch {
      continue
    }
    if (isProject(dir)) found.push(await add(dir))
  }
  return found
}

export async function get(id: string): Promise<Project | undefined> {
  if (id === CAPTAIN) return captain() ?? undefined
  return (await list()).find((p) => p.id === id)
}

// ─────────────────────────────────────────── preferences

function prefsFile(): string {
  return path.join(host().userData, 'preferences.json')
}

async function readPrefs(): Promise<Record<string, unknown>> {
  try {
    const raw = JSON.parse(await fs.readFile(prefsFile(), 'utf8'))
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

/** One key at a time, the rest kept: two preferences share the file now. */
async function writePref(key: string, value: unknown): Promise<void> {
  const prefs = { ...(await readPrefs()), [key]: value }
  await fs.mkdir(path.dirname(prefsFile()), { recursive: true })
  await fs.writeFile(prefsFile(), JSON.stringify(prefs, null, 2))
}

/** Where a page opens: false is the browser of the app, true is the default browser of the
 *  machine. */
export async function browserOutside(): Promise<boolean> {
  return (await readPrefs()).browserOutside === true
}

export async function setBrowserOutside(on: boolean): Promise<boolean> {
  await writePref('browserOutside', on === true)
  return on === true
}

/** A finished agent shows a notification. Off until the
 *  user turns it on: by default only a wait on the user shows one. */
export async function notifyFinished(): Promise<boolean> {
  return (await readPrefs()).notifyFinished === true
}

export async function setNotifyFinished(on: boolean): Promise<boolean> {
  await writePref('notifyFinished', on === true)
  return on === true
}
