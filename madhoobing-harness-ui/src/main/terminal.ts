// A real terminal per project.
//
// The dock used to poll herdr for text and post lines back. That reads fine and cannot
// answer anything: an agent asking "1. Yes, I trust this folder" wants arrow keys and a
// return, not a line of text. So the dock is a genuine PTY now, and what runs inside it
// is herdr.
//
// Each project gets its own herdr SESSION, named after the project. herdr keeps that
// session's server alive on its own, so closing this window, or the whole app, leaves
// every agent running - and reopening attaches to exactly what was there.
import { spawn as ptySpawn, type IPty } from 'node-pty'
import { execFileSync } from 'node:child_process'
import type { BrowserWindow } from 'electron'
import os from 'node:os'
import path from 'node:path'
import { existsSync } from 'node:fs'

export interface Terminal {
  projectId: string
  pty: IPty
  buffer: string
}

const terminals = new Map<string, Terminal>()

/** What an agent running inside this app should know about its surroundings.
 *
 * Lavish launches the system browser when it opens a session. That is right in a bare
 * terminal and wrong here, where the app has a browser of its own and lists every open
 * session. Telling Lavish to skip the launch is the app adapting to the harness: the
 * harness ships unchanged, and an agent in any other terminal still gets its browser.
 */
const AGENT_ENV: Record<string, string> = {
  LAVISH_AXI_NO_OPEN: '1',
  HARNESS_UI: '1',
}
/** An agent in the dock is its own session, not a continuation of whatever launched this
 *  app. Start the app from a Claude Code session and its `CLAUDE_CODE_*` variables reach
 *  every pane, where `CLAUDE_CODE_CHILD_SESSION` switches transcript saving off - so the
 *  one session you would most want to read afterwards is the one that keeps no record.
 *  The app's own environment is nobody else's business either way. */
function agentEnv(): Record<string, string> {
  const clean: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env))
    if (v !== undefined && !k.startsWith('CLAUDE_')) clean[k] = v
  return { ...clean, TERM: 'xterm-256color', ...AGENT_ENV }
}

/** Enough scrollback that reattaching shows context, bounded so a chatty agent cannot
 *  grow the main process without limit. */
const KEEP = 200_000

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

/** One herdr session per project, named after it. Kept to characters herdr and the
 *  filesystem both accept. */
export function sessionName(project: string): string {
  return project.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40) || 'project'
}

export function sessionSocket(project: string): string {
  return path.join(os.homedir(), '.config', 'herdr', 'sessions', sessionName(project), 'herdr.sock')
}

/** A pty outlives the window that was showing it: closing the app tears the window down
 *  while herdr is still writing, and sending to a destroyed webContents throws out of an
 *  event handler nobody can catch. Checking first is the whole fix. */
function send(win: BrowserWindow | null, projectId: string, data: string): void {
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
  win.webContents.send('terminal:data', { projectId, data })
}

/** Attach to a project's terminal, starting it if this is the first time. Returns the
 *  scrollback so a reattaching window is not blank. */
export function open(
  win: BrowserWindow | null,
  projectId: string,
  projectPath: string,
  projectName: string,
  cols = 100,
  rows = 30,
): { buffer: string; herdr: boolean } {
  const existing = terminals.get(projectId)
  if (existing) {
    existing.pty.resize(cols, rows)
    return { buffer: existing.buffer, herdr: true }
  }

  const herdr = herdrPath()
  if (!herdr) return { buffer: '', herdr: false }

  const pty = ptySpawn(herdr, ['--session', sessionName(projectName)], {
    name: 'xterm-256color',
    cwd: projectPath,
    cols,
    rows,
    env: agentEnv(),
  })

  const terminal: Terminal = { projectId, pty, buffer: '' }
  terminals.set(projectId, terminal)

  pty.onData((data) => {
    terminal.buffer = (terminal.buffer + data).slice(-KEEP)
    send(win, projectId, data)
  })
  pty.onExit(({ exitCode }) => {
    terminals.delete(projectId)
    if (!win || win.isDestroyed()) return
    send(win, projectId, `\r\n\x1b[38;5;244m[herdr detached, exit ${exitCode}]\x1b[0m\r\n`)
  })

  return { buffer: '', herdr: true }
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
