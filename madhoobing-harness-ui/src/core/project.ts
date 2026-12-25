// A project: a folder with the harness in .harness. This file reads what the screens show, and it
// makes or prepares a project.
//
// The app writes little here: an answer of the user in the slice that asks (lean.ts), the user's own
// logins, and what the installer puts in. The agents write everything else.
import { execFile } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { Handy, HandyNote, ProjectState } from '../shared/types.js'
import { host } from './host.js'
import { realInside } from './files.js'
import { CREDENTIALS, install, isLean, questionsOfSlices, readLeanReview, readSlices } from './lean.js'

const run = promisify(execFile)

/** A project that still keeps its files in the folder of the first harness. The app offers to move it. */
export function isOld(dir: string): boolean {
  return !isLean(dir) && ['config', 'cli.mjs', 'tickets'].some((name) => existsSync(path.join(dir, '.factory', name)))
}

export const isProject = (dir: string): boolean => isLean(dir) || isOld(dir)

export const NOT_A_PROJECT = 'This folder has no harness yet: it has no .harness folder.'

export async function readProject(id: string, dir: string): Promise<ProjectState> {
  const old = isOld(dir)
  const lean = isLean(dir)
  const [work, handy, review] = await Promise.all([lean ? readSlices(dir) : [], readHandy(dir), lean ? readLeanReview(dir) : null])
  return { id, old, work, questions: questionsOfSlices(work), review, handy, panes: [], agent: 'unknown', error: lean || old ? null : NOT_A_PROJECT }
}

/** How to run the project, and the user's logins, as one list where each note says where it comes from.
 *  The Commands section of README.md is committed, so it has names and addresses only. The logins stay
 *  on this computer. The app reads them for the person at the keyboard. No agent reads them. */
export async function readHandy(dir: string): Promise<Handy> {
  const [readme, credentials] = await Promise.all([
    fs.readFile(path.join(dir, 'README.md'), 'utf8').catch(() => ''),
    fs.readFile(path.join(dir, CREDENTIALS), 'utf8').catch(() => null),
  ])
  const commands = readme.split(/^##[ \t]+Commands[ \t]*$/im)[1]?.split(/^#{1,2}[ \t]/m)[0] ?? ''
  return { notes: [...bullets(commands), ...lines(credentials ?? '')], hasCredentials: credentials !== null }
}

function bullets(body: string): HandyNote[] {
  // A note can wrap over more than one line.
  const joined: string[] = []
  for (const line of body.split('\n')) {
    if (/^\s*([-*]|\d+\.)\s+/.test(line) || !line.trim() || !joined.length) joined.push(line)
    else joined[joined.length - 1] += ' ' + line.trim()
  }
  return joined.flatMap((line) => {
    const raw = /^\s*[-*]\s+(.*\S)\s*$/.exec(line)?.[1]
    // `label: <what to write here>` is a gap in a form, not a note.
    return !raw || /^(?:[^:]{1,40}:\s*)?<[^>]*>$/.test(raw) ? [] : [note(raw, false)]
  })
}

/** The logins line by line. The user writes them by hand, so a plain `label: value` line counts as
 *  much as a bullet, and a heading is a title over the lines below it. */
function lines(body: string): HandyNote[] {
  return body.split('\n').flatMap((line, i) => {
    const text = line.trim()
    if (!text || /^<!--.*-->$/.test(text)) return []
    const heading = /^#+\s+(.*\S)\s*$/.exec(text)
    if (heading) return i > 0 ? [{ label: heading[1], body: '', url: null, local: true, heading: true }] : []
    return [note(text.replace(/^([-*]|\d+\.)\s+/, ''), true)]
  })
}

function note(raw: string, local: boolean): HandyNote {
  const split = /^([^:]{1,40}):\s*(.+)$/.exec(raw)
  const body = split ? split[2].trim() : raw
  return { label: split ? split[1].trim() : '', body, url: /https?:\/\/[^\s`)]+/.exec(body)?.[0] ?? null, local, heading: false }
}

/** The file for the user's logins, when the project has none. A file that exists is never replaced. */
export async function createCredentials(dir: string): Promise<void> {
  const full = await realInside(dir, CREDENTIALS)
  await fs.mkdir(path.dirname(full), { recursive: true })
  await fs.writeFile(full, '<!-- Test logins for this project. Local only, never committed. One per line: label: value -->\n', { encoding: 'utf8', flag: 'wx' })
}

export async function createProject(parent: string, name: string): Promise<string> {
  const dir = path.join(parent, name)
  if (existsSync(dir)) throw new Error(`${name} already exists in that folder.`)
  await install(dir)
  return dir
}

/** Put the harness in a folder that exists. The installer keeps the user's own files. */
export async function initProject(dir: string): Promise<void> {
  if (!existsSync(dir)) throw new Error('That folder does not exist.')
  if (isLean(dir)) throw new Error('That project already has the harness.')
  await install(dir)
}

/** Move a project from the folder of the first harness to .harness. The installer makes slices of the
 *  open work, and it keeps the old files in .harness/state/install-backup. */
export async function moveProject(dir: string): Promise<void> {
  if (!isOld(dir)) throw new Error('This project already uses the harness of now.')
  await install(dir)
}

/** What a new project needs before work starts: Git, and its packages. Each step says how it went. A
 *  project with no Git is still a project, so a step that fails does not stop the others. */
export async function prepareProject(dir: string): Promise<{ step: string; ok: boolean; detail: string }[]> {
  const steps: { step: string; ok: boolean; detail: string }[] = []
  const attempt = async (step: string, cmd: string, args: string[]): Promise<void> => {
    try {
      await run(cmd, args, { cwd: dir, env: host().nodeEnv, timeout: 180_000 })
      steps.push({ step, ok: true, detail: '' })
    } catch (err: any) {
      steps.push({ step, ok: false, detail: String(err?.stderr || err?.message || err).split('\n')[0] })
    }
  }
  if (!existsSync(path.join(dir, '.git'))) {
    await attempt('git', 'git', ['init', '-q'])
    await attempt('first commit', 'git', ['add', '-A'])
    await attempt('first commit', 'git', ['commit', '-qm', 'Start the project with the harness'])
  }
  if (existsSync(path.join(dir, 'package.json'))) await attempt('dependencies', 'npm', ['install', '--no-audit', '--no-fund'])
  return steps
}
