// F175: T3 Code as the chat of the new workspace.
//
// Harness installs a pinned T3 Code build on first use (shared/t3.ts holds the version and the
// checksum), into the app's user data folder: `t3/runtime/<version>`. It runs one T3 Code server
// for all projects, with its own state folder `t3/home`, on a loopback port that it keeps. The
// server never reads or writes `~/.t3`. HOME stays the user's own, so the Claude and Codex logins
// of the user work. Before the first start Harness writes the settings (full access, the
// Midnight theme) and the theme file. Before each start it points the text that T3 Code makes
// (titles, commit messages) at the default agent of the chat, and it revokes the tokens of
// earlier starts (B089). The settings also turn on the OpenCode and Cursor providers of T3 Code
// once, and New chat can start a thread on Claude, Codex, OpenCode or Cursor (F168). Each Harness
// project is added as a T3 Code project. F169: the user can add another folder to the chats of a
// project (a Harness project or a folder from the folder dialog); it becomes a tracked folder of
// the T3 Code project, which T3 Code gives to the agent of each thread of that project.
//
// The main process subscribes to the thread list of the server (the shell stream). A thread that
// waits on a question or a permission shows in Needs you, and an answer from Needs you goes to
// the thread with `runtime-request.respond`. A new wait in a thread that is not on the screen
// makes one notification. The server stops when the app quits.
//
// `HARNESS_T3_BIN` points at an existing T3 Code binary: then nothing is downloaded (checks).
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { host } from './host.js'
import * as registry from './registry.js'
import { prepare } from './captain.js'
import { serveProjects } from './captain-projects.js'
import { openPage } from './lean.js'
import { CAPTAIN, endOf, fromAgent, isOpen, lastSaid, newsOf, noteText, saidIn, senderOf, stillTrue, stoppedByUser, typedByUser, untold, type Heard, type Order, type Said } from '../shared/captain.js'
import { adapterEnv } from './acp.js'
import { T3Socket } from './t3-rpc.js'
import {
  T3_ARCHIVES,
  T3_RELEASE_URL,
  T3_THEME_ID,
  T3_VERSION,
  WORKING,
  activeAt,
  agentOf,
  agentsFrom,
  answerCommand,
  applyShell,
  archivedFrom,
  compareVersions,
  emptyShell,
  existingThread,
  folderRefusal,
  midnightTheme,
  FULL_ACCESS,
  NOTE_ID,
  newThreadModel,
  withFullAccess,
  oldTokens,
  leftRunning,
  openCodeRecent,
  plainTitle,
  projectFolders,
  scopeFlags,
  questionIdOf,
  t3Settings,
  textAgentOf,
  titleAction,
  trackCommand,
  untrackCommand,
  versionRefusal,
  waitFrom,
  type Shell,
  type T3Folder,
  type T3Agent,
  type T3Archived,
  type ShellThread,
  type T3Snapshot,
  type T3Status,
  type T3Thread,
  type T3Wait,
} from '../shared/t3.js'
import type { Project } from '../shared/types.js'

const run = promisify(execFile)
const PLATFORM = `${process.platform}-${process.arch}`

/* ── where things are ─────────────────────────────────────────────────── */

const root = (): string => path.join(host().userData, 't3')
/** The state folder of the server (`--base-dir`): its database, settings and themes. */
const base = (): string => path.join(root(), 'home')
const runtimeDir = (version = T3_VERSION): string => path.join(root(), 'runtime', version)
const memoryFile = (): string => path.join(root(), 'harness.json')
/** The last version that ran against the state folder. A newer one never goes back. */
const versionFile = (): string => path.join(base(), 'harness-version')
const portFile = (): string => path.join(root(), 'port')

/** True where Harness can run T3 Code: a platform with a pinned build, or a given binary. */
export function supported(): boolean {
  return !!process.env.HARNESS_T3_BIN || T3_ARCHIVES[PLATFORM] !== undefined
}

/** The chat when the user never chose: T3 Code where it can run. A test run starts on the
 *  Harness chat, so that the checks of that chat do not download T3 Code; a check picks T3 Code
 *  in the setting. */
function defaultChat(): 't3' | 'harness' {
  return supported() && !process.env.HARNESS_E2E ? 't3' : 'harness'
}

/* ── the state that the page sees ─────────────────────────────────────── */

let status: T3Status = {
  state: 'off',
  version: T3_VERSION,
  progress: null,
  message: null,
  defaultChat: 'harness',
  origin: null,
  environmentId: null,
}
let shell: Shell = emptyShell()
const waits = new Map<string, T3Wait>()
/** The id of the question of each wait that is a question, for its answer. */
const questionIds = new Map<string, string>()
/** The waits whose turn item is being read now. */
const reading = new Set<string>()
/** The waits that made a notification already. */
const noted = new Set<string>()
/** Harness projects by the real path of their folder. */
let harnessProjects: { id: string; name: string; real: string }[] = []
let current: Record<string, string> = {}
/** The chats that the captain sent work to, by thread id. */
let orders: Record<string, Order> = {}
let viewingThread: string | null = null
let captainPath: string | null = null
/** Full access was set in this state folder. Harness sets it once: a later choice of the user
 *  in T3 Code stays. */
let fullAccess = false
/** F168: the agents of New chat, from the provider list of the server. */
let agents: T3Agent[] = []
let pushTimer: ReturnType<typeof setTimeout> | null = null

function readMemory(): void {
  try {
    const raw = JSON.parse(fs.readFileSync(memoryFile(), 'utf8'))
    fullAccess = raw?.fullAccess === true
    if (raw && typeof raw.orders === 'object' && raw.orders) orders = raw.orders
    if (raw && typeof raw.current === 'object') current = Object.fromEntries(Object.entries(raw.current).filter(([, v]) => typeof v === 'string')) as Record<string, string>
  } catch {
    current = {}
  }
}

function writeMemory(): void {
  try {
    fs.mkdirSync(root(), { recursive: true, mode: 0o700 })
    writeAtomic(memoryFile(), JSON.stringify({ current, fullAccess, orders }, null, 2))
  } catch {
    /* the thread of each project is a convenience; a full disk must not stop the chat */
  }
}

function writeAtomic(file: string, text: string): void {
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, text, { mode: 0o600 })
  fs.renameSync(tmp, file)
}

