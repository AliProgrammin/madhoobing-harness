// The invoke channels every host answers, as one table. The desktop app's IPC layer walks
// it and adds the channels only it can answer - folder dialogs, the browser view, the OS
// theme; a web server walks the same table.
import * as registry from './registry.js'
import * as factoryApi from './factory.js'
import * as herdr from './herdr.js'
import * as files from './files.js'
import * as git from './git.js'
import * as terminal from './terminal.js'
import * as lavish from './lavish.js'
import { watch, unwatch } from './watch.js'
import { host } from './host.js'
import type { Attention, Behind, Project, Status } from '../shared/types.js'

export type Handler = (...args: any[]) => unknown

async function project(id: string): Promise<Project> {
  const p = await registry.get(id)
  if (!p) throw new Error('Unknown project')
  return p
}

/* ── what needs you ────────────────────────────────────────────────────────
   Three sources, all real: herdr says a pane is blocked, a ticket sits in review
   waiting on a look, or the board is empty and wants a decision. */
async function attention(): Promise<Attention[]> {
  const out: Attention[] = []
  for (const p of await registry.list()) {
    const state = await projectState(p.id).catch(() => null)
    if (!state) continue
    if (state.agent === 'blocked') {
      const pane = state.panes.find((x) => x.state === 'blocked')
      out.push({
        id: `${p.id}:blocked`,
        projectId: p.id,
        kind: 'blocked',
        title: pane?.message || 'An agent is waiting on an answer',
        meta: `${p.name} · ${pane?.title ?? 'pane'} blocked`,
        ticket: state.next?.item ?? null,
      })
    }
    for (const t of state.tickets.filter((t) => t.status === 'in-review')) {
      out.push({
        id: `${p.id}:${t.id}`,
        projectId: p.id,
        kind: 'review',
        title: t.title,
        meta: `${p.name} · ${t.id} in review`,
        ticket: t.id,
      })
    }
  }
  return out
}

async function projectState(id: string) {
  const p = await project(id)
  watch(p.id, p.path)
  const state = await factoryApi.readProject(p.id, p.path)
  try {
    const panes = await herdr.panesFor(p.path, p.name)
    return { ...state, panes, agent: herdr.rollup(panes) }
  } catch {
    return state
  }
}

