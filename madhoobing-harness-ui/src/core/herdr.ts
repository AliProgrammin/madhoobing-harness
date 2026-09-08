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
import { existsSync, realpathSync } from 'node:fs'
import type { AgentState, Pane } from '../shared/types.js'

const SOCKET =
  process.env.HERDR_SOCKET_PATH || path.join(os.homedir(), '.config', 'herdr', 'herdr.sock')

/** Each project runs its own herdr session, so its state lives on that session's socket.
 *  The default socket is the fallback for anything not opened through the app. */
export function socketFor(projectName?: string): string {
  if (!projectName) return SOCKET
  const slug = projectName.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40) || 'project'
  const own = path.join(os.homedir(), '.config', 'herdr', 'sessions', slug, 'herdr.sock')
  return existsSync(own) ? own : SOCKET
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

let seq = 0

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

/** macOS hands out /var paths that are really /private/var, and herdr reports the resolved
 *  one. Comparing the two as strings silently matches nothing. */
function real(p: string): string {
  try {
    return realpathSync(p)
  } catch {
    return path.resolve(p)
  }
}

/** A pane belongs to a project when it is working inside it. Matching on the directory
 *  rather than a label means a pane counts the moment someone cds into the project,
 *  however the workspace happens to be named. */
export async function panesFor(projectPath: string, projectName?: string): Promise<Pane[]> {
  const res = await call('pane.list', {}, socketFor(projectName))
  const panes: any[] = res?.panes || []
  const root = real(projectPath)
  return panes
    .filter((p) => {
      const cwd = real(String(p.foreground_cwd || p.cwd || ''))
      return cwd === root || cwd.startsWith(root + path.sep)
    })
    .map((p) => ({
      id: String(p.pane_id),
      title: String(p.agent || p.terminal_title_stripped || 'shell').slice(0, 18),
      state: toState(p.agent_status),
      agent: p.agent ? String(p.agent) : null,
      message: p.terminal_title_stripped ? String(p.terminal_title_stripped) : null,
    }))
}

/** Every project's panes from a single pane.list, so polling costs one call however many
 *  projects are open. */
export async function panesByProject(
  roots: { id: string; path: string; name: string }[],
): Promise<Record<string, Pane[]>> {
  const out: Record<string, Pane[]> = {}
  for (const r of roots) {
    // Each project answers on its own session socket, so ask each in turn rather than
    // assuming one server holds them all.
    const res = await call('pane.list', {}, socketFor(r.name)).catch(() => null)
    const panes: any[] = res?.panes || []
    const root = real(r.path)
    out[r.id] = panes
      .filter((p) => {
        const cwd = real(String(p.foreground_cwd || p.cwd || ''))
        return cwd === root || cwd.startsWith(root + path.sep)
      })
      .map((p) => ({
        id: String(p.pane_id),
        title: String(p.agent || p.terminal_title_stripped || 'shell').slice(0, 18),
        state: toState(p.agent_status),
        agent: p.agent ? String(p.agent) : null,
        message: p.terminal_title_stripped ? String(p.terminal_title_stripped) : null,
      }))
  }
  return out
}

/** What the dock renders. `recent` is the wrapped scrollback and gives the most history,
 *  but a pane that has not scrolled yet has none - so a fresh pane reads empty there and
 *  fills in from what is actually on screen. */
export async function readPane(paneId: string, lines = 160): Promise<string> {
  const scrollback = await call('pane.read', { pane_id: paneId, source: 'recent', lines })
  const text = String(scrollback?.read?.text ?? '')
  if (text.trim()) return text
  const visible = await call('pane.read', { pane_id: paneId, source: 'visible', lines })
  return String(visible?.read?.text ?? '')
}

/** Type into a pane. Text and keystrokes are separate calls in herdr: send_text puts the
 *  characters in, send_keys presses a key by name, and its `keys` is a list. Sending the
 *  text as a key name is what a shell would receive as nothing at all. */
export async function sendKeys(paneId: string, text: string): Promise<void> {
  await call('pane.send_text', { pane_id: paneId, text })
  await call('pane.send_keys', { pane_id: paneId, keys: ['enter'] })
}

/** The workspace a project's panes live in, if it has one. */
async function workspaceOf(projectPath: string, socket = SOCKET): Promise<string> {
  const root = real(projectPath)
  const res = await call('pane.list', {}, socket)
  const hit = (res?.panes || []).find((p: any) => {
    const cwd = real(String(p.cwd || p.foreground_cwd || ''))
    return cwd === root || cwd.startsWith(root + path.sep)
  })
  return hit ? String(hit.workspace_id) : ''
}

/** One workspace per project. Creating one also gives it a first pane in the project
 *  directory, so this returns a workspace you can immediately talk to. */
export async function ensureWorkspace(projectPath: string, label: string, socket = SOCKET, focus = false): Promise<string> {
  const found = await workspaceOf(projectPath, socket)
  if (found) {
    if (focus) await call('workspace.focus', { workspace_id: found }, socket)
    return found
  }
  const made = await call('workspace.create', { cwd: projectPath, label, env: AGENT_ENV, focus }, socket)
  return String(made?.workspace?.workspace_id ?? '')
}

/** Put an agent in a pane. herdr knows how to launch the supported ones, so the app
 *  never hardcodes a command line. */
export async function startAgent(paneId: string, kind = 'claude'): Promise<void> {
  await call('agent.start', { pane_id: paneId, name: kind, kind })
}

/** A pane in the project's workspace, in the project directory. The first one comes free
 *  with the workspace; after that each is a new tab. */
export async function newPane(projectPath: string, label: string): Promise<string> {
  const found = await workspaceOf(projectPath)
  if (!found) {
    const made = await call('workspace.create', { cwd: projectPath, label, env: AGENT_ENV })
    return String(made?.root_pane?.pane_id ?? '')
  }
  const res = await call('tab.create', { workspace_id: found, cwd: projectPath, env: AGENT_ENV })
  return String(res?.root_pane?.pane_id ?? '')
}

/** Roll a project's panes up into one state, because the dashboard asks one question per
 *  project. Blocked wins over working: blocked is the one that wants you. */
export function rollup(panes: Pane[]): AgentState {
  if (panes.some((p) => p.state === 'blocked')) return 'blocked'
  if (panes.some((p) => p.state === 'working')) return 'working'
  if (panes.length) return 'idle'
  return 'unknown'
}