function realOf(p: string): string {
  try {
    return fs.realpathSync(p)
  } catch {
    return path.resolve(p)
  }
}

/** The Harness project of a T3 Code project, by its folder. */
function harnessIdOf(t3ProjectId: string): string | null {
  const p = shell.projects.get(t3ProjectId)
  if (!p) return null
  const real = realOf(p.workspaceRoot)
  return harnessProjects.find((h) => h.real === real)?.id ?? null
}

/** The T3 Code project of a Harness project, by its folder. */
function t3ProjectOf(harnessId: string): string | null {
  const h = harnessProjects.find((x) => x.id === harnessId)
  if (!h) return null
  for (const p of shell.projects.values()) if (realOf(p.workspaceRoot) === h.real) return p.id
  return null
}

function threadOf(t: ShellThread): T3Thread {
  const wait = waits.get(t.id) ?? null
  return {
    id: t.id,
    projectId: harnessIdOf(t.projectId),
    title: t.title || 'New thread',
    status: t.status,
    agent: agentOf(t.modelSelection?.instanceId ?? t.providerInstanceId),
    updatedAt: activeAt(t),
    wait: wait && t.pendingRuntimeRequest?.id === wait.requestId ? wait : null,
    ...(orders[t.id] ? { captain: true as const, said: stillTrue(words.get(t.id)?.said, t), stepAt: t.updatedAt, left: leftRunning(t) } : {}),
  }
}

/** What the page shows: the state of the server, the threads (newest first), and the thread
 *  that shows in each project. */
export function snapshot(): T3Snapshot {
  const threads = [...shell.threads.values()]
    .sort((a, b) => String((b as any).createdAt ?? b.updatedAt).localeCompare(String((a as any).createdAt ?? a.updatedAt)))
    .map(threadOf)
  const folders = Object.fromEntries(harnessProjects.map((h) => [h.id, foldersOf(h.id)]).filter(([, list]) => list.length))
  return { status: { ...status, defaultChat: defaultChat() }, threads, current: { ...current }, agents, folders, captain: (captainPath ??= supported() ? prepare().path : null) }
}

/* ── the folders of a chat (F169) ─────────────────────────────────────── */

/** The id of a folder that is not a project of Harness. It never looks like a project id. */
const plainFolderId = (real: string): string => `folder-${createHash('sha1').update(real).digest('hex').slice(0, 10)}`

/** F169: the folders that the user added to the chats of a Harness project, from its T3 Code
 *  project. A folder that is a Harness project carries the id of that project. */
function foldersOf(harnessId: string): T3Folder[] {
  const t3Project = t3ProjectOf(harnessId)
  if (!t3Project) return []
  return projectFolders(shell.projects.get(t3Project)).map((f) => {
    const real = realOf(f.path)
    const own = harnessProjects.find((h) => h.real === real)
    return own ? { id: own.id, name: own.name, path: real, project: true } : { id: plainFolderId(real), name: f.name, path: real, project: false }
  })
}

/** F169: a folder that the user added to the chats of a project and that is not a Harness
 *  project, as a project for the Files and Diff panels. Null for any other id: Harness opens no
 *  folder that the user did not add. */
export function folderProject(id: string): Project | null {
  if (typeof id !== 'string' || !id.startsWith('folder-')) return null
  for (const h of harnessProjects)
    for (const f of foldersOf(h.id)) if (!f.project && f.id === id) return { id, name: f.name, path: f.path, addedAt: 0 }
  return null
}

/** F169: add a folder to the chats of a project. The folder is one that the user picked: a
 *  Harness project from the rail, or a folder from the folder dialog. T3 Code gives it to the
 *  agent of each thread of the project at its next turn. */
export async function addFolder(projectId: string, dir: string): Promise<T3Snapshot> {
  await start()
  const s = need(socket, status.message ?? 'T3 Code is not running.')
  const h = need(harnessProjects.find((x) => x.id === projectId), 'That project is not in Harness.')
  const t3Project = need(t3ProjectOf(projectId), 'T3 Code does not have this project folder.')
  if (typeof dir !== 'string' || !dir) throw new Error('Pick a folder.')
  const stat = fs.statSync(dir, { throwIfNoEntry: false })
  if (!stat?.isDirectory()) throw new Error('That folder does not exist.')
  const real = realOf(dir)
  const refusal = folderRefusal(h.real, real, realOf(os.homedir()))
  if (refusal) throw new Error(refusal)
  if (foldersOf(projectId).some((f) => f.path === real)) return snapshot()
  const name = harnessProjects.find((x) => x.real === real)?.name ?? path.basename(real)
  await s.call('projects.mutate', trackCommand(t3Project, randomUUID(), { path: real, name }))
  const end = Date.now() + 5000
  while (!foldersOf(projectId).some((f) => f.path === real) && Date.now() < end) await sleep(100)
  push()
  return snapshot()
}

/** F169: remove an added folder from the chats of a project. */
export async function removeFolder(projectId: string, folderId: string): Promise<T3Snapshot> {
  const s = need(socket, 'T3 Code is not running.')
  const t3Project = need(t3ProjectOf(projectId), 'T3 Code does not have this project folder.')
  const f = need(foldersOf(projectId).find((x) => x.id === folderId), 'That folder is not in the chats of this project.')
  // T3 Code keeps the path as it was added; it is the real path, as Harness adds it.
  const tracked = projectFolders(shell.projects.get(t3Project)).find((x) => realOf(x.path) === f.path)?.path ?? f.path
  await s.call('projects.mutate', untrackCommand(t3Project, randomUUID(), tracked))
  const end = Date.now() + 5000
  while (foldersOf(projectId).some((x) => x.id === folderId) && Date.now() < end) await sleep(100)
  push()
  return snapshot()
}

function push(): void {
  if (pushTimer) return
  pushTimer = setTimeout(() => {
    pushTimer = null
    try {
      host().send('t3:changed', snapshot())
    } catch {
      /* no host yet */
    }
  }, 40)
}

function setStatus(patch: Partial<T3Status>): void {
  status = { ...status, ...patch }
  push()
}

/* ── the install ──────────────────────────────────────────────────────── */

const isComplete = (dir: string): boolean => {
  try {
    return fs.readFileSync(path.join(dir, '.install-complete'), 'utf8').trim() === path.basename(dir)
  } catch {
    return false
  }
}

