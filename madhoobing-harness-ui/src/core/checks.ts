// The checks of a project, run from the Files editor: its Problems panel and its Output tab.
//
// The commands are the project's own: the check of `.harness/config.json`, else the light checks of
// the `## Commands` section of `README.md`, else the type check and lint scripts of `package.json`.
// They run only when the person clicks Run, one at a time for the whole app, under `nice`, in the project folder, with a stop and a timeout. The output is read for
// `file:line:col: message` lines; a line the reader does not know stays in the output only.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import type { CheckRun, Problem } from '../shared/types.js'

export interface CheckCommand {
  label: string
  command: string
}

/** A label of the commands section whose command is a light check: tests, lint, types. The
 *  stack, the heavy end-to-end run and the slot rule are not checks to run from a button. */
const LIGHT = /test|lint|type ?check/i
const NOT_LIGHT = /end-to-end|e2e|heavy|stack|slot|where/i
const SCRIPTS = ['typecheck', 'type-check', 'check-types', 'lint']

/** The check commands of a project, in the order they run. */
export async function commands(root: string): Promise<CheckCommand[]> {
  const read = (...parts: string[]): Promise<string> => fs.readFile(path.join(root, ...parts), 'utf8').catch(() => '')
  // The harness names one fast check in its config.
  try {
    const { check } = JSON.parse(await read('.harness', 'config.json'))
    if (typeof check === 'string' && check.trim()) return [{ label: 'Project check', command: check }]
  } catch {
    /* no check in the config */
  }
  const readme = (await Promise.all(README_NAMES.map((n) => read(n)))).find((t) => t) ?? ''
  const own = fromReadme(readme)
  return own.length ? own : fromPackageJson(root)
}

