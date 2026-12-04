// Launches the local Plannotator server for any project file (`annotate`) or for
// before-and-after git diff review (`review`), on a free localhost port, and cleans up
// every spawned server when the app exits.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, realpathSync, statSync } from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

export interface PlannotatorSession {
  url: string
  mode: 'annotate' | 'review' | 'questions'
  file?: string
}

interface Running {
  child: ChildProcess
  url: string
  port: number
}

const PORTS = Array.from({ length: 10 }, (_, i) => 4390 + i)
const active = new Map<string, Running>()

/** Locate the installed `plannotator` executable. */
export function findPlannotatorBin(): string | null {
  const override = process.env.FACTORY_PLANNOTATOR_BIN
  if (override && existsSync(override)) return override
  const candidates = [
    path.join(os.homedir(), '.local', 'bin', 'plannotator'),
    '/opt/homebrew/bin/plannotator',
    '/usr/local/bin/plannotator',
  ]
  for (const c of candidates) if (existsSync(c)) return c
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['plannotator'], { encoding: 'utf8' })
  if (which.status === 0) {
    const first = which.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean)
    if (first && existsSync(first)) return first
  }
  return null
}

function resolveInside(projectPath: string, relPath: string): { abs: string; rel: string } {
  if (!relPath || relPath.includes('\0')) throw new Error('Invalid file path')
  const root = realpathSync(projectPath)
  const raw = path.resolve(root, relPath)
  if (!existsSync(raw)) throw new Error(`File not found: ${relPath}`)
  const real = realpathSync(raw)
  if (real !== root && !real.startsWith(root + path.sep)) {
    throw new Error('File path must stay inside the project')
  }
  const st = statSync(real)
  if (!st.isFile() && !st.isDirectory()) throw new Error(`Cannot annotate: ${relPath}`)
  const norm = path.relative(root, real).split(path.sep).join('/')
  return { abs: real, rel: norm }
}

function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer()
    srv.once('error', () => resolve(false))
    srv.listen(port, '127.0.0.1', () => srv.close(() => resolve(true)))
  })
}

function ephemeralPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => resolve(port))
    })
  })
}

async function pickPort(): Promise<number> {
  const held = new Set([...active.values()].map((r) => r.port))
  for (const p of PORTS) {
    if (!held.has(p) && (await portFree(p))) return p
  }
  return ephemeralPort()
}

async function isReachable(url: string): Promise<boolean> {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 800)
    try {
      const res = await fetch(url, { signal: ctrl.signal })
      return res.status > 0 && res.status < 500
    } finally {
      clearTimeout(timer)
    }
  } catch {
    return false
  }
}

async function waitReady(child: ChildProcess, defaultUrl: string, timeoutMs = 15_000): Promise<string> {
  let stderr = ''
  let announcedUrl: string | null = null
  const exitState: { done: boolean; code: number | null; signal: NodeJS.Signals | null } = {
    done: false,
    code: null,
    signal: null,
  }

  const onText = (chunk: Buffer): void => {
    const text = chunk.toString('utf8')
    stderr += text
    const m = text.match(/https?:\/\/(?:127\.0\.0\.1|localhost):\d+/)
    if (m) announcedUrl = m[0].replace('localhost', '127.0.0.1')
  }
  child.stderr?.on('data', onText)
  child.stdout?.on('data', onText)
  child.once('exit', (code, signal) => {
    exitState.done = true
    exitState.code = code
    exitState.signal = signal
  })

  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (exitState.done) {
      const detail = stderr.trim().split('\n').slice(-4).join(' ')
      throw new Error(detail || `Interrogator exited early (code ${exitState.code ?? exitState.signal ?? 'unknown'})`)
    }
    const candidate = announcedUrl ?? defaultUrl
    if (await isReachable(candidate)) return candidate
    await new Promise((r) => setTimeout(r, 150))
  }
  try {
    child.kill('SIGTERM')
  } catch {
    /* ignore */
  }
  throw new Error('Interrogator did not start in time')
}