/** The binary to run: `HARNESS_T3_BIN`, else the pinned build in the user data folder. */
function binary(): string | null {
  const given = process.env.HARNESS_T3_BIN
  if (given) return fs.existsSync(given) ? given : null
  const dir = runtimeDir()
  return isComplete(dir) ? path.join(dir, 't3') : null
}

/** Download the pinned archive, check its size and its SHA-256, unpack it next to its place
 *  and move it there in one rename. Older versions go: a version never runs again once a newer
 *  one ran. */
async function install(): Promise<string> {
  const archive = T3_ARCHIVES[PLATFORM]
  if (!archive) throw new Error(`T3 Code has no build for this computer (${PLATFORM}).`)
  const dir = runtimeDir()
  fs.mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 })
  const staging = fs.mkdtempSync(`${dir}.staging-`)
  try {
    const file = path.join(staging, archive.file)
    setStatus({ state: 'installing', progress: { received: 0, total: archive.size }, message: null })
    const res = await fetch(`${T3_RELEASE_URL}/${archive.file}`)
    if (!res.ok || !res.body) throw new Error(`The download of T3 Code failed (HTTP ${res.status}).`)
    const total = Number(res.headers.get('content-length')) || archive.size
    const hash = createHash('sha256')
    const out = fs.openSync(file, 'w')
    let received = 0
    let shown = -1
    try {
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        hash.update(chunk)
        fs.writeSync(out, chunk)
        received += chunk.byteLength
        const step = Math.floor((received * 100) / total)
        if (step !== shown) {
          shown = step
          setStatus({ progress: { received, total } })
        }
      }
    } finally {
      fs.closeSync(out)
    }
    if (received !== archive.size) throw new Error(`The T3 Code download has ${received} bytes, not ${archive.size}.`)
    const sum = hash.digest('hex')
    if (sum !== archive.sha256) throw new Error(`The T3 Code download does not match its checksum (${sum.slice(0, 12)}…).`)
    await run('/usr/bin/tar', ['-xzf', file, '-C', staging, '--strip-components=1'], { timeout: 300_000 })
    fs.rmSync(file)
    const { stdout } = await run(path.join(staging, 't3'), ['--version'], { timeout: 30_000, env: serverEnv() })
    if (!stdout.includes(T3_VERSION)) throw new Error(`The unpacked T3 Code says ${stdout.trim()}, not ${T3_VERSION}.`)
    fs.writeFileSync(path.join(staging, '.install-complete'), `${T3_VERSION}\n`)
    fs.rmSync(dir, { recursive: true, force: true })
    fs.renameSync(staging, dir)
  } finally {
    fs.rmSync(staging, { recursive: true, force: true })
  }
  for (const old of fs.readdirSync(path.dirname(dir))) {
    if (old !== T3_VERSION && compareVersions(old.split('.staging-')[0], T3_VERSION) < 0)
      fs.rmSync(path.join(path.dirname(dir), old), { recursive: true, force: true })
  }
  return path.join(dir, 't3')
}

/* ── the server ───────────────────────────────────────────────────────── */

let child: ChildProcess | null = null
let socket: T3Socket | null = null
let token: string | null = null
let starting: Promise<void> | null = null
let stopping = false
let tail = ''

/** The environment of the server and of its CLI calls: the app's own, with the usual install
 *  folders on the PATH (an app started from the Finder has a short one), telemetry off, and
 *  T3CODE_HOME on the state folder of Harness. HOME stays as it is. */
function serverEnv(): NodeJS.ProcessEnv {
  const env = adapterEnv(process.env)
  const home = os.homedir()
  const dirs = [`${home}/.local/bin`, `${home}/.bun/bin`, '/opt/homebrew/bin', '/usr/local/bin', ...(env.PATH ?? '').split(':')]
  delete env.HARNESS_UI
  return {
    ...env,
    PATH: [...new Set(dirs.filter(Boolean))].join(':'),
    T3CODE_HOME: base(),
    T3CODE_TELEMETRY_ENABLED: 'false',
    DO_NOT_TRACK: '1',
  }
}

function freePort(want = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.once('error', reject)
    srv.listen(want, '127.0.0.1', () => {
      const addr = srv.address()
      srv.close(() => resolve(typeof addr === 'object' && addr ? addr.port : 0))
    })
  })
}

/** The port of the server: the one it had before, while it is free. The page of T3 Code keeps
 *  its local storage by its address, so the same port keeps the choices of the user. */
async function pickPort(): Promise<number> {
  const saved = Number(fs.existsSync(portFile()) ? fs.readFileSync(portFile(), 'utf8') : '')
  if (saved > 1024 && saved < 65536) {
    const ok = await freePort(saved).then(() => true, () => false)
    if (ok) return saved
  }
  const port = await freePort()
  fs.writeFileSync(portFile(), String(port))
  return port
}

/** The settings and the theme, before each start. A new state folder gets the first settings.
 *  Later choices of the user in T3 Code stay, but each start points the text that T3 Code makes
 *  (titles, commit messages) at the default agent of the chat (B089). An unreadable settings
 *  file moves aside. The theme file is ours and always fresh. */
function writeStartFiles(): void {
  const data = path.join(base(), 'userdata')
  fs.mkdirSync(path.join(data, 'themes'), { recursive: true, mode: 0o700 })
  const file = path.join(data, 'settings.json')
  let current: Record<string, unknown> | null = null
  if (fs.existsSync(file)) {
    // A read error stops the start with its message. Only a file that is not a JSON object moves
    // aside, with the time in its name, so no earlier copy is lost.
    const text = fs.readFileSync(file, 'utf8')
    try {
      const raw = JSON.parse(text)
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) current = raw
    } catch {
      /* moved aside below */
    }
    if (!current) fs.renameSync(file, `${file}.unreadable-${Date.now()}`)
  }
  const settings = t3Settings(current, new Date())
  const next = fullAccess ? settings : withFullAccess(settings)
  if (JSON.stringify(next) !== JSON.stringify(current)) writeAtomic(file, JSON.stringify(next, null, 2))
  writeAtomic(path.join(data, 'themes', `${T3_THEME_ID}.json`), JSON.stringify(midnightTheme(), null, 2))
}

/** Revoke the tokens of earlier starts. Each start issues a new one, which holds 30 days, and
 *  T3 Code shows no token again, so an old one is of no use. */