export function handlers(): Record<string, Handler> {
  const cli = (): string => host().harnessCli
  return {
    'projects:list': () => registry.list(),
    'projects:remove': (id: string) => registry.remove(id),
    'projects:uninstallPlan': async (id: string) => factoryApi.uninstallPlan(cli(), (await project(id)).path),
    'projects:uninstall': async (id: string) => {
      const p = await project(id)
      // The CLI does the deleting, as it does every other write to .factory.
      const removed = await factoryApi.uninstall(cli(), p.path)
      await registry.remove(id)
      unwatch(id)
      terminal.detach(id)
      return removed
    },
    // Which projects are on an older harness than the app's, and what each one lacks.
    // Answered for the whole list at once, because the dashboard asks about every lane at
    // the same moment. Carries whether the user already said "not now" to this version.
    'projects:behind': async () => {
      const [projects, notNow] = await Promise.all([registry.list(), registry.notNow()])
      const stale = await Promise.all(projects.map((p) => factoryApi.behind(cli(), p.path)))
      const out: Record<string, Behind> = {}
      projects.forEach((p, i) => {
        const b = stale[i]
        if (b) out[p.id] = { ...b, notNow: notNow[p.id] === b.latest }
      })
      return out
    },
    'projects:update': async (id: string, dryRun = false) =>
      factoryApi.update(cli(), (await project(id)).path, dryRun),
    'projects:dirty': async (id: string) => factoryApi.dirtyFiles((await project(id)).path),
    'projects:notNow': (id: string, version: number) => registry.setNotNow(id, version),
    'projects:skills': (template?: string) => factoryApi.harnessSkills(cli(), template),
    // Which optional skills a NEW project starts with is this app's preference, not the
    // harness's - the harness has no idea this window exists, and must not grow a global
    // config to serve it. Per project, the CLI stays the only writer.
    'skills:defaults': () => registry.skillDefaults(),
    'skills:setDefaults': (names: string[]) => registry.setSkillDefaults(names),
    'skills:of': async (id: string) => factoryApi.projectSkills(cli(), (await project(id)).path),
    'skills:drift': async (id: string) => factoryApi.skillDrift(cli(), (await project(id)).path),
    'skills:set': async (id: string, name: string, on: boolean) =>
      factoryApi.setSkill(cli(), (await project(id)).path, name, on),
    'projects:init': async (dir: string, kind: string, withSkills: string[] = []) => {
      const skipped = await factoryApi.initProject(cli(), dir, kind, withSkills)
      const p = await registry.add(dir)
      let workspace = ''
      try {
        workspace = await herdr.ensureWorkspace(dir, p.name)
      } catch {
        /* herdr may be off; the project is still adopted */
      }
      return { project: p, skipped, workspace }
    },
    'projects:create': async (parent: string, name: string, kind: string, withSkills: string[] = []) => {
      const made = await factoryApi.createProject(cli(), parent, name, kind, withSkills)
      const p = await registry.add(made)
      // Ready to work in, not merely created: a repository, and its checks runnable.
      const steps = await factoryApi.prepareProject(made)
      let workspace = ''
      try {
        workspace = await herdr.ensureWorkspace(made, p.name)
      } catch {
        /* herdr may be off; the project is still ready */
      }
      return { project: p, steps, workspace }
    },
    'project:state': (id: string) => projectState(id),
    'project:attention': () => attention(),

    'ticket:move': async (id: string, ticket: string, to: Status) =>
      factoryApi.moveTicket((await project(id)).path, ticket, to),
    'ticket:new': async (id: string, title: string, type: string) =>
      factoryApi.newTicket((await project(id)).path, title, type),
    'ticket:evidence': async (id: string, ticket: string) =>
      factoryApi.ticketEvidence((await project(id)).path, ticket),

    'git:status': async (id: string) => git.status((await project(id)).path),
    'git:diff': async (id: string, rel: string, staged: boolean) => git.diff((await project(id)).path, rel, staged),
    'git:stage': async (id: string, paths: string[]) => git.stage((await project(id)).path, paths),
    'git:unstage': async (id: string, paths: string[]) => git.unstage((await project(id)).path, paths),
    'git:commit': async (id: string, message: string, token: string) => git.commit((await project(id)).path, message, token),

    'files:tree': async (id: string) => files.tree((await project(id)).path),
    'files:read': async (id: string, rel: string) => files.read((await project(id)).path, rel),
    'files:write': async (id: string, rel: string, text: string) =>
      files.write((await project(id)).path, rel, text),
    'files:pasteImage': async (id: string, dataUrl: string) => files.savePastedImage((await project(id)).path, dataUrl),
    'files:artifacts': async (id: string) => files.artifacts((await project(id)).path),
    'files:office': async (id: string, rel: string) => files.office((await project(id)).path, rel),
    'files:createCredentials': async (id: string) => factoryApi.createCredentials((await project(id)).path),

    'lavish:sessions': async () => {
      const projects = await registry.list()
      return lavish.sessions(projects.map((p) => ({ id: p.id, path: p.path })))
    },
    'lavish:end': (file: string) => lavish.end(file),

    'herdr:status': () => ({
      running: terminal.installed(),
      installed: terminal.installed(),
      socket: herdr.socketPath(),
    }),
    'terminal:open': async (id: string, cols: number, rows: number) => {
      const p = await project(id)
      return terminal.open(p.id, p.path, p.name, cols, rows)
    },
    'terminal:write': (id: string, data: string) => {
      terminal.write(id, data)
      return true
    },
    'terminal:resize': (id: string, cols: number, rows: number) => {
      terminal.resize(id, cols, rows)
      return true
    },
    'terminal:scrollSettings': () => terminal.scrollSettings(),
    'terminal:configureScrolling': () => terminal.configureScrolling(),
    'herdr:pane': (paneId: string) => herdr.readPane(paneId),
    'herdr:panes': async () => {
      const projects = await registry.list()
      return herdr.panesByProject(projects.map((p) => ({ id: p.id, path: p.path, name: p.name })))
    },
    'herdr:send': (paneId: string, text: string) => herdr.sendKeys(paneId, text),
    'herdr:workspace': async (id: string) => {
      const p = await project(id)
      return herdr.ensureWorkspace(p.path, p.name)
    },
    'herdr:newPane': async (id: string) => {
      const p = await project(id)
      return herdr.newPane(p.path, p.name)
    },
    'herdr:startAgent': (paneId: string, kind: string) => herdr.startAgent(paneId, kind),
  }
}
