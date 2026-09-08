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
import os from 'node:os'
import path from 'node:path'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { host } from './host.js'
import { ensureWorkspace } from './herdr.js'

export interface Terminal {
  projectId: string
  pty: IPty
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
  // Automation can disable colors for its logs. This is an interactive terminal.
  delete clean.NO_COLOR
  return { ...clean, TERM: 'xterm-256color', ...AGENT_ENV }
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

/** One herdr session per project, named after it. Kept to characters herdr and the
 *  filesystem both accept. */
export function sessionName(project: string): string {
  return project.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40) || 'project'
}

export function sessionSocket(project: string): string {
  return path.join(os.homedir(), '.config', 'herdr', 'sessions', sessionName(project), 'herdr.sock')
}

/** A pty outlives the page that was showing it: closing the app tears the window down
 *  while herdr is still writing. The host's `send` is what checks there is still a page. */
function send(projectId: string, data: string): void {
  host().send('terminal:data', { projectId, data })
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

  const pty = ptySpawn(herdr, ['--session', sessionName(projectName)], {
    name: 'xterm-256color',
    cwd: projectPath,
    cols,
    rows,
    env: agentEnv(),
  })

  // The session may have been running since before these settings existed, and it read the
  // config once at startup. Telling it again costs one call and is applied live.
  if (scrollSettings().configured) setTimeout(() => reloadSession(sessionName(projectName)), 1500)

  const terminal: Terminal = { projectId, pty }
  terminals.set(projectId, terminal)

  pty.onData((data) => {
    if (terminals.get(projectId) === terminal) send(projectId, data)
  })
  pty.onExit(({ exitCode }) => {
    // A replaced client exits after its successor is already in the map; only the client
    // still on record gets to clean up or announce anything.
    if (terminals.get(projectId) !== terminal) return
    terminals.delete(projectId)
    send(projectId, `\r\n\x1b[38;5;244m[herdr detached, exit ${exitCode}]\x1b[0m\r\n`)
  })

  // A restored session can be focused on a home workspace. The client's cwd does
  // not move that workspace, so bind the dock to this project's own server explicitly.
  const socket = sessionSocket(projectName)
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

// ─────────────────────────────────────────── herdr's own settings

/** herdr captures the mouse, so the wheel belongs to it rather than to the terminal around
 *  it, and how far a notch scrolls is its setting to make. Both live in a `[ui]` block that
 *  a fresh install does not have - which is why scrolling in the dock can feel like it does
 *  nothing at all. This is the user's own config file, so the app reads it and offers;
 *  writing it is their call. */
const HERDR_CONFIG = path.join(os.homedir(), '.config', 'herdr', 'config.toml')

const UI_BLOCK = `
[ui]
mouse_capture = true
mouse_scroll_lines = 3
redraw_on_focus_gained = true
`

/** Each project runs its own herdr server, and each reads the config once at startup. A
 *  plain `herdr server reload-config` only reaches the default session, so the projects
 *  that are actually open - the ones the setting was written for - would keep the old
 *  settings until they were stopped, which would take their agents with them. Reloading is
 *  applied live, so every running session gets told. */
function reloadSession(name: string): void {
  try {
    execFileSync('herdr', [...(name ? ['--session', name] : []), 'server', 'reload-config'], {
      stdio: 'ignore',
      timeout: 5_000,
    })
  } catch {
    /* that session is not running */
  }
}

function reloadEverySession(): void {
  const dir = path.join(os.homedir(), '.config', 'herdr', 'sessions')
  for (const name of ['', ...(existsSync(dir) ? readdirSync(dir) : [])]) reloadSession(name)
}

export function scrollSettings(): { path: string; configured: boolean } {
  let text = ''
  try {
    text = readFileSync(HERDR_CONFIG, 'utf8')
  } catch {
    /* no config yet, which is the common case */
  }
  return { path: HERDR_CONFIG, configured: /^\s*\[ui\]/m.test(text) }
}

/** Append the block rather than rewriting the file: every other setting they have stays
 *  exactly as they wrote it. */
export function configureScrolling(): { path: string; configured: boolean } {
  if (scrollSettings().configured) return scrollSettings()
  let existing = ''
  try {
    existing = readFileSync(HERDR_CONFIG, 'utf8')
  } catch {
    /* writing it for the first time */
  }
  mkdirSync(path.dirname(HERDR_CONFIG), { recursive: true })
  writeFileSync(HERDR_CONFIG, `${existing.replace(/\n*$/, '')}\n${UI_BLOCK}`)
  reloadEverySession()
  return scrollSettings()
}