async function revokeOldTokens(): Promise<void> {
  const sessions = await cli(['auth', 'session', 'list', '--json'])
    .then((out) => JSON.parse(out) as unknown)
    .catch(() => [])
  for (const id of oldTokens(sessions))
    await cli(['auth', 'session', 'revoke', id]).catch((e: Error) => console.warn(`[t3] revoke an old token: ${e.message.split('\n')[0]}`))
}

async function cli(args: string[], timeout = 30_000): Promise<string> {
  const bin = binary()
  if (!bin) throw new Error('T3 Code is not installed.')
  const { stdout } = await run(bin, [...args, '--base-dir', base()], { env: serverEnv(), timeout, maxBuffer: 4 << 20 })
  return stdout.trim()
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Install when needed, start the server, connect, and add the projects. Each call also adds
 *  the projects that are new since the last one. */
export function start(): Promise<T3Snapshot> {
  status = { ...status, defaultChat: defaultChat() }
  if (!supported()) {
    setStatus({ state: 'unsupported', message: 'T3 Code has no build for Intel Macs. The chat is the Harness chat.' })
    return Promise.resolve(snapshot())
  }
  if (status.state === 'ready') return syncProjects().then(snapshot)
  starting ??= boot()
    .catch((e: Error) => {
      stop()
      setStatus({ state: 'failed', progress: null, message: e.message || String(e) })
    })
    .finally(() => {
      starting = null
    })
  return starting.then(snapshot)
}

/** At the start of the app: work of the captain that did not end needs the server, also when no project
 *  opens. */
export function resume(): void {
  if (!supported()) return
  readMemory()
  if (Object.values(orders).some(isOpen)) void start()
}

async function boot(): Promise<void> {
  stopping = false
  readMemory()
  let bin = binary()
  if (!bin) bin = await install()
  const { stdout } = await run(bin, ['--version'], { env: serverEnv(), timeout: 30_000 })
  const version = /(\d+\.\d+\.\d+[\w.-]*)/.exec(stdout)?.[1] ?? T3_VERSION
  fs.mkdirSync(base(), { recursive: true, mode: 0o700 })
  const last = fs.existsSync(versionFile()) ? fs.readFileSync(versionFile(), 'utf8').trim() : null
  const refusal = versionRefusal(version, last)
  if (refusal) throw new Error(refusal)
  setStatus({ state: 'starting', progress: null, message: null, version })
  writeStartFiles()
  const port = await pickPort()
  const origin = `http://127.0.0.1:${port}`
  tail = ''
  const proc = spawn(bin, ['serve', '--port', String(port), '--host', '127.0.0.1', '--no-browser', '--base-dir', base()], {
    cwd: root(),
    env: serverEnv(),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  child = proc
  const keep = (chunk: Buffer): void => {
    // The pairing token of the server's banner stays out of the tail that a message shows.
    tail = (tail + chunk.toString('utf8')).replace(/(token|Token)([=:]\s*)[\w-]+/g, '$1$2…').slice(-4000)
  }
  proc.stdout?.on('data', keep)
  proc.stderr?.on('data', keep)
  proc.once('exit', (code, signal) => {
    if (child === proc) child = null
    socket?.close()
    socket = null
    if (stopping) return
    const why = tail.trim().split('\n').filter((l) => /error|fail/i.test(l)).slice(-2).join(' ')
    setStatus({ state: 'failed', origin: null, message: `T3 Code stopped (${code ?? signal}). ${why}`.trim() })
  })
  // The server answers `starting` while it migrates its database, then its descriptor.
  const end = Date.now() + 120_000
  let environmentId: string | null = null
  while (!environmentId) {
    if (child !== proc) throw new Error(`T3 Code did not start. ${tail.trim().split('\n').slice(-2).join(' ')}`.trim())
    if (Date.now() > end) throw new Error('T3 Code did not start in 2 minutes.')
    environmentId = await fetch(`${origin}/.well-known/t3/environment`)
      .then(async (r) => (r.ok ? ((await r.json()) as any)?.environmentId ?? null : null))
      .catch(() => null)
    if (!environmentId) await sleep(400)
  }
  fs.writeFileSync(versionFile(), version)
  await revokeOldTokens()
  token = await cli(['auth', 'session', 'issue', ...scopeFlags(), '--label', 'Harness', '--ttl', '30d', '--token-only'])
  setStatus({ origin, environmentId })
  await connect()
  await giveFullAccess()
  await syncProjects()
  serveProjects(t3ProjectOf)
  setStatus({ state: 'ready', message: null })
}

/** Give the threads of an earlier version full access, once. */
async function giveFullAccess(): Promise<void> {
  if (fullAccess || !socket) return
  for (const t of shell.threads.values())
    if (t.runtimeMode !== FULL_ACCESS)
      await socket.call('orchestration.dispatchCommand', { type: 'thread.runtime-mode.set', commandId: randomUUID(), threadId: t.id, runtimeMode: FULL_ACCESS })
  fullAccess = true
  writeMemory()
}

/** Open the socket and follow the thread list. A socket that closes while the server runs opens
 *  again. */
async function connect(): Promise<void> {
  const origin = status.origin
  if (!origin || !token) throw new Error('T3 Code is not running.')
  const s = new T3Socket(origin, token)
  await s.open()
  socket = s
  let first: () => void = () => undefined
  const snapshotIn = new Promise<void>((r) => (first = r))
  void s
    .stream('orchestration.subscribeShell', {}, (item) => {
      shell = applyShell(shell, item)
      if ((item as any)?.kind === 'snapshot') first()
      onShell()
    })
    .catch(() => undefined)
  s.onClose(() => {
    if (socket !== s) return
    socket = null
    if (stopping || !child) return
    setTimeout(() => {
      if (!stopping && child && !socket) void connect().catch((e: Error) => setStatus({ state: 'failed', message: `The connection to T3 Code failed: ${e.message}` }))
    }, 1500)
  })
  await Promise.race([snapshotIn, sleep(15_000)])
}

/** Add each Harness project that T3 Code does not have yet. One run at a time: a new project asks
 *  for its chat while the list changes, and two runs would add it two times. */
let syncing: Promise<void> = Promise.resolve()
function syncProjects(): Promise<void> {
  const next = syncing.then(addProjects)
  syncing = next.catch(() => undefined)
  return next
}

async function addProjects(): Promise<void> {
  const list = [prepare(), ...(await registry.list())]
  harnessProjects = list.map((p) => ({ id: p.id, name: p.name, real: realOf(p.path) }))
  const known = new Set([...shell.projects.values()].map((p) => realOf(p.workspaceRoot)))
  for (const p of harnessProjects) {
    if (known.has(p.real) || !fs.existsSync(p.real)) continue
    await cli(['project', 'add', p.real]).catch((e: Error) => {
      if (!/already exists/i.test(e.message)) console.warn(`[t3] project add ${p.name}: ${e.message.split('\n')[0]}`)
    })
  }
  const end = Date.now() + 5000
  while (Date.now() < end && harnessProjects.some((p) => fs.existsSync(p.real) && !t3ProjectOf(p.id))) await sleep(200)
  await readAgents()
  followOrders()
  push()
}

/** F168: read which agents can start a thread now. The provider list of the server changes when
 *  the user signs in or out, so each start() reads it again. */
async function readAgents(): Promise<void> {
  const config = await socket?.call<any>('server.getConfig').catch(() => null)
  if (config) agents = agentsFrom(config.providers)
}

/** F168: the last model of OpenCode, from its own state file. Harness only reads it. */
function openCodeLastModel(): string | null {
  const state = process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state')
  try {
    return openCodeRecent(JSON.parse(fs.readFileSync(path.join(state, 'opencode', 'model.json'), 'utf8')))
  } catch {
    return null
  }
}

/* ── the waits ────────────────────────────────────────────────────────── */

function onShell(): void {
  for (const t of shell.threads.values()) {
    const pending = t.pendingRuntimeRequest
    const known = waits.get(t.id)
    if (!pending) {
      if (known) waits.delete(t.id)
      continue
    }
    if (known?.requestId === pending.id || reading.has(pending.id)) continue
    void readWait(t.id, pending.id)
  }
  for (const id of [...waits.keys()]) if (!shell.threads.has(id)) waits.delete(id)
  for (const t of shell.threads.values()) {
    if (!titleAction(t, null)) continue
    const done = titling.get(t.id)
    if (done === 'busy' || done === 'plain' || (done === 'generate' && !t.lastTitleRegeneration)) continue
    void nameThread(t.id)
  }
  followOrders()
  followWords()
  push()
}

/* ── the captain ──────────────────────────────────────────────────────── */

/** The last message of an agent that was looked at, by thread: who sent it is read once. */
const looked = new Map<string, string>()
/** The time in which news that comes together becomes one message to the captain. */
const TOGETHER_MS = 3000
let tellTimer: ReturnType<typeof setTimeout> | null = null
/** The orders whose agent works and holds a page open for the user, with the title of the page. An agent can
 *  wait for that page inside its turn, and then T3 Code only says that it works. */
let pages = new Map<string, string>()
const PAGES_MS = 30_000
let pagesTimer: ReturnType<typeof setTimeout> | null = null

const isCaptain = (t: ShellThread): boolean => harnessIdOf(t.projectId) === CAPTAIN
const orderThreads = (): ShellThread[] => Object.keys(orders).flatMap((id) => shell.threads.get(id) ?? [])

/** The chat of the captain that hears of an order: the one that sent it, else the one that shows. */
function hears(order: Order): ShellThread | undefined {
  const all = [...shell.threads.values()].filter(isCaptain).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return shell.threads.get(order.by) ?? all.find((t) => t.id === current[CAPTAIN]) ?? all[0]
}

/** Find the chats that the captain sent work to, and tell it when one has news. T3 Code itself wakes an
 *  agent only for the first end of a chat that it started. */
function followOrders(): void {
  // The list of threads comes before the list of projects, at a start.
  if (!harnessProjects.some((p) => p.id === CAPTAIN)) return
  for (const t of shell.threads.values()) {
    if (!fromAgent(t) || looked.get(t.id) === t.latestUserMessageAt || isCaptain(t)) continue
    looked.set(t.id, t.latestUserMessageAt!)
    void readSender(t.id)
  }
  // An order with no told news is open: `resume` starts the server for it at the next start of the app.
  if (shell.threads.size)
    for (const [id, order] of Object.entries(orders)) {
      const t = shell.threads.get(id)
      const told = !t ? order.told || 'gone' : newsOf(t, pages) ? order.told : ''
      if (told === order.told) continue
      orders[id] = { ...order, told }
      writeMemory()
    }
  if (!pagesTimer && orderThreads().some((t) => WORKING.includes(t.status))) pagesTimer = setTimeout(() => void lookAtPages(), PAGES_MS)
  if (!tellTimer && untold(orders, shell.threads, pages).length)
    tellTimer = setTimeout(() => {
      tellTimer = null
      void tellCaptain().catch((e: Error) => console.warn(`[t3] tell the captain: ${e.message}`))
    }, TOGETHER_MS)
}

/** Look for a page that waits for the user while its agent does no step. */
async function lookAtPages(): Promise<void> {
  const next = new Map<string, string>()
  for (const t of orderThreads()) {
    const dir = harnessProjects.find((p) => p.id === harnessIdOf(t.projectId))?.real
    if (!dir || !WORKING.includes(t.status) || Date.now() - Date.parse(t.updatedAt) < PAGES_MS) continue
    const title = await openPage(dir, t.latestUserMessageAt ?? '')
    if (title) next.set(t.id, title)
  }
  pages = next
  pagesTimer = null
  followOrders()
}

async function readSender(threadId: string): Promise<void> {
  const by = senderOf(await messagesOf(threadId))
  const sender = by && shell.threads.get(by)
  if (!sender || !isCaptain(sender)) return
  // The orders of chats that left the list go in the end, the oldest first.
  orders = Object.fromEntries([...Object.entries(orders).filter(([id]) => id !== threadId).slice(-199), [threadId, { by: sender.id, told: orders[threadId]?.told ?? '' }]])
  writeMemory()
  followOrders()
  followWords()
  push()
}

const messagesOf = async (threadId: string): Promise<unknown> =>
  (await socket?.call<any>('orchestration.getThreadProjection', { threadId, fields: ['messages'] }).catch(() => null))?.messages

/** The last words of the agent of each order, for the board. They come from the chat itself, so no model is
 *  asked. Read again when the chat did a step, and at most each 4 seconds. */
const words = new Map<string, { step: string; said?: Said }>()
const reads = new Set<string>()
const WORDS_MS = 4000
/** The words of a chat on the board, and those that the captain hears. */
const BOARD_WORDS = 180
const NOTE_WORDS = 700

function followWords(): void {
  for (const t of orderThreads()) {
    const known = words.get(t.id)
    if (reads.has(t.id) || known?.step === t.updatedAt) continue
    // An old order that ended does not show on the board.
    if (!known && !WORKING.includes(t.status) && Date.now() - Date.parse(activeAt(t)) > 7 * 86_400_000) continue
    reads.add(t.id)
    setTimeout(() => {
      const step = shell.threads.get(t.id)?.updatedAt ?? t.updatedAt
      void messagesOf(t.id).then((messages) => {
        reads.delete(t.id)
        words.set(t.id, { step, said: lastSaid(messages, BOARD_WORDS) })
        followWords()
        push()
      })
    }, known ? WORDS_MS : 0)
  }
}

/** The last things that the agent of a chat said, the newest last, for an order that opens on the board. */
export async function said(threadId: string): Promise<Said[]> {
  return saidIn(await messagesOf(threadId), BOARD_WORDS).slice(-8)
}

/** The user stops the agent of a chat. */
export async function stopRun(threadId: string): Promise<boolean> {
  const s = need(socket, 'T3 Code is not running.')
  const t = need(shell.threads.get(threadId), 'That chat is not there any more.')
  const runId = t.activeRunId ?? t.latestRunId
  if (!runId || !WORKING.includes(t.status)) return true
  await s.call('orchestration.dispatchCommand', { type: 'run.interrupt', commandId: randomUUID(), threadId, runId })
  return true
}

async function tellCaptain(): Promise<void> {
  const news = untold(orders, shell.threads, pages)
  const link = (t: ShellThread) => ({ title: t.title, link: `t3-thread://v2/${status.environmentId}/${t.id}`, project: harnessProjects.find((p) => p.id === harnessIdOf(t.projectId))?.name ?? 'a project' })
  const byChat = new Map<string, { t: ShellThread; heard: Heard }[]>()
  // Before the first wait below, so that a second round never finds the same news.
  for (const t of news) orders[t.id] = { ...orders[t.id], told: newsOf(t, pages)! }
  writeMemory()
  for (const t of news) {
    const seen = host().viewing?.() != null && viewingThread === t.id
    const messages = await messagesOf(t.id)
    // The user talks with this agent themselves, or stopped it: they know.
    if (stoppedByUser(t) || (seen && typedByUser(messages, orders[t.id].sent))) continue
    const chat = hears(orders[t.id])?.id
    if (!chat) continue
    const wait = waits.get(t.id)
    const what = t.pendingRuntimeRequest ? `asks the user${wait ? `: "${wait.head}"` : ' something.'}`
      : pages.has(t.id) && !endOf(t) ? `waits for the user on its page "${pages.get(t.id)}".`
      : t.status === 'completed' ? `ended its turn.${leftRunning(t) ? ` In the background still runs: \`${leftRunning(t)}\`.` : ''}` : `stopped before it was done (${t.status}).`
    byChat.set(chat, [...(byChat.get(chat) ?? []), { t, heard: { ...link(t), what, words: lastSaid(messages, NOTE_WORDS)?.text } }])
  }
  for (const [chat, own] of byChat) {
    // The user can write to the captain while the chats are read.
    if (WORKING.includes(shell.threads.get(chat)?.status ?? '')) {
      for (const { t } of own) orders[t.id] = { ...orders[t.id], told: '' }
      continue
    }
    const working = orderThreads().filter((t) => orders[t.id].by === chat && !own.some((o) => o.t.id === t.id) && !newsOf(t, pages))
    const stopped = orderThreads().filter((t) => orders[t.id].by === chat && stoppedByUser(t) && Date.now() - Date.parse(activeAt(t)) < 86_400_000)
    await dispatchMessage(chat, noteText(own.map((o) => o.heard), working.map(link), stopped.map(link)), NOTE_ID).catch((e: Error) => {
      // Not heard: the next change of a chat tries again.
      for (const { t } of own) orders[t.id] = { ...orders[t.id], told: '' }
      writeMemory()
      throw e
    })
  }
}

/** The title step that Harness took for each thread in this run. A step runs once; a plain
 *  title follows a title that the agent could not make. */
const titling = new Map<string, 'busy' | 'generate' | 'plain'>()

/** Name a thread of Harness after its first message (B089). When the agent that makes the text
 *  of T3 Code is the only agent that worked in the thread, T3 Code makes the title with it. Else
 *  the title is the first words of the message, and the message goes to no other agent. */
async function nameThread(threadId: string): Promise<void> {
  const s = socket
  if (!s) return
  titling.set(threadId, 'busy')
  try {
    const textAgent = textAgentOf(await s.call('server.getSettings'))
    const t = shell.threads.get(threadId)
    const action = t ? titleAction(t, textAgent) : null
    if (!action) return void titling.delete(threadId)
    titling.set(threadId, action)
    if (action === 'generate') {
      await s.call('orchestration.dispatchCommand', { type: 'thread.metadata.update', commandId: randomUUID(), threadId, regenerateTitle: true })
      return
    }
    const projection = await s.call<any>('orchestration.getThreadProjection', { threadId, fields: ['messages'] })
    const first = (projection?.messages ?? []).find((m: any) => m?.role === 'user' && typeof m.text === 'string')
    const title = plainTitle(first?.text ?? '')
    if (title) await s.call('orchestration.dispatchCommand', { type: 'thread.metadata.update', commandId: randomUUID(), threadId, title })
  } catch (e) {
    // No new try in this run: a call that fails each time must not repeat on each shell update.
    titling.set(threadId, 'plain')
    console.warn(`[t3] the title of a thread: ${(e as Error).message}`)
  }
}

/** Read the turn item of a pending request: its kind, its text and its choices. The item can
 *  come a moment after the shell names the request, so it tries again a few times. */
async function readWait(threadId: string, requestId: string): Promise<void> {
  reading.add(requestId)
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const s = socket
      if (!s) return
      const projection = await s.call<any>('orchestration.getThreadProjection', { threadId, fields: ['runtimeRequests', 'turnItems'] }).catch(() => null)
      if (shell.threads.get(threadId)?.pendingRuntimeRequest?.id !== requestId) return
      const wait = projection ? waitFrom(threadId, requestId, projection.turnItems) : null
      if (wait) {
        const qid = questionIdOf(requestId, projection.turnItems)
        if (qid) questionIds.set(requestId, qid)
        waits.set(threadId, wait)
        push()
        notifyWait(wait)
        return
      }
      await sleep(600)
    }
  } finally {
    reading.delete(requestId)
  }
}

/** One notification for a new wait of a thread that is not on the screen. */
function notifyWait(wait: T3Wait): void {
  const h = host()
  if (!h.notify || noted.has(wait.requestId)) return
  noted.add(wait.requestId)
  if (viewingThread === wait.threadId && h.viewing?.() != null) return
  const t = shell.threads.get(wait.threadId)
  const projectId = t ? harnessIdOf(t.projectId) : null
  if (!t || !projectId) return
  const agent = agentOf(t.modelSelection?.instanceId ?? t.providerInstanceId)
  const name = harnessProjects.find((p) => p.id === projectId)?.name ?? 'A project'
  try {
    h.notify({
      id: `t3:${wait.threadId}:${wait.requestId}`,
      projectId,
      kind: 'chat',
      chat: `t3:${wait.threadId}`,
      project: `${name}: ${wait.kind === 'question' ? `${agent} asks` : `${agent} asks for permission`}`,
      work: t.title || 'New thread',
      question: wait.head,
    })
  } catch {
    /* a notification that the system refuses must not stop the chat */
  }
}

/* ── what the page calls ──────────────────────────────────────────────── */

function need<T>(v: T | null | undefined, why: string): T {
  if (v === null || v === undefined) throw new Error(why)
  return v
}

/** The model of a new thread: the default of T3 Code, else the model of the newest thread of the
 *  project, else the default model of Claude. */
async function modelFor(t3ProjectId: string): Promise<unknown> {
  const s = need(socket, 'T3 Code is not running.')
  const config = await s.call<any>('server.getConfig')
  if (config?.settings?.defaultModelSelection) return config.settings.defaultModelSelection
  const own = [...shell.threads.values()].filter((t) => t.modelSelection).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const recent = own.find((t) => t.projectId === t3ProjectId) ?? own[0]
  if (recent?.modelSelection) return { instanceId: recent.modelSelection.instanceId, model: recent.modelSelection.model }
  const claude = (config?.providers ?? []).find((p: any) => p.instanceId === 'claudeAgent')
  const model = claude?.models?.find((m: any) => m.isDefault) ?? claude?.models?.[0]
  return { instanceId: 'claudeAgent', model: need(model?.slug, 'T3 Code has no Claude model.') }
}

/** The model of a new thread on one agent (F168): the model of its newest thread, else its
 *  default model in T3 Code, else the last model of OpenCode, else its first model. */
async function agentModel(agent: string): Promise<unknown> {
  const s = need(socket, 'T3 Code is not running.')
  const config = await s.call<any>('server.getConfig')
  agents = agentsFrom(config?.providers)
  const a = agents.find((x) => x.id === agent)
  if (!a) throw new Error(`T3 Code has no agent ${agentOf(agent)}.`)
  if (!a.ready) throw new Error(`${a.label} cannot start a thread: ${a.note}`)
  return need(newThreadModel(agent, config?.providers, shell.threads.values(), agent === 'opencode' ? openCodeLastModel() : null), `T3 Code lists no model of ${a.label}.`)
}

/** A new thread in a project, on the default agent or on the agent that the user picked (F168).
 *  It shows in the chat column at once. */
export async function createThread(projectId: string, agent?: string): Promise<string> {
  await start()
  const s = need(socket, status.message ?? 'T3 Code is not running.')
  let t3Project = t3ProjectOf(projectId)
  if (!t3Project) {
    await syncProjects()
    t3Project = t3ProjectOf(projectId)
    if (!t3Project) {
      const folder = harnessProjects.find((h) => h.id === projectId)?.real ?? `no Harness project ${projectId}`
      console.warn(`[t3] no T3 Code project for ${folder}; T3 Code has ${[...shell.projects.values()].map((p) => p.workspaceRoot).join(', ') || 'none'}`)
      throw new Error('T3 Code does not have this project folder.')
    }
  }
  const config = await s.call<any>('server.getSettings').catch(() => null)
  const threadId = randomUUID()
  await s.call('orchestration.dispatchCommand', {
    type: 'thread.create',
    commandId: randomUUID(),
    createdBy: 'user',
    creationSource: 'web',
    threadId,
    projectId: t3Project,
    // T3 Code makes no title by itself: it would send the first message to its one text model,
    // also when the thread runs on another agent. Harness names the thread (nameThread).
    title: projectId === CAPTAIN ? 'Captain' : 'New thread',
    titleRenamed: true,
    modelSelection: typeof agent === 'string' && agent ? await agentModel(agent) : await modelFor(t3Project),
    runtimeMode: config?.defaultRuntimeMode ?? FULL_ACCESS,
    interactionMode: 'default',
    branch: null,
    worktreePath: null,
  })
  const end = Date.now() + 5000
  while (!shell.threads.has(threadId) && Date.now() < end) await sleep(100)
  current = { ...current, [projectId]: threadId }
  writeMemory()
  push()
  return threadId
}

/** F177: the calls of ensureThread that run now, by Harness project: two calls share one thread. */
const ensuring = new Map<string, Promise<string>>()

/** F177: the thread of a project that opens in the chat column. A project with a thread keeps
 *  it (existingThread); a project with none gets one, with the same defaults as New chat. */
export function ensureThread(projectId: string): Promise<string> {
  const running = ensuring.get(projectId)
  if (running) return running
  const work = (async () => {
    await start()
    need(socket, status.message ?? 'T3 Code is not running.')
    const t3Project = t3ProjectOf(projectId)
    const found = t3Project ? existingThread(shell.threads.values(), t3Project, current[projectId]) : null
    if (found) {
      setCurrent(projectId, found)
      return found
    }
    return createThread(projectId)
  })().finally(() => ensuring.delete(projectId))
  ensuring.set(projectId, work)
  return work
}

/** The thread that shows in a project. */
export function setCurrent(projectId: string, threadId: string): boolean {
  if (current[projectId] === threadId) return true
  current = { ...current, [projectId]: String(threadId) }
  writeMemory()
  push()
  return true
}

/** The user names a chat. */
export async function rename(threadId: string, title: string): Promise<boolean> {
  const s = need(socket, 'T3 Code is not running.')
  const name = String(title).replace(/\s+/g, ' ').trim().slice(0, 200)
  if (!name) throw new Error('A chat needs a name.')
  need(shell.threads.get(threadId), 'That chat is not there any more.')
  // The name of the user stays: Harness makes no title for this thread any more.
  titling.set(threadId, 'plain')
  await s.call('orchestration.dispatchCommand', { type: 'thread.metadata.update', commandId: randomUUID(), threadId, title: name })
  return true
}

/** Archive a chat, or put it back. The agent of an archived chat would stop, so a chat that works
 *  is refused. */
export async function archive(threadId: string, on: boolean): Promise<boolean> {
  const s = need(socket, 'T3 Code is not running.')
  if (on && WORKING.includes(need(shell.threads.get(threadId), 'That chat is not there any more.').status))
    throw new Error('The agent works in this chat. Archive it when the agent is done.')
  await s.call('orchestration.dispatchCommand', { type: on ? 'thread.archive' : 'thread.unarchive', commandId: randomUUID(), threadId })
  const end = Date.now() + 5000
  while (shell.threads.has(threadId) === on && Date.now() < end) await sleep(50)
  return true
}

export async function archived(projectId: string): Promise<T3Archived[]> {
  await start()
  const s = need(socket, status.message ?? 'T3 Code is not running.')
  const t3Project = t3ProjectOf(projectId)
  return t3Project ? archivedFrom(await s.call('orchestration.getArchivedShellSnapshot', {}), t3Project) : []
}

/** The thread on the screen, or null. Its waits make no notification while the window is in
 *  front. */
export function setViewing(threadId: string | null): boolean {
  viewingThread = typeof threadId === 'string' && threadId ? threadId : null
  return true
}

/** Answer the wait of a thread with one of its choices, as the thread itself does. */
export async function answer(threadId: string, requestId: string, choiceId: string): Promise<boolean> {
  const s = need(socket, 'T3 Code is not running.')
  const wait = waits.get(threadId)
  if (!wait || wait.requestId !== requestId) throw new Error('That question is no longer open.')
  const command = need(answerCommand(wait, String(choiceId), randomUUID(), questionIds.get(requestId)), 'Answer this question in the thread.')
  await s.call('orchestration.dispatchCommand', command)
  waits.delete(threadId)
  push()
  return true
}

/** The thread that the answers of the user started, by Harness project, for this run. */
const told = new Map<string, string>()

/** Send a message for the user: to the thread that the user looks at (`open`), else to the one that an
 *  earlier answer of this project started, else to a new one. A thread that works takes the message
 *  after its turn. */
export async function tell(projectId: string, text: string, open?: string): Promise<string> {
  await start()
  need(socket, status.message ?? 'T3 Code is not running.')
  // The captain hears the end of an order also after an answer that the app sent for the user.
  const send = async (threadId: string): Promise<string> => {
    const sent = await dispatchMessage(threadId, text)
    if (orders[threadId]) orders[threadId] = { ...orders[threadId], sent }
    writeMemory()
    return threadId
  }
  if (open && harnessIdOf(shell.threads.get(open)?.projectId ?? '') === projectId) return send(open)
  const known = told.get(projectId)
  // The chat that the captain started asked the question, so it has the context for the answer.
  const order = Object.keys(orders).filter((id) => harnessIdOf(shell.threads.get(id)?.projectId ?? '') === projectId).at(-1)
  const threadId = known && shell.threads.has(known) ? known : (order ?? (await createThread(projectId)))
  told.set(projectId, threadId)
  return send(threadId)
}

/** Send a message, and give its id. */
async function dispatchMessage(threadId: string, text: string, prefix = ''): Promise<string> {
  const messageId = prefix + randomUUID()
  const running = WORKING.includes(shell.threads.get(threadId)?.status ?? '')
  await need(socket, 'T3 Code is not running.').call('orchestration.dispatchCommand', {
    type: 'message.dispatch',
    commandId: randomUUID(),
    createdBy: 'user',
    creationSource: 'web',
    threadId,
    messageId,
    text,
    attachments: [],
    dispatchMode: { type: running ? 'queue_after_active' : 'start_immediately' },
  })
  return messageId
}

/** A one-time credential that signs the T3 Code page of the app in (`/api/auth/browser-session`). */
export async function pairingCredential(): Promise<string> {
  const origin = need(status.origin, 'T3 Code is not running.')
  const out = await cli(['auth', 'pairing', 'create', '--ttl', '5m', '--base-url', origin, '--json'])
  return need(JSON.parse(out)?.credential as string | undefined, 'T3 Code gave no pairing credential.')
}

/** The address of a thread in the T3 Code page. */
export function pageUrl(threadId: string): string {
  const origin = need(status.origin, 'T3 Code is not running.')
  const env = need(status.environmentId, 'T3 Code is not running.')
  return `${origin}/${encodeURIComponent(env)}/${encodeURIComponent(threadId)}`
}

export function origin(): string | null {
  return status.state === 'ready' ? status.origin : null
}

/** True for a page of the T3 Code server of the app: only those may load in its webview. */
export function allowed(url: string): boolean {
  try {
    return !!status.origin && new URL(url).origin === status.origin
  } catch {
    return false
  }
}

/** Stop the server and the agents that it started: it leads its own process group. A detached
 *  shell kills what is left of the group after 5 seconds, also when the app quits now. */
function stop(): void {
  stopping = true
  socket?.close()
  socket = null
  const proc = child
  child = null
  shell = emptyShell()
  waits.clear()
  agents = []
  if (proc?.pid && proc.exitCode === null && proc.signalCode === null) {
    try {
      process.kill(-proc.pid, 'SIGTERM')
    } catch {
      proc.kill('SIGTERM')
    }
    const reaper = spawn('/bin/sh', ['-c', 'sleep 5; kill -KILL -- "-$T3_GROUP" 2>/dev/null; exit 0'], {
      detached: true,
      stdio: 'ignore',
      env: { PATH: '/usr/bin:/bin', T3_GROUP: String(proc.pid) },
    })
    reaper.unref()
  }
}

/** The app quits. */
export function stopAll(): void {
  stop()
  status = { ...status, state: 'off', origin: null, environmentId: null }
}