function spawnPlannotator(bin: string, args: string[], cwd: string, port: number): ChildProcess {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PLANNOTATOR_PORT: String(port),
    PLANNOTATOR_SHARE: 'disabled',
    PLANNOTATOR_BROWSER: 'none',
    PLANNOTATOR_NO_DISMISS: '1',
  }
  return spawn(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
}

function stopKey(key: string): void {
  const prev = active.get(key)
  if (!prev) return
  active.delete(key)
  try {
    prev.child.kill('SIGTERM')
  } catch {
    /* ignore */
  }
}

/** Open a project file (or folder) in Interrogator Annotate and return its localhost URL. */
export async function annotate(projectPath: string, relPath: string): Promise<PlannotatorSession> {
  const bin = findPlannotatorBin()
  if (!bin) throw new Error('Interrogator is not installed. Expected ~/.local/bin/plannotator or plannotator on PATH.')
  const { abs, rel } = resolveInside(projectPath, relPath)
  const key = `annotate:${realpathSync(projectPath)}:${rel}`
  const existing = active.get(key)
  if (existing && existing.child.exitCode === null && (await isReachable(existing.url))) {
    return { url: existing.url, mode: 'annotate', file: rel }
  }
  stopKey(key)

  const port = await pickPort()
  const title = rel || path.basename(abs)
  const child = spawnPlannotator(bin, ['annotate', abs, '--title', title], projectPath, port)
  const entry: Running = { child, url: `http://127.0.0.1:${port}`, port }
  active.set(key, entry)
  child.once('exit', () => {
    if (active.get(key) === entry) active.delete(key)
  })
  try {
    entry.url = await waitReady(child, entry.url)
    return { url: entry.url, mode: 'annotate', file: rel }
  } catch (e) {
    stopKey(key)
    throw e
  }
}

/** Show the question page of a project in Interrogator. The CLI of the project runs the page
 *  (`factory questions --open`), and when the user sends it, the same CLI puts each answer on
 *  its ticket. One page for each project: a second call gives the page that runs. */
export async function questions(projectPath: string, node: string, nodeEnv: NodeJS.ProcessEnv): Promise<PlannotatorSession> {
  const root = realpathSync(projectPath)
  const cli = path.join(root, '.factory', 'cli.mjs')
  if (!existsSync(cli)) throw new Error('This project has no factory CLI.')
  const key = `questions:${root}`
  const existing = active.get(key)
  if (existing && existing.child.exitCode === null && (await isReachable(existing.url))) {
    return { url: existing.url, mode: 'questions' }
  }
  stopKey(key)

  const port = await pickPort()
  const child = spawn(node, [cli, 'questions', '--open', '--no-open', '--port', String(port)], {
    cwd: root,
    env: { ...process.env, ...nodeEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const entry: Running = { child, url: `http://127.0.0.1:${port}`, port }
  active.set(key, entry)
  child.once('exit', () => {
    if (active.get(key) === entry) active.delete(key)
  })
  try {
    entry.url = await waitReady(child, entry.url)
    return { url: entry.url, mode: 'questions' }
  } catch (e) {
    stopKey(key)
    throw e
  }
}

/** Launch Plannotator Review on the project's current before-and-after git diff. */
export async function review(projectPath: string): Promise<PlannotatorSession> {
  const bin = findPlannotatorBin()
  if (!bin) throw new Error('Interrogator is not installed. Expected ~/.local/bin/plannotator or plannotator on PATH.')
  const root = realpathSync(projectPath)
  const key = `review:${root}`
  // Always launch a fresh diff server so the reviewer sees the latest changes.
  stopKey(key)

  const port = await pickPort()
  const title = `${path.basename(root)} diff`
  const child = spawnPlannotator(bin, ['review', '--git', '--diff-type', 'uncommitted', '--title', title], root, port)
  const entry: Running = { child, url: `http://127.0.0.1:${port}`, port }
  active.set(key, entry)
  child.once('exit', () => {
    if (active.get(key) === entry) active.delete(key)
  })
  try {
    entry.url = await waitReady(child, entry.url)
    return { url: entry.url, mode: 'review' }
  } catch (e) {
    stopKey(key)
    throw e
  }
}

/** Stop every Plannotator process started by this app run. */
export function stopAll(): void {
  for (const key of [...active.keys()]) stopKey(key)
}
