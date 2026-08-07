// herdr client.
//
// herdr owns the agents: a background server whose terminals outlive this app, the
// machine sleeping, and the network dropping. We are a reader of that runtime, never
// its owner - which is exactly why switching projects here cannot kill anything.
//
// Transport is newline-delimited JSON over a unix socket. No dependency.
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { existsSync } from 'node:fs'
import type { AgentState, Pane } from '../shared/types.js'

const SOCKET =
  process.env.HERDR_SOCKET_PATH || path.join(os.homedir(), '.config', 'herdr', 'herdr.sock')

export function socketPath(): string {
  return SOCKET
}

export function installed(): boolean {
  return existsSync(SOCKET)
}

let seq = 0

/** One request, one connection. herdr answers in single-digit milliseconds and a pooled
 *  socket would only add a reconnect path to get wrong. */
function call(method: string, params: Record<string, unknown> = {}, timeout = 4000): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!existsSync(SOCKET)) return reject(new Error('herdr is not running'))
    const id = `ui_${++seq}`
    const sock = net.createConnection(SOCKET)
    let buf = ''
    const done = (err: Error | null, value?: any) => {
      sock.destroy()
      clearTimeout(timer)
      err ? reject(err) : resolve(value)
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
  return s === 'working' || s === 'blocked' || s === 'idle' || s === 'done' ? (s as AgentState) : 'unknown'
}

/** A project is a herdr WORKSPACE. One server, one workspace per project - so opening a
 *  project focuses a workspace and touches no process. */
export async function panesFor(projectName: string): Promise<Pane[]> {
  const wsRes = await call('workspace.list')
  const workspaces: any[] = wsRes?.workspaces || wsRes?.items || []
  const ws = workspaces.find(
    (w) => w?.name === projectName || w?.title === projectName || w?.id === projectName,
  )
  if (!ws) return []

  const paneRes = await call('pane.list', { workspace_id: ws.id ?? ws.name })
  const panes: any[] = paneRes?.panes || paneRes?.items || []
  return panes.map((p, i) => ({
    id: String(p.id ?? p.pane_id ?? `p${i}`),
    title: String(p.title ?? p.command ?? p.agent ?? `pane ${i + 1}`),
    state: toState(p.agent_state ?? p.state ?? p.status),
    agent: p.agent ? String(p.agent) : null,
    message: p.message ? String(p.message) : null,
  }))
}

/** The visible lines of a pane, which is what the dock renders. */
export async function readPane(paneId: string, lines = 200): Promise<string> {
  const res = await call('pane.read', { pane_id: paneId, source: 'recent', lines })
  const out = res?.output ?? res?.lines ?? res?.text ?? ''
  return Array.isArray(out) ? out.join('\n') : String(out)
}

export async function sendKeys(paneId: string, text: string): Promise<void> {
  await call('pane.send_keys', { pane_id: paneId, keys: text })
}

export async function createWorkspace(name: string, cwd: string): Promise<void> {
  await call('workspace.create', { name, cwd })
}

/** Roll the whole harness view up into one state per project, so the dashboard can ask
 *  a single question. Blocked wins over working, because blocked is the one that wants you. */
export function rollup(panes: Pane[]): AgentState {
  if (panes.some((p) => p.state === 'blocked')) return 'blocked'
  if (panes.some((p) => p.state === 'working')) return 'working'
  if (panes.length) return 'idle'
  return 'unknown'
}
