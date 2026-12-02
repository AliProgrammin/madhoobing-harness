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
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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
function agentEnv(projectPath: string): Record<string, string> {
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
  const pty = ptySpawn(herdr, ['--session', session.name], {
    name: 'xterm-256color',
    cwd: projectPath,
    cols,
    rows,
    env: agentEnv(projectPath),
  })

  // The session may have been running since before these settings existed, and it read the
  // config once at startup. Telling it again costs one call and is applied live.
  if (scrollSettings().configured) setTimeout(() => reloadSession(session.name), 1500)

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

// ─────────────────────────────────────────── herdr's own settings

/** herdr captures the mouse, so the wheel belongs to it rather than to the terminal around
 *  it, and how far a notch scrolls is its setting to make. Both live in a `[ui]` block that
 *  a fresh install does not have - which is why scrolling in the dock can feel like it does
 *  nothing at all. This is the user's own config file, so the app reads it and offers;
 *  writing it is their call. */
const HERDR_CONFIG = process.env.HARNESS_HERDR_CONFIG || path.join(os.homedir(), '.config', 'herdr', 'config.toml')

/** A test run of the app (`HARNESS_E2E`) does not change the herdr config of the person who
 *  runs it. It writes a config only when the run names one in `HARNESS_HERDR_CONFIG`. */
export function mayWriteHerdrConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  return !env.HARNESS_E2E || !!env.HARNESS_HERDR_CONFIG
}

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
  if (scrollSettings().configured || !mayWriteHerdrConfig()) return scrollSettings()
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

// ─────────────────────────────────────────── herdr's sidebar

/** herdr draws its own list of spaces and agents at the left of the terminal. In the app the
 *  projects column shows the same list, so the app's terminals start with that sidebar
 *  hidden. herdr reads two keys of `[ui]` when a client attaches: `sidebar_start_collapsed`
 *  and `sidebar_collapsed_mode = "hidden"` (zero width). A client that is attached keeps its
 *  sidebar, and the server needs no restart: the next attach reads the file.
 *
 *  The file is the user's own. The app adds only lines that end in this mark, and removes
 *  only those lines. A key that the user set stays as the user set it. */
export const SIDEBAR_MARK = '# set by Harness: the projects column replaces this sidebar'
const SIDEBAR_KEYS: [string, string][] = [
  ['sidebar_start_collapsed', 'true'],
  ['sidebar_collapsed_mode', '"hidden"'],
]

/** The config text with the sidebar lines of the app added (`hide`) or removed. Pure. */
export function sidebarConfig(text: string, hide: boolean): string {
  const lines = text.split('\n').filter((l) => !l.trimEnd().endsWith(SIDEBAR_MARK))
  if (!hide) return lines.join('\n')
  const set = (key: string): boolean => lines.some((l) => new RegExp(`^\\s*(ui\\.)?${key}\\s*=`).test(l))
  const add = SIDEBAR_KEYS.filter(([key]) => !set(key)).map(([key, value]) => `${key} = ${value} ${SIDEBAR_MARK}`)
  if (!add.length) return lines.join('\n')
  const ui = lines.findIndex((l) => /^\s*\[ui\]\s*(#.*)?$/.test(l))
  if (ui >= 0) lines.splice(ui + 1, 0, ...add)
  else {
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop()
    lines.push(...(lines.length ? [''] : []), `[ui] ${SIDEBAR_MARK}`, ...add, '')
  }
  return lines.join('\n')
}

/** herdr's own check of a config file. True when it is valid, or when herdr cannot run the
 *  check. The check reads `<home>/.config/herdr/config.toml`, so the home comes from the path. */
function configValid(file: string): boolean {
  const suffix = path.join('.config', 'herdr', 'config.toml')
  const herdr = herdrPath()
  if (!herdr || !file.endsWith(suffix)) return true
  try {
    execFileSync(herdr, ['config', 'check'], { stdio: 'ignore', timeout: 5_000, env: { ...process.env, HOME: file.slice(0, -suffix.length - 1) } })
    return true
  } catch (err: any) {
    // Exit code 1 is "issues found". Any other failure is not an answer about the file.
    return err?.status !== 1
  }
}

/** Make herdr's config say what the setting says. Writes only when the text changes: first a
 *  copy of the file as it was (`config.toml.harness-backup`), then the new text. When herdr
 *  says the new file is not valid, the copy goes back. Returns whether the file changed. */
export function applySidebar(hide: boolean, file = HERDR_CONFIG): boolean {
  if (file === HERDR_CONFIG && !mayWriteHerdrConfig()) return false
  const existed = existsSync(file)
  if (!existed && !hide) return false
  const before = existed ? readFileSync(file, 'utf8') : ''
  const after = sidebarConfig(before, hide)
  if (after === before) return false
  mkdirSync(path.dirname(file), { recursive: true })
  const backup = `${file}.harness-backup`
  if (existed) copyFileSync(file, backup)
  const temp = `${file}.harness-tmp`
  writeFileSync(temp, after)
  renameSync(temp, file)
  if (configValid(file)) return true
  if (existed) copyFileSync(backup, file)
  else rmSync(file, { force: true })
  return false
}
