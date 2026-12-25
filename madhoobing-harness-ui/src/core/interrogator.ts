// Launches the local Interrogator server for any project file (`annotate`) or for
// before-and-after git diff review (`review`), on a free localhost port, and cleans up
// every spawned server when the app exits.
import { spawn, type ChildProcess } from 'node:child_process'
import { accessSync, constants, existsSync, realpathSync, statSync } from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'

/** The one sentence for each start that failed. The log of the app has the reason. */
const DID_NOT_START = 'Interrogator did not start. Try again. If it stays like this, ask your agent to repair Interrogator.'

export interface InterrogatorSession {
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

// Interrogator also ships under the original executable name.
export function findInterrogatorBin(): string | null {
  const override = process.env.INTERROGATOR_BIN
  const dirs = [
    ...(process.env.PATH || '').split(path.delimiter).filter(Boolean),
    path.join(os.homedir(), '.local', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ]
  const suffix = process.platform === 'win32' ? '.exe' : ''
  const candidates = override
    ? [override]
    : ['interrogator', 'plannotator'].flatMap(name => dirs.map(dir => path.join(dir, name + suffix)))
  for (const candidate of candidates) {
    try {
      accessSync(candidate, constants.X_OK)
      if (statSync(candidate).isFile()) return path.resolve(candidate)
    } catch {
      // Continue to the next location.
    }
  }
  return null
}

function resolveInside(projectPath: string, relPath: string): { abs: string; rel: string } {
  if (!relPath || relPath.includes('\0')) throw new Error('Invalid file path')
  const root = realpathSync(projectPath)
  const raw = path.resolve(root, relPath)
  if (!existsSync(raw)) throw new Error(`${relPath} is not on the disk any more.`)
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
      console.error(`Interrogator stopped (${exitState.code ?? exitState.signal ?? 'unknown'}): ${stderr.trim().split('\n').slice(-4).join(' ')}`)
      throw new Error(DID_NOT_START)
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
  throw new Error(DID_NOT_START)
}

function spawnInterrogator(bin: string, args: string[], cwd: string, port: number): ChildProcess {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    INTERROGATOR_PORT: String(port),
    INTERROGATOR_SHARE: 'disabled',
    INTERROGATOR_BROWSER: 'none',
    INTERROGATOR_NO_DISMISS: '1',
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
export async function annotate(projectPath: string, relPath: string): Promise<InterrogatorSession> {
  const bin = findInterrogatorBin()
  if (!bin) throw new Error('Interrogator is not installed.')
  const { abs, rel } = resolveInside(projectPath, relPath)
  const key = `annotate:${realpathSync(projectPath)}:${rel}`
  const existing = active.get(key)
  if (existing && existing.child.exitCode === null && (await isReachable(existing.url))) {
    return { url: existing.url, mode: 'annotate', file: rel }
  }
  stopKey(key)

  const port = await pickPort()
  const title = rel || path.basename(abs)
  const child = spawnInterrogator(bin, ['annotate', abs, '--title', title], projectPath, port)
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

/** Show every open question of a project on one page. review.mjs builds the page from the
 *  slices, keeps a page that is open already, and writes each answer in its slice. `onSent` gets
 *  what the user sent, but only from a page that this app opened: an agent waits for its own page. */
export async function questions(projectPath: string, tool: string, node: string, nodeEnv: NodeJS.ProcessEnv, onSent: (sent: any) => void): Promise<InterrogatorSession> {
  const bin = findInterrogatorBin()
  if (!bin) throw new Error('Interrogator is not installed.')
  const root = realpathSync(projectPath)
  const child = spawn(node, [tool, 'questions', '--project', root, '--no-open'], {
    cwd: root,
    env: { ...process.env, ...nodeEnv, INTERROGATOR_BIN: bin },
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return new Promise((resolve, reject) => {
    const key = `slices:${root}:${child.pid}`
    createInterface({ input: child.stdout! }).on('line', (text) => {
      let event: any
      try {
        event = JSON.parse(text)
      } catch {
        return
      }
      if (event.event === 'result') return onSent(event)
      if (!event.url) {
        console.error(`The question page did not open: ${event.reason ?? text}`)
        return reject(new Error(DID_NOT_START))
      }
      if (event.event === 'ready') active.set(key, { child, url: event.url, port: Number(new URL(event.url).port) })
      resolve({ url: event.url, mode: 'questions' })
    })
    child.once('error', reject)
    child.once('exit', () => {
      active.delete(key)
      reject(new Error(DID_NOT_START))
    })
  })
}

/** Launch Interrogator Review on the project's current before-and-after git diff. */
export async function review(projectPath: string): Promise<InterrogatorSession> {
  const bin = findInterrogatorBin()
  if (!bin) throw new Error('Interrogator is not installed.')
  const root = realpathSync(projectPath)
  const key = `review:${root}`
  // Always launch a fresh diff server so the reviewer sees the latest changes.
  stopKey(key)

  const port = await pickPort()
  const title = `${path.basename(root)} diff`
  const child = spawnInterrogator(bin, ['review', '--git', '--diff-type', 'uncommitted', '--title', title], root, port)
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

/** Stop every Interrogator process started by this app run. */
export function stopAll(): void {
  for (const key of [...active.keys()]) stopKey(key)
}
