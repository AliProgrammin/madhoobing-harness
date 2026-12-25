// Delete a project: its folder goes to the Trash of the computer, so the user can put it back.
// The host moves the folder. This file says what the user loses, and when the app refuses.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { DeletePlan, Project } from '../shared/types.js'
import * as herdr from './herdr.js'
import { herdrPath } from './terminal.js'
import { projectSession } from './herdr.js'

const exec = promisify(execFile)

const inside = (child: string, parent: string): boolean => child === parent || child.startsWith(parent + path.sep)
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** What only this folder holds. Git answers; a folder with no Git has no other copy. */
async function onlyHere(dir: string): Promise<string[]> {
  if (!existsSync(path.join(dir, '.git'))) return ['This folder has no Git history, so there is no other copy.']
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key]
  const git = async (...args: string[]): Promise<string> =>
    (await exec('git', ['--no-optional-locks', ...args], { cwd: dir, env, maxBuffer: 32 * 1024 * 1024, timeout: 30_000 })).stdout.trim()
  const lines = (s: string): number => (s ? s.split('\n').length : 0)
  try {
    const [changed, remotes, commits] = await Promise.all([
      git('status', '--porcelain'),
      git('remote'),
      git('rev-list', '--count', '--branches', '--not', '--remotes'),
    ])
    const facts: string[] = []
    if (!remotes) facts.push('This project has no copy online.')
    else if (Number(commits)) facts.push(`${count(Number(commits), 'commit is', 'commits are')} only on this computer.`)
    if (lines(changed)) facts.push(`${count(lines(changed), 'changed file is', 'changed files are')} not committed.`)
    return facts
  } catch {
    return ['Git did not answer, so the app does not know if there is another copy.']
  }
}

/** Why the project cannot lose files now, or null. `working` says that a chat of it works now. */
export async function busyNow(project: Project, working: boolean): Promise<string | null> {
  const busy = working || (await herdr.panesFor(project.path, project.name).catch(() => [])).some((p) => p.state === 'working' || p.state === 'blocked')
  return busy ? 'An agent works in this project now. Stop it, or wait until it is done.' : null
}

/** `working` says that a chat of the project works now. */
export async function deletePlan(project: Project, all: Project[], working: boolean): Promise<DeletePlan> {
  const dir = path.resolve(project.path)
  const held = all.find((p) => p.id !== project.id && inside(path.resolve(p.path), dir))
  const blocked = inside(os.homedir(), dir)
    ? 'This folder holds your home folder.'
    : held
      ? `The project ${held.name} is inside this folder. Remove ${held.name} from the list first.`
      : await busyNow(project, working)
  return { path: dir, blocked, facts: blocked ? [] : await onlyHere(dir) }
}

/** Move the folder with `trash`, then close the terminals of the project. */
export async function deleteProject(project: Project, all: Project[], working: boolean, trash: (dir: string) => Promise<void>): Promise<void> {
  const plan = await deletePlan(project, all, working)
  if (plan.blocked) throw new Error(plan.blocked)
  // The name of the session comes from the folder, so read it before the folder moves.
  const session = await projectSession(project.path, project.name).catch(() => null)
  await trash(plan.path)
  const bin = herdrPath()
  if (bin && session && existsSync(session.socket)) await exec(bin, ['session', 'stop', session.name], { timeout: 10_000 }).catch(() => undefined)
}
