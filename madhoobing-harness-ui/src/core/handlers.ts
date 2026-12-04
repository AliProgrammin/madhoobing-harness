// The invoke channels every host answers, as one table. The desktop app's IPC layer walks
// it and adds the channels only it can answer - folder dialogs, the browser view, the OS
// theme; a web server walks the same table.
import * as registry from './registry.js'
import * as factoryApi from './factory.js'
import * as herdr from './herdr.js'
import * as files from './files.js'
import * as git from './git.js'
import * as terminal from './terminal.js'
import * as checks from './checks.js'
import * as backup from './backup.js'
import * as plannotator from './plannotator.js'
import { watch, unwatch } from './watch.js'
import * as notify from './notify.js'
import * as wake from './wake.js'
import { host } from './host.js'
import type { Attention, BackupAgent, Behind, Project, Status } from '../shared/types.js'
import { attentionOf } from '../shared/attention.js'
import type { Hunk } from '../shared/git.js'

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
  const projects = await registry.list()
  const states = await Promise.all(projects.map(async (p) => [p.id, await projectState(p.id).catch(() => null)] as const))
  return attentionOf(projects, Object.fromEntries(states.filter((entry) => entry[1] !== null)) as Record<string, Awaited<ReturnType<typeof projectState>>>)
}

async function projectState(id: string) {
  const p = await project(id)
  watch(p.id, p.path)
  const state = { ...(await factoryApi.readProject(p.id, p.path)), limitWait: backup.limitWait(p.id), answered: wake.answeredWait(p.id) }
  try {
    const panes = await herdr.panesFor(p.path, p.name)
    const full = { ...state, panes, agent: herdr.rollup(panes) }
    void notify.observe(p, full)
    return full
  } catch {
    void notify.observe(p, state, false)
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
      notify.forget(id)
      wake.forget(id)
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
    'browser:outside': () => registry.browserOutside(),
    'browser:setOutside': (on: boolean) => registry.setBrowserOutside(on),
    'skills:defaults': () => registry.skillDefaults(),
    'skills:setDefaults': (names: string[]) => registry.setSkillDefaults(names),
    'backups:get': async (id: string) => registry.backups((await project(id)).id),
    'backups:set': async (id: string, list: BackupAgent[]) => registry.setBackups((await project(id)).id, list),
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
    // "Open again" on a parked ticket or question: the CLI of the project unparks it.
    'ticket:unpark': async (id: string, item: string) =>
      factoryApi.unpark((await project(id)).path, item),
    // The short form of a ticket, or null for a CLI from before it.
    'ticket:short': async (id: string, ticket: string) =>
      factoryApi.ticketShort((await project(id)).path, ticket),
    'ticket:proof': async (id: string, ticket: string, want: string) =>
      factoryApi.ticketProof((await project(id)).path, ticket, want),
    // "Do it now" on a ticket of the Later list.
    'ticket:now': async (id: string, ticket: string) =>
      factoryApi.ticketNow((await project(id)).path, ticket),
    // "Continue" on a session that stopped by an error, and "Tell the agent" when the user
    // sent a page: each types into the agent pane of this project that waits at its prompt.
    'agent:continue': async (id: string, agent = '') =>
      wake.continueAgent((await project(id)).path, String(agent ?? '')),
    'agent:tell': async (id: string) => {
      const p = await project(id)
      await wake.tellAgent(p.id, p.path)
      host().send('project:changed', p.id)
    },

    'plans:list': async (id: string) => factoryApi.listPlans((await project(id)).path),
    'plans:read': async (id: string, relPath: string) => factoryApi.readPlan((await project(id)).path, relPath),
    // A send of the question page also runs `factory questions --apply`, in every host.
    'plans:submit': async (id: string, relPath: string, payload: import('../shared/types.js').PlanSubmitPayload) =>
      factoryApi.sendPlanReview((await project(id)).path, relPath, payload),
    // `factory questions` writes the question page fresh before the Review tab opens it.
    'questions:write': async (id: string) => factoryApi.writeQuestions((await project(id)).path),

    'git:status': async (id: string) => git.status((await project(id)).path),
    'git:diff': async (id: string, rel: string, staged: boolean) => git.diff((await project(id)).path, rel, staged),
    'git:stage': async (id: string, paths: string[]) => git.stage((await project(id)).path, paths),
    'git:unstage': async (id: string, paths: string[]) => git.unstage((await project(id)).path, paths),
    'git:commit': async (id: string, message: string, token: string) => git.commit((await project(id)).path, message, token),
    'git:changes': async (id: string, knownHead: string | null = null) => git.editorChanges((await project(id)).path, knownHead),
    'git:textAt': async (id: string, rel: string, rev: string) => git.textAt((await project(id)).path, rel, rev),
    'git:fileHistory': async (id: string, rel: string) => git.fileHistory((await project(id)).path, rel),
    'git:blame': async (id: string, rel: string, line: number) => git.blameLine((await project(id)).path, rel, line),
    'git:lineHistory': async (id: string, rel: string, start: number, end: number) =>
      git.lineHistory((await project(id)).path, rel, start, end),
    'git:revertHunk': async (id: string, rel: string, hunk: Hunk) => git.revertHunk((await project(id)).path, rel, hunk),
    'git:revertFile': async (id: string, rel: string) => git.revertFile((await project(id)).path, rel),

    'files:tree': async (id: string, rel = '', depth = 3) => files.tree((await project(id)).path, rel, Math.max(0, Math.min(3, Number(depth) || 0))),
    'files:list': async (id: string) => files.list((await project(id)).path),
    'files:stamps': async (id: string, rels: string[]) => files.stamps((await project(id)).path, rels),
    'files:search': async (id: string, query: string, matchCase = false) => files.search((await project(id)).path, query, matchCase),
    'files:read': async (id: string, rel: string, asText = false) => files.read((await project(id)).path, rel, asText),
    'files:write': async (id: string, rel: string, text: string) =>
      files.write((await project(id)).path, rel, text),
    'files:makeWritable': async (id: string, rel: string) => files.makeWritable((await project(id)).path, rel),
    'files:pasteImage': async (id: string, dataUrl: string) => files.savePastedImage((await project(id)).path, dataUrl),
    'files:artifacts': async (id: string) => files.artifacts((await project(id)).path),
    'files:office': async (id: string, rel: string) => files.office((await project(id)).path, rel),
    'files:createCredentials': async (id: string) => factoryApi.createCredentials((await project(id)).path),

    // The project's own check commands, run on a click only. One run at a time for the app.
    'checks:commands': async (id: string) => checks.commands((await project(id)).path),
    'checks:run': async (id: string) => {
      const p = await project(id)
      const owner = await registry.get(checks.running() ?? '')
      return checks.run(p.id, p.path, owner?.name)
    },
    'checks:stop': () => checks.stop(),
    'checks:state': async (id: string) => checks.state((await project(id)).id),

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
    'plannotator:annotate': async (id: string, rel: string) => plannotator.annotate((await project(id)).path, rel),
    'plannotator:review': async (id: string) => plannotator.review((await project(id)).path),
    'plannotator:questions': async (id: string) => plannotator.questions((await project(id)).path, host().node, host().nodeEnv ?? {}),
  }
}
