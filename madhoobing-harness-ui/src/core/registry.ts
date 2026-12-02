// Which projects this machine knows about. A tiny JSON file in userData - the projects
// themselves stay the source of truth for everything inside them.
import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { BackupAgent, Layout, Project } from '../shared/types.js'
import { BACKUP_AGENTS, KIND_COLORS } from '../shared/types.js'
import { isProject, readKind } from './factory.js'
import { host } from './host.js'

function file(): string {
  return path.join(host().userData, 'projects.json')
}

function idFor(dir: string): string {
  return crypto.createHash('sha1').update(path.resolve(dir)).digest('hex').slice(0, 10)
}

export async function list(): Promise<Project[]> {
  try {
    const raw = JSON.parse(await fs.readFile(file(), 'utf8'))
    // A folder that moved or was deleted stops being listed rather than erroring later.
    return (Array.isArray(raw) ? raw : []).filter((p: Project) => existsSync(p.path))
  } catch {
    return []
  }
}

async function save(projects: Project[]): Promise<void> {
  await fs.mkdir(path.dirname(file()), { recursive: true })
  await fs.writeFile(file(), JSON.stringify(projects, null, 2))
}

export async function add(dir: string): Promise<Project> {
  const resolved = path.resolve(dir)
  if (!isProject(resolved)) throw new Error('That folder has no .factory/tickets tree.')
  const hidden = await hiddenProjects()
  if (hidden.includes(resolved)) await writePref('hiddenProjects', hidden.filter((p) => p !== resolved))
  const projects = await list()
  const existing = projects.find((p) => p.path === resolved)
  if (existing) return existing

  const kind = await readKind(resolved)
  const project: Project = {
    id: idFor(resolved),
    name: path.basename(resolved),
    path: resolved,
    kind,
    color: KIND_COLORS[kind] || KIND_COLORS.default,
    addedAt: Date.now(),
  }
  await save([...projects, project])
  return project
}

export async function remove(id: string): Promise<void> {
  const projects = await list()
  const removed = projects.find((p) => p.id === id)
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
  return (await list()).find((p) => p.id === id)
}

// ─────────────────────────────────────────── preferences

/** Which optional skills a new project starts with. A preference of this app, kept beside
 *  the project list rather than inside the harness: the harness has to keep working with no
 *  window open, so it cannot depend on anything stored here. */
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

/** A finished agent, or a feature that is ready to try, shows a notification. Off until the
 *  user turns it on: by default only a wait on the user shows one. */
export async function notifyFinished(): Promise<boolean> {
  return (await readPrefs()).notifyFinished === true
}

export async function setNotifyFinished(on: boolean): Promise<boolean> {
  await writePref('notifyFinished', on === true)
  return on === true
}

export async function layout(): Promise<Layout> {
  const raw = (await readPrefs()).layout as Partial<Layout> | undefined
  return {
    columnWidth: typeof raw?.columnWidth === 'number' ? raw.columnWidth : null,
    columnFolded: typeof raw?.columnFolded === 'boolean' ? raw.columnFolded : null,
    lastProject: typeof raw?.lastProject === 'string' ? raw.lastProject : null,
  }
}

/** Change some keys of the layout and keep the others. */
export async function setLayout(change: Partial<Layout>): Promise<Layout> {
  const next = { ...(await layout()) }
  if (typeof change?.columnWidth === 'number' && Number.isFinite(change.columnWidth)) next.columnWidth = Math.round(change.columnWidth)
  if (typeof change?.columnFolded === 'boolean') next.columnFolded = change.columnFolded
  if (typeof change?.lastProject === 'string') next.lastProject = change.lastProject
  await writePref('layout', next)
  return next
}

/** The app's terminals start with the sidebar of herdr hidden: the projects column shows the
 *  projects already. On until the user turns it off. */
export async function herdrSidebarHidden(): Promise<boolean> {
  return (await readPrefs()).herdrSidebarHidden !== false
}

export async function setHerdrSidebarHidden(on: boolean): Promise<boolean> {
  await writePref('herdrSidebarHidden', on === true)
  return on === true
}

export async function skillDefaults(): Promise<string[]> {
  const raw = await readPrefs()
  return Array.isArray(raw.skills) ? raw.skills.map(String) : []
}

export async function setSkillDefaults(names: string[]): Promise<string[]> {
  const clean = [...new Set(names.map(String))]
  await writePref('skills', clean)
  return clean
}

/** Which harness version each project's user said "not now" to. The question is asked once
 *  per version: a newer harness asks again, because the gap only widens. */
export async function notNow(): Promise<Record<string, number>> {
  const raw = (await readPrefs()).notNow
  return raw && typeof raw === 'object' ? (raw as Record<string, number>) : {}
}

export async function setNotNow(id: string, version: number): Promise<void> {
  await writePref('notNow', { ...(await notNow()), [id]: version })
}

/** Each project's ordered backup agents: who takes the work when a session hits its usage
 *  limit. A preference of this app, like the skill defaults - the harness works without it. */
async function allBackups(): Promise<Record<string, BackupAgent[]>> {
  const raw = (await readPrefs()).backups
  return raw && typeof raw === 'object' ? (raw as Record<string, BackupAgent[]>) : {}
}

export async function backups(id: string): Promise<BackupAgent[]> {
  return (await allBackups())[id] ?? []
}

export async function setBackups(id: string, list: BackupAgent[]): Promise<BackupAgent[]> {
  const clean = list.map((b) => {
    if (!BACKUP_AGENTS.includes(b?.agent)) throw new Error(`Unknown backup agent ${JSON.stringify(b?.agent)}.`)
    return { agent: b.agent, account: String(b.account ?? '').trim() }
  })
  await writePref('backups', { ...(await allBackups()), [id]: clean })
  return clean
}
