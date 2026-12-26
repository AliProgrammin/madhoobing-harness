// The invoke channels every host answers, as one table. The desktop app's IPC layer walks
// it and adds the channels only it can answer - folder dialogs and the browser view; a web
// server walks the same table.
import * as registry from './registry.js'
import { createCredentials, createProject, initProject, moveProject, prepareProject, readProject } from './project.js'
import * as herdr from './herdr.js'
import * as files from './files.js'
import * as git from './git.js'
import { writeLine } from './commit-line.js'
import * as terminal from './terminal.js'
import * as checks from './checks.js'
import * as interrogator from './interrogator.js'
import * as office from './office.js'
import { watch, unwatch } from './watch.js'
import { undo } from './captain-projects.js'
import { answerSlice, askSliceAgain, installPlan, isLean, reviewTool } from './lean.js'
import { projectLogo } from './logo.js'
import * as notify from './notify.js'
import { host } from './host.js'
import type { Project } from '../shared/types.js'
import type { Hunk, SeenFile } from '../shared/git.js'

export type Handler = (...args: any[]) => unknown

async function project(id: string): Promise<Project> {
  const p = await registry.get(id)
  if (!p) throw new Error('Unknown project')
  return p
}

/** F169: the folder of the Files and Diff panels: a project of Harness, else a folder that the
 *  user added to the chats of a project. Only the file and git channels take such a folder: no
 *  other channel (the board, the checks, uninstall) runs on it. */
async function folder(id: string): Promise<Project> {
  const p = (await registry.get(id)) ?? host().folder?.(id) ?? null
  if (!p) throw new Error('Unknown project')
  return p
}

async function projectState(id: string) {
  const p = await project(id)
  watch(p.id, p.path)
  const state = await readProject(p.id, p.path)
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

/** The project leaves the list: nothing of the app looks at its folder any more. */
export async function forget(id: string): Promise<void> {
  await registry.remove(id)
  unwatch(id)
  notify.forget(id)
  terminal.detach(id)
}

export function handlers(): Record<string, Handler> {
  return {
    'projects:list': () => registry.list(),
    'projects:logo': async (id: string) => projectLogo((await project(id)).path),
    'projects:remove': (id: string) => forget(id),
    'projects:restore': (id: string) => registry.restore(id),
    'projects:order': (ids: string[]) => registry.order(ids),
    'projects:undo': () => undo(),
    'browser:outside': () => registry.browserOutside(),
    'browser:setOutside': (on: boolean) => registry.setBrowserOutside(on),
    // What the harness would do in a folder, before the user agrees. Nothing is written.
    'projects:plan': (dir: string) => installPlan(dir),
    'projects:init': async (dir: string) => {
      if (!isLean(dir)) await initProject(dir)
      return registry.add(dir)
    },
    // An old project gets the harness of now. Its watch starts again, because the folder to watch is new.
    'projects:move': async (id: string) => {
      const p = await project(id)
      await moveProject(p.path)
      unwatch(p.id)
      return projectState(p.id)
    },
    'projects:create': async (parent: string, name: string) => {
      const made = await createProject(parent, name)
      const project = await registry.add(made)
      // Ready to work in, not only created: a Git repository, and its checks can run.
      return { project, steps: await prepareProject(made) }
    },
    'project:state': (id: string) => projectState(id),
    'questions:answer': async (id: string, item: string, question: string, answer: string | null) =>
      answerSlice((await project(id)).path, String(item), String(question), answer === null ? null : String(answer)),
    'questions:again': async (id: string, item: string) => askSliceAgain((await project(id)).path, String(item)),

    'git:commit': async (id: string, message: string, seen: SeenFile[]) => git.commit((await folder(id)).path, message, seen),
    'git:push': async (id: string) => git.push((await folder(id)).path),
    'git:unpushed': async (id: string) => git.unpushed((await folder(id)).path),
    'git:writeLine': async (id: string, paths: string[]) => writeLine((await folder(id)).path, paths),
    'git:changes': async (id: string, knownHead: string | null = null) => git.editorChanges((await folder(id)).path, knownHead),
    'git:textAt': async (id: string, rel: string, rev: string) => git.textAt((await folder(id)).path, rel, rev),
    'git:fileHistory': async (id: string, rel: string) => git.fileHistory((await folder(id)).path, rel),
    'git:blame': async (id: string, rel: string, line: number) => git.blameLine((await folder(id)).path, rel, line),
    'git:lineHistory': async (id: string, rel: string, start: number, end: number) =>
      git.lineHistory((await folder(id)).path, rel, start, end),
    'git:revertHunk': async (id: string, rel: string, hunk: Hunk) => git.revertHunk((await folder(id)).path, rel, hunk),
    'git:revertFile': async (id: string, rel: string) => git.revertFile((await folder(id)).path, rel),

    'files:tree': async (id: string, rel = '', depth = 3) => files.tree((await folder(id)).path, rel, Math.max(0, Math.min(3, Number(depth) || 0))),
    'files:list': async (id: string) => files.list((await folder(id)).path),
    'files:stamps': async (id: string, rels: string[]) => files.stamps((await folder(id)).path, rels),
    'files:search': async (id: string, query: string, matchCase = false) => files.search((await folder(id)).path, query, matchCase),
    'files:read': async (id: string, rel: string, asText = false) => files.read((await folder(id)).path, rel, asText),
    'files:write': async (id: string, rel: string, text: string) =>
      files.write((await folder(id)).path, rel, text),
    'files:makeWritable': async (id: string, rel: string) => files.makeWritable((await folder(id)).path, rel),
    'files:create': async (id: string, rel: string, isFolder = false) => files.create((await folder(id)).path, String(rel), isFolder === true),
    'files:rename': async (id: string, rel: string, to: string) => files.rename((await folder(id)).path, String(rel), String(to)),
    'files:pasteImage': async (id: string, dataUrl: string) => files.savePastedImage((await project(id)).path, dataUrl),
    'files:office': async (id: string, rel: string) => files.office((await folder(id)).path, rel),
    'files:canEdit': () => office.available(),
    'files:edit': async (id: string, rel: string) => office.open(await folder(id), String(rel)),
    'files:createCredentials': async (id: string) => createCredentials((await project(id)).path),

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
    'herdr:panes': async () => {
      const projects = await registry.list()
      return herdr.panesByProject(projects.map((p) => ({ id: p.id, path: p.path, name: p.name })))
    },
    'herdr:answer': (paneId: string, question: string, choice: string) => herdr.answerPane(paneId, String(question), String(choice)),
    'herdr:focus': (paneId: string) => herdr.focusPane(paneId),
    'interrogator:annotate': async (id: string, rel: string) => interrogator.annotate((await project(id)).path, rel),
    'interrogator:review': async (id: string) => interrogator.review((await project(id)).path),
    'interrogator:questions': async (id: string) => {
      const dir = (await project(id)).path
      const { node, nodeEnv } = host()
      return interrogator.questions(dir, reviewTool(), node, nodeEnv ?? {}, (sent) => host().send('questions:sent', { ...sent, projectId: id }))
    },
  }
}