const README_NAMES = ['README.md', 'Readme.md', 'readme.md']
/** The light checks of the `## Commands` or `## Checks` sections of a text. */
export function fromReadme(md: string): CheckCommand[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const out: CheckCommand[] = []
  lines.forEach((l, at) => {
    if (/^##\s+(Commands|Checks)\s*$/.test(l)) out.push(...fromSection(lines.slice(at + 1)))
  })
  return out
}

function fromSection(lines: string[]): CheckCommand[] {
  // One bullet can wrap onto indented lines below it.
  const bullets: string[] = []
  for (const l of lines) {
    if (/^#{1,2}\s/.test(l)) break
    if (/^- /.test(l)) bullets.push(l.slice(2))
    else if (/^\s+\S/.test(l) && bullets.length) bullets[bullets.length - 1] += ' ' + l.trim()
  }
  const out: CheckCommand[] = []
  for (const b of bullets) {
    const colon = b.indexOf(':')
    if (colon < 0) continue
    const label = b.slice(0, colon).trim()
    const value = b.slice(colon + 1).trim()
    if (!LIGHT.test(label) || NOT_LIGHT.test(label) || !value) continue
    const quoted = [...value.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).filter(Boolean)
    for (const command of quoted.length ? quoted : [value]) out.push({ label, command })
  }
  return out
}

export async function fromPackageJson(root: string): Promise<CheckCommand[]> {
  let scripts: Record<string, unknown> = {}
  try {
    scripts = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')).scripts ?? {}
  } catch {
    return []
  }
  // The package manager the lockfile implies.
  const pm = existsSync(path.join(root, 'pnpm-lock.yaml')) ? 'pnpm'
    : existsSync(path.join(root, 'yarn.lock')) ? 'yarn'
    : existsSync(path.join(root, 'bun.lockb')) || existsSync(path.join(root, 'bun.lock')) ? 'bun'
    : 'npm'
  return SCRIPTS.filter((name) => typeof scripts[name] === 'string').map((name) => ({ label: name, command: `${pm} run ${name}` }))
}

/* ── reading the output ─────────────────────────────────────────────────── */

export interface Line {
  file: string
  line: number
  col: number
  sev: 'err' | 'warn'
  message: string
  code: string
}

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g
// tsc without pretty output: `src/a.ts(3,7): error TS2322: Type ...`
const PAREN = /^([^\s()'"]+)\((\d+),(\d+)\):\s*(.+)$/
// Everything else: `file:line:col: message`, `file:line: message` (mypy), and tsc's pretty
// `file:line:col - error TS2322: ...`.
const COLON = /^([^\s:()'"]+):(\d+)(?::(\d+))?(?::\s*|\s+-\s+)(.+)$/
const LEVEL = /^(error|warning|warn|note|info)(?:\s+([A-Za-z]+\d+))?\s*:\s*(.+)$/i
const ESLINT = /^(.+?)\s+\[(Error|Warning)\/([^\]]+)\]$/
const RUFF = /^([A-Z]{1,4}\d{2,4})\s+(?:\[\*\]\s+)?(.+)$/
const TRAILING_CODE = /^(.+?)\s+\[([a-z0-9-]+)\]$/

/** One line of output as a problem, or null when it is not a `file:line` line. A note is not a
 *  problem: it explains the line above it. */
export function parseLine(raw: string): Line | null {
  const text = raw.replace(ANSI, '').trim()
  const m = PAREN.exec(text) ?? COLON.exec(text)
  if (!m) return null
  const [, file, line, col, rest] = m
  let message = rest.trim()
  let sev: Line['sev'] = 'warn'
  let code = ''
  const level = LEVEL.exec(message)
  if (level) {
    const kind = level[1].toLowerCase()
    if (kind === 'note' || kind === 'info') return null
    sev = kind === 'error' ? 'err' : 'warn'
    code = level[2] ?? ''
    message = level[3]
    const trailing = !code && TRAILING_CODE.exec(message)
    if (trailing) [, message, code] = trailing
  } else {
    const eslint = ESLINT.exec(message)
    const ruff = !eslint && RUFF.exec(message)
    if (eslint) {
      message = eslint[1]
      sev = eslint[2] === 'Error' ? 'err' : 'warn'
      code = eslint[3]
    } else if (ruff) {
      code = ruff[1]
      message = ruff[2]
    }
  }
  if (!message) return null
  return { file, line: Number(line), col: col ? Number(col) : 1, sev, message, code }
}

/** The problems in the output of one command. A path must name a file inside the project; a
 *  line that names anything else stays in the output only. */
export async function problems(output: string, root: string, command: string): Promise<Problem[]> {
  const roots = [path.resolve(root), await fs.realpath(root).catch(() => path.resolve(root))]
  const known = new Map<string, string | null>()
  const out: Problem[] = []
  for (const raw of output.split('\n')) {
    const p = parseLine(raw)
    if (!p) continue
    if (!known.has(p.file)) known.set(p.file, await inProject(roots, p.file))
    const rel = known.get(p.file)
    if (!rel) continue
    out.push({ path: rel, line: p.line, col: p.col, sev: p.sev, message: p.message, code: p.code, command })
  }
  return out
}

async function inProject(roots: string[], file: string): Promise<string | null> {
  for (const r of roots) {
    const full = path.resolve(r, file)
    const rel = path.relative(r, full)
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) continue
    const st = await fs.stat(full).catch(() => null)
    if (st?.isFile()) return rel.split(path.sep).join('/')
  }
  return null
}

/* ── running ────────────────────────────────────────────────────────────── */

/** A run longer than this stops, as a stop button press would. */
export const TIMEOUT = 10 * 60_000
/** The output kept of one command: its last 2 MB. */
const MAX_OUTPUT = 2 * 1024 * 1024

const runs = new Map<string, CheckRun>()
let active: { projectId: string; child: ChildProcess | null; stopped: boolean; timedOut: boolean } | null = null

/** The last run of a project, live while it runs. */
export function state(projectId: string): CheckRun | null {
  return runs.get(projectId) ?? null
}

/** The project whose checks run now, or null. */
export function running(): string | null {
  return active?.projectId ?? null
}

/** Start the checks of a project. It returns at once; `state` follows the run. */
export async function run(projectId: string, root: string, name = 'another project', timeout = TIMEOUT): Promise<CheckRun> {
  if (active) throw new Error(active.projectId === projectId ? 'The checks run already. Stop them or wait.' : `The checks of ${name} run now. Only one check runs at a time.`)
  const list = await commands(root)
  if (!list.length) throw new Error('This project names no check commands. Write them in the "## Commands" section of README.md.')
  // A second click can arrive while the commands were read.
  if (active) throw new Error('The checks run already. Stop them or wait.')
  const r: CheckRun = {
    projectId,
    status: 'running',
    startedAt: new Date().toISOString(),
    steps: list.map((c) => ({ ...c, exitCode: null, output: '', ms: 0 })),
    problems: [],
  }
  runs.set(projectId, r)
  const job = { projectId, child: null as ChildProcess | null, stopped: false, timedOut: false }
  active = job
  const timer = setTimeout(() => {
    job.timedOut = true
    stopJob(job)
  }, timeout)
  void (async () => {
    try {
      for (const step of r.steps) {
        if (job.stopped) break
        const t0 = Date.now()
        step.exitCode = await runOne(job, root, step.command, (chunk) => {
          step.output = (step.output + chunk).slice(-MAX_OUTPUT)
        })
        step.ms = Date.now() - t0
        if (!job.stopped) r.problems.push(...(await problems(step.output, root, step.command)))
      }
      r.status = job.timedOut ? 'timeout' : job.stopped ? 'stopped' : r.steps.every((s) => s.exitCode === 0) ? 'passed' : 'failed'
    } catch (e) {
      const last = r.steps.find((s) => s.exitCode === null) ?? r.steps[r.steps.length - 1]
      last.output += `\n${(e as Error).message}\n`
      r.status = 'failed'
    } finally {
      clearTimeout(timer)
      active = null
    }
  })()
  return r
}

/** Stop the running check. True when one ran. */
export function stop(): boolean {
  if (!active) return false
  stopJob(active)
  return true
}

function stopJob(job: NonNullable<typeof active>): void {
  job.stopped = true
  const child = job.child
  if (!child?.pid || child.exitCode !== null) return
  // The command runs in a process group of its own: the stop reaches its children too.
  try { process.kill(-child.pid, 'SIGTERM') } catch { /* gone */ }
  setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) try { process.kill(-child.pid!, 'SIGKILL') } catch { /* gone */ }
  }, 2000).unref()
}

/** One command, as the project declares it, in the user's login shell so its PATH holds the
 *  tools a terminal finds. Resolves to the exit code, or null when it was stopped. */
function runOne(job: NonNullable<typeof active>, root: string, command: string, out: (chunk: string) => void): Promise<number | null> {
  return new Promise((resolve) => {
    const shell = process.env.SHELL || '/bin/sh'
    const child = spawn('nice', ['-n', '10', shell, '-l', '-c', command], {
      cwd: root,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' },
    })
    job.child = child
    child.stdout.setEncoding('utf8').on('data', out)
    child.stderr.setEncoding('utf8').on('data', out)
    child.once('error', (e) => {
      out(`${e.message}\n`)
      resolve(127)
    })
    child.once('close', (code) => {
      job.child = null
      resolve(job.stopped ? null : code)
    })
  })
}
