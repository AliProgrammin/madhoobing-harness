// A real terminal per project.
//
// The dock used to poll herdr for text and post lines back. That reads fine and cannot
// answer anything: an agent asking "1. Yes, I trust this folder" wants arrow keys and a
// return, not a line of text. So the dock is a genuine PTY now, and what runs inside it
// is herdr.
//
// Each project gets its own herdr SESSION, identified by its folder. herdr keeps that
// session's server alive on its own, so closing this window, or the whole app, leaves
// every agent running - and reopening attaches to exactly what was there.
import { spawn as ptySpawn, type IPty } from 'node-pty'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { existsSync, promises as fs } from 'node:fs'
import { host } from './host.js'
import { ensureWorkspace, projectSession } from './herdr.js'
import { openerEnv } from './opener.js'
export { sessionName, sessionSocket } from './session-identity.js'

export interface Terminal {
  projectId: string
  pty: IPty
}

const terminals = new Map<string, Terminal>()

/** What an agent running inside this app should know about its surroundings: that it runs
 *  in the app. Its pages reach the app's browser through the `open` of opener.ts. */
const AGENT_ENV: Record<string, string> = {
  HARNESS_UI: '1',
}
/** An agent in the dock is its own session, not a continuation of whatever launched this
 *  app. Start the app from a Claude Code session and its `CLAUDE_CODE_*` variables reach
 *  every pane, where `CLAUDE_CODE_CHILD_SESSION` switches transcript saving off - so the
 *  one session you would most want to read afterwards is the one that keeps no record.
 *  The app's own environment is nobody else's business either way. */
export function agentEnv(projectPath: string): Record<string, string> {
  const clean: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env))
    if (v !== undefined && !k.startsWith('CLAUDE_')) clean[k] = v
  // Automation can disable colors for its logs. This is an interactive terminal.
  delete clean.NO_COLOR
  // The session server started from here hands these on to every pane it opens.
  return { ...clean, TERM: 'xterm-256color', ...AGENT_ENV, ...openerEnv(projectPath, clean.PATH) }
}

/** herdr's own binary, wherever it was installed. `which` is the honest answer: the app
 *  should say it is missing rather than fail with a spawn error nobody can read. */
export function herdrPath(): string | null {
  for (const p of ['/opt/homebrew/bin/herdr', '/usr/local/bin/herdr', `${os.homedir()}/.local/bin/herdr`])
    if (existsSync(p)) return p
  try {
    const found = execFileSync('which', ['herdr'], { encoding: 'utf8' }).trim()
    return found || null
  } catch {
    return null
  }
}

export function installed(): boolean {
  return herdrPath() !== null
}

/** A pty outlives the page that was showing it: closing the app tears the window down
 *  while herdr is still writing. The host's `send` is what checks there is still a page. */
function send(projectId: string, data: string): void {
  host().send('terminal:data', { projectId, data })
}

/** The settings of herdr for a terminal of the app: those of the user, without herdr's own list of
 *  projects and agents, because the app shows both, and with one layout for each width. */
const PLAIN = ['sidebar_start_collapsed = true', 'sidebar_collapsed_mode = "hidden"', 'mobile_width_threshold = 1']

export function plainConfig(own: string): string {
  const keys = PLAIN.map((l) => l.split(' ')[0])
  const kept = own.split('\n').filter((l) => !keys.some((k) => new RegExp(`^\\s*${k}\\s*=`).test(l)))
  const ui = kept.findIndex((l) => /^\s*\[ui\]\s*(#.*)?$/.test(l))
  if (ui < 0) return [...kept, '[ui]', ...PLAIN, ''].join('\n')
  return [...kept.slice(0, ui + 1), ...PLAIN, ...kept.slice(ui + 1)].join('\n')
}

async function herdrConfig(): Promise<string> {
  const own = process.env.HERDR_CONFIG_PATH || path.join(os.homedir(), '.config/herdr/config.toml')
  const file = path.join(host().userData, 'herdr.toml')
  await fs.writeFile(file, plainConfig(await fs.readFile(own, 'utf8').catch(() => '')))
  return file
}

/** Attach to a project's terminal. Always a fresh herdr client.
 *
 *  A reused client looks cheaper, but the xterm in the window is new every time the dock
 *  opens, and only an attach makes herdr send its terminal setup - alternate screen,
 *  bracketed paste, and above all mouse tracking. An xterm that never heard mouse
 *  tracking is on falls back to turning the wheel into arrow keys, which is how
 *  scrolling in a reopened dock ended up typing into the agent. The client is only a
 *  view: agents live in the session server, which this never touches. */
export async function open(
  projectId: string,
  projectPath: string,
  projectName: string,
  cols = 100,
  rows = 30,
): Promise<{ herdr: boolean }> {
  const existing = terminals.get(projectId)
  if (existing) {
    terminals.delete(projectId)
    existing.pty.kill()
  }

  const herdr = herdrPath()
  if (!herdr) return { herdr: false }

  const session = await projectSession(projectPath, projectName)
  const config = await herdrConfig()
  const pty = ptySpawn(herdr, ['--session', session.name], {
    name: 'xterm-256color',
    cwd: projectPath,
    cols,
    rows,
    env: { ...agentEnv(projectPath), HERDR_CONFIG_PATH: config },
  })

  const terminal: Terminal = { projectId, pty }
  terminals.set(projectId, terminal)

  pty.onData((data) => {
    if (terminals.get(projectId) === terminal) send(projectId, data)
  })
  pty.onExit(() => {
    // A replaced client exits after its successor is already in the map; only the client
    // still on record gets to clean up or announce anything.
    if (terminals.get(projectId) !== terminal) return
    terminals.delete(projectId)
    send(projectId, `\r\n\x1b[38;5;244mThe terminal closed. Open the Terminal again to go on.\x1b[0m\r\n`)
  })

  // A restored session can be focused on a home workspace. The client's cwd does
  // not move that workspace, so bind the dock to this project's own server explicitly.
  const socket = session.socket
  for (let i = 0; i < 50 && !existsSync(socket); i++)
    await new Promise((resolve) => setTimeout(resolve, 100))
  if (terminals.get(projectId) === terminal)
    await ensureWorkspace(projectPath, projectName, socket, true)

  return { herdr: true }
}

export function write(projectId: string, data: string): void {
  terminals.get(projectId)?.pty.write(data)
}

export function resize(projectId: string, cols: number, rows: number): void {
  try {
    terminals.get(projectId)?.pty.resize(cols, rows)
  } catch {
    /* a terminal that just exited cannot be resized */
  }
}

/** Detach this window from a project's terminal without stopping anything: the herdr
 *  server keeps the agents, which is the whole reason it owns them. */
export function detach(projectId: string): void {
  const t = terminals.get(projectId)
  if (!t) return
  terminals.delete(projectId)
  t.pty.kill()
}

export function detachAll(): void {
  for (const id of [...terminals.keys()]) detach(id)
}
