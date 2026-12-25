// The terminal of each chat: a login shell in the folder of the chat, in a real pty.
//
// The Terminal panel of the new workspace shows it for the chat on the screen. The shell
// lives here in the main process, keyed by chat, so a project switch, a closed panel or a
// reload of the page does not stop it. The last output is kept, so a page that opens the
// terminal again sees what it showed. The shells stop when the app quits. The herdr terminal
// of the project (terminal.ts) stays as it is: the panel offers both.
import { spawn as ptySpawn, type IPty } from 'node-pty'
import { host } from './host.js'
import { agentEnv } from './terminal.js'

interface Shell {
  pty: IPty
  cwd: string
  /** The last output, for a page that attaches again. */
  backlog: string
}

/** The output a page gets again when it attaches, in characters. */
const BACKLOG = 200_000

const shells = new Map<string, Shell>()

function shellPath(): string {
  return process.env.SHELL || '/bin/zsh'
}

/** Attach to the terminal of a chat, and start it when it does not run. The answer holds the
 *  output so far, which the page writes first. */
export function open(key: string, cwd: string, cols = 100, rows = 30): { backlog: string; cwd: string } {
  const now = shells.get(key)
  if (now) {
    resize(key, cols, rows)
    return { backlog: now.backlog, cwd: now.cwd }
  }
  const pty = ptySpawn(shellPath(), ['-l'], { name: 'xterm-256color', cwd, cols, rows, env: agentEnv(cwd) })
  const shell: Shell = { pty, cwd, backlog: '' }
  shells.set(key, shell)
  pty.onData((data) => {
    if (shells.get(key) !== shell) return
    shell.backlog = (shell.backlog + data).slice(-BACKLOG)
    host().send('chatterm:data', { key, data })
  })
  pty.onExit(({ exitCode }) => {
    if (shells.get(key) !== shell) return
    shells.delete(key)
    host().send('chatterm:data', { key, data: `\r\n\x1b[38;5;244m[The shell ended, exit ${exitCode}.]\x1b[0m\r\n`, ended: true })
  })
  return { backlog: '', cwd }
}

export function write(key: string, data: string): boolean {
  shells.get(key)?.pty.write(String(data ?? ''))
  return true
}

export function resize(key: string, cols: number, rows: number): boolean {
  if (!(cols > 0 && rows > 0)) return false
  try {
    shells.get(key)?.pty.resize(Math.floor(cols), Math.floor(rows))
  } catch {
    /* a shell that just ended cannot be resized */
  }
  return true
}

/** True while the shell of a chat runs. */
export function running(key: string): boolean {
  return shells.has(key)
}

/** Stop every shell. The app calls this when it quits. */
export function stopAll(): void {
  for (const [key, shell] of [...shells]) {
    shells.delete(key)
    try {
      shell.pty.kill()
    } catch {
      /* it ended already */
    }
  }
}
