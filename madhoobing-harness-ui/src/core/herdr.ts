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
import { askFromScreen, type TerminalAsk } from '../shared/ask.js'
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
const AGENT_ENV: Record<string, string> = { HARNESS_UI: '1' }
/** Those, and the `open` that keeps this project's pages in the app. The PATH stays the
 *  session server's own. */
function paneEnv(projectPath: string): Record<string, string> {
  const { PATH: _, ...opener } = openerEnv(projectPath)
  return { ...AGENT_ENV, ...opener }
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
  return withAsks(projectPanes(res?.panes || [], projectPath, socket))
}

async function screenAsk(paneId: string): Promise<TerminalAsk | null> {
  const { id, socket } = paneRoute(paneId)
  const res = await call('pane.read', { pane_id: id, source: 'visible' }, socket)
  return askFromScreen(String(res?.read?.text ?? ''))
}

/** Herdr says that an agent waits, not what it asks: the question is on its screen. */
async function withAsks(panes: Pane[]): Promise<Pane[]> {
  return Promise.all(panes.map(async (p) => {
    const ask = p.state === 'blocked' ? await screenAsk(p.id).catch(() => null) : null
    return ask ? { ...p, ask } : p
  }))
}

/** Take one choice of the question on the screen, with the keys that a person presses. The
 *  screen is read again first: an answer never goes to a question that the user did not see. */
export async function answerPane(paneId: string, question: string, choice: string): Promise<void> {
  const { id, socket } = paneRoute(paneId)
  const same = (a: TerminalAsk | null): a is TerminalAsk => !!a && a.question === question && a.sendable && a.choices.includes(choice)
  const ask = await screenAsk(paneId)
  if (!same(ask)) throw new Error('The question in the terminal changed. Open the terminal.')
  const steps = ask.choices.indexOf(choice) - ask.at
  for (let i = 0; i < Math.abs(steps); i++) await call('pane.send_keys', { pane_id: id, keys: [steps > 0 ? 'down' : 'up'] }, socket)
  // The list draws the move before Enter takes the choice.
  for (let i = 0; steps && i < 20; i++) {
    await new Promise((r) => setTimeout(r, 50))
    const now = await screenAsk(paneId)
    if (same(now) && now.choices[now.at] === choice) break
    if (i === 19) throw new Error('The terminal did not move to that choice. Open the terminal.')
  }
  await call('pane.send_keys', { pane_id: id, keys: ['enter'] }, socket)
}

/** Show one pane in the terminal of its project. */
export async function focusPane(paneId: string): Promise<void> {
  const { id, socket } = paneRoute(paneId)
  await call('pane.focus', { pane_id: id }, socket)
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
      for (const r of projects) out[r.id] = await withAsks(projectPanes(res?.panes || [], r.path, socket))
    }
  }))
  return out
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

/** Roll a project's panes up into one state, because the dashboard asks one question per
 *  project. Blocked wins over working: blocked is the one that wants you. */
export function rollup(panes: Pane[]): AgentState {
  if (panes.some((p) => p.state === 'blocked')) return 'blocked'
  if (panes.some((p) => p.state === 'working')) return 'working'
  if (panes.length) return 'idle'
  return 'unknown'
}
