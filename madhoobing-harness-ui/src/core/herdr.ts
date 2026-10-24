// herdr client.
//
// herdr owns the agents: a background server whose terminals outlive this app, the
// machine sleeping, and the network dropping. We are a reader of that runtime, never
// its owner - which is why switching projects here cannot kill anything.
//
// Transport is newline-delimited JSON over a unix socket. No dependency.
// Shapes below are taken from a running herdr 0.7.5, not from the docs.
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { insideProject, legacySessionName, namedSocket, projectRoot, sessionName, sessionSocket } from './session-identity.js'
import { openerEnv } from './opener.js'
import type { AgentState, Pane } from '../shared/types.js'

const SOCKET =
  process.env.HERDR_SOCKET_PATH || path.join(os.homedir(), '.config', 'herdr', 'herdr.sock')

/** Each project runs its own herdr session, so its state lives on that session's socket.
 *  The default socket is the fallback for anything not opened through the app. */
export async function projectSession(projectPath: string, projectName: string, list = listPanes): Promise<{ name: string; socket: string }> {
  const name = sessionName(projectPath)
  const socket = sessionSocket(projectPath)
  if (existsSync(socket)) return { name, socket }
  const legacy = legacySessionName(projectName)
  const oldSocket = namedSocket(legacy)
  if (existsSync(oldSocket)) {
    const res = await list(oldSocket).catch(() => null)
    const panes: any[] = res?.panes || []
    if (panes.some((p) => typeof p.cwd === 'string' && p.cwd && projectRoot(p.cwd) === projectRoot(projectPath))
      && panes.every((p) => insideProject(p.cwd, projectPath)
      && (!p.foreground_cwd || insideProject(p.foreground_cwd, projectPath))))
      return { name: legacy, socket: oldSocket }
  }
  return { name, socket }
}

export async function socketFor(projectPath: string, projectName = path.basename(projectPath), list = listPanes): Promise<string> {
  const own = await projectSession(projectPath, projectName, list)
  return existsSync(own.socket) ? own.socket : SOCKET
}

export function socketPath(): string {
  return SOCKET
}

export function installed(): boolean {
  return existsSync(SOCKET)
}

/** Panes this app creates carry the same surroundings as its terminals: see terminal.ts.
 *  herdr takes env as an object, and passing a list makes it refuse the whole call. */
const AGENT_ENV: Record<string, string> = { LAVISH_AXI_NO_OPEN: '1', HARNESS_UI: '1' }
/** Those, and the `open` that keeps this project's pages in the app. The PATH stays the
 *  session server's own. */
function paneEnv(projectPath: string, extra: Record<string, string> = {}): Record<string, string> {
  const { PATH: _, ...opener } = openerEnv(projectPath)
  return { ...AGENT_ENV, ...opener, ...extra }
}

let seq = 0

function listPanes(socket: string): Promise<any> {
  return call('pane.list', {}, socket)
}

/** One request, one connection. herdr answers in single-digit milliseconds and a pooled
 *  socket would only add a reconnect path to get wrong. */
function call(
  method: string,
  params: Record<string, unknown> = {},
  socket = SOCKET,
  timeout = 5000,
): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!existsSync(socket)) return reject(new Error('herdr is not running'))
    const id = `ui_${++seq}`
    const sock = net.createConnection(socket)
    let buf = ''
    const done = (err: Error | null, value?: any): void => {
      sock.destroy()
      clearTimeout(timer)
      if (err) reject(err)
      else resolve(value)
    }
    const timer = setTimeout(() => done(new Error(`herdr timed out on ${method}`)), timeout)

    sock.on('error', (e) => done(e))
    sock.on('connect', () => sock.write(JSON.stringify({ id, method, params }) + '\n'))
    sock.on('data', (chunk) => {
      buf += chunk.toString()
      let nl: number
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl).trim()
        buf = buf.slice(nl + 1)
        if (!line) continue
        let msg: any
        try {
          msg = JSON.parse(line)
        } catch {
          continue
        }
        if (msg.id !== id) continue
        if (msg.error) return done(new Error(msg.error.message || msg.error.code))
        return done(null, msg.result)
      }
    })
  })
}

function toState(raw: unknown): AgentState {
  const s = String(raw || '').toLowerCase()
  return s === 'working' || s === 'blocked' || s === 'idle' || s === 'done'
    ? (s as AgentState)
    : 'unknown'
}

/** Pane IDs are local to a server. Keep a route for each returned handle so an action
 *  cannot reach a same-numbered pane in another project session. */
const paneRoutes = new Map<string, { id: string; socket: string }>()

function paneRef(id: string, socket: string): string {
  const ref = `${createHash('sha256').update(socket).digest('hex').slice(0, 24)}:${id}`
  paneRoutes.set(ref, { id, socket })
  return ref
}

function paneRoute(ref: string): { id: string; socket: string } {
  const route = paneRoutes.get(ref)
  if (!route) throw new Error('Unknown pane. Refresh the project panes.')
  return route
}

function projectPanes(panes: any[], projectPath: string, socket: string): Pane[] {
  return panes.filter((p) => insideProject(p.foreground_cwd || p.cwd, projectPath)).map((p) => ({
    id: paneRef(String(p.pane_id), socket),
    title: String(p.agent || p.terminal_title_stripped || 'shell').slice(0, 18),
    state: toState(p.agent_status),
    agent: p.agent ? String(p.agent) : null,
    message: p.terminal_title_stripped ? String(p.terminal_title_stripped) : null,
  }))
}

/** A pane belongs to a project when it is working inside it. Matching on the directory
 *  rather than a label means a pane counts the moment someone cds into the project,
 *  however the workspace happens to be named. */
export async function panesFor(projectPath: string, projectName?: string): Promise<Pane[]> {
  const socket = await socketFor(projectPath, projectName)
  const res = await call('pane.list', {}, socket)
  return projectPanes(res?.panes || [], projectPath, socket)
}

/** One pane.list per socket per poll, with at most four requests in flight. */
export async function panesByProject(
  roots: { id: string; path: string; name: string }[],
): Promise<Record<string, Pane[]>> {
  const out: Record<string, Pane[]> = {}
  const reads = new Map<string, Promise<any>>()
  const list = (socket: string): Promise<any> => {
    if (!reads.has(socket)) reads.set(socket, listPanes(socket).catch(() => null))
    return reads.get(socket)!
  }
  const groups = new Map<string, typeof roots>()
  let index = 0
  await Promise.all(Array.from({ length: Math.min(4, roots.length) }, async () => {
    while (index < roots.length) {
      const r = roots[index++]
      const socket = await socketFor(r.path, r.name, list)
      const group = groups.get(socket) || []
      group.push(r)
      groups.set(socket, group)
    }
  }))
  const entries = [...groups]
  index = 0
  await Promise.all(Array.from({ length: Math.min(4, entries.length) }, async () => {
    while (index < entries.length) {
      const [socket, projects] = entries[index++]
      const res = await list(socket)
      for (const r of projects) out[r.id] = projectPanes(res?.panes || [], r.path, socket)
    }
  }))
  return out
}

/** What the dock renders. `recent` is the wrapped scrollback and gives the most history,
 *  but a pane that has not scrolled yet has none - so a fresh pane reads empty there and
 *  fills in from what is actually on screen. */
export async function readPane(paneId: string, lines = 160): Promise<string> {
  const { id, socket } = paneRoute(paneId)
  const scrollback = await call('pane.read', { pane_id: id, source: 'recent', lines }, socket)
  const text = String(scrollback?.read?.text ?? '')
  if (text.trim()) return text
  const visible = await call('pane.read', { pane_id: id, source: 'visible', lines }, socket)
  return String(visible?.read?.text ?? '')
}

/** Type into a pane. Text and keystrokes are separate calls in herdr: send_text puts the
 *  characters in, send_keys presses a key by name, and its `keys` is a list. Sending the
 *  text as a key name is what a shell would receive as nothing at all. */
export async function sendKeys(paneId: string, text: string): Promise<void> {
  const { id, socket } = paneRoute(paneId)
  await call('pane.send_text', { pane_id: id, text }, socket)
  await call('pane.send_keys', { pane_id: id, keys: ['enter'] }, socket)
}

/** The workspace a project's panes live in, if it has one. */
async function workspaceOf(projectPath: string, socket = SOCKET): Promise<string> {
  const res = await call('pane.list', {}, socket)
  const hit = (res?.panes || []).find((p: any) => insideProject(p.cwd || p.foreground_cwd, projectPath))
  return hit ? String(hit.workspace_id) : ''
}

/** One workspace per project. Creating one also gives it a first pane in the project
 *  directory, so this returns a workspace you can immediately talk to. */
export async function ensureWorkspace(projectPath: string, label: string, socket?: string, focus = false): Promise<string> {
  socket ??= await socketFor(projectPath, label)
  const found = await workspaceOf(projectPath, socket)
  if (found) {
    if (focus) await call('workspace.focus', { workspace_id: found }, socket)
    return found
  }
  const made = await call('workspace.create', { cwd: projectPath, label, env: paneEnv(projectPath), focus }, socket)
  return String(made?.workspace?.workspace_id ?? '')
}

/** Put an agent in a pane. herdr knows how to launch the supported ones, so the app
 *  never hardcodes a command line. */
export async function startAgent(paneId: string, kind = 'claude'): Promise<void> {
  const { id, socket } = paneRoute(paneId)
  // herdr answers when the agent is ready for input, which takes longer than a plain call.
  await call('agent.start', { pane_id: id, name: kind, kind, timeout_ms: 30_000 }, socket, 35_000)
}

/** A pane in the project's workspace, in the project directory. The first one comes free
 *  with the workspace; after that each is a new tab. `env` adds to the pane's surroundings,
 *  for example the account folder a backup agent runs on. */
export async function newPane(projectPath: string, label: string, env: Record<string, string> = {}): Promise<string> {
  const socket = await socketFor(projectPath, label)
  const found = await workspaceOf(projectPath, socket)
  if (!found) {
    const made = await call('workspace.create', { cwd: projectPath, label, env: paneEnv(projectPath, env) }, socket)
    return paneRef(String(made?.root_pane?.pane_id ?? ''), socket)
  }
  const res = await call('tab.create', { workspace_id: found, cwd: projectPath, env: paneEnv(projectPath, env) }, socket)
  return paneRef(String(res?.root_pane?.pane_id ?? ''), socket)
}

/** Roll a project's panes up into one state, because the dashboard asks one question per
 *  project. Blocked wins over working: blocked is the one that wants you. */
export function rollup(panes: Pane[]): AgentState {
  if (panes.some((p) => p.state === 'blocked')) return 'blocked'
  if (panes.some((p) => p.state === 'working')) return 'working'
  if (panes.length) return 'idle'
  return 'unknown'
}
