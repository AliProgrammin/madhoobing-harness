// Backup agents.
//
// A session at its usage limit frees its tickets at once: `factory session limited` writes
// .factory/state/limited/<session> and a `## Hand-off` note into each ticket. This puts
// another agent on that work without the user: an idle agent pane of the project gets
// "continue", else the first backup agent of the project's list starts in a new pane, on
// its own account folder, with the prompt "continue". The app only reads .factory.
//
// A limit belongs to an account, not to a pane. The account folder that ran a limited
// session holds its transcript, so that is how the app knows which accounts to skip.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as herdr from './herdr.js'
import * as registry from './registry.js'
import { readTickets } from './factory.js'
import { host } from './host.js'
import type { BackupAgent } from '../shared/types.js'

/** The variable each agent reads its account folder from, and the folder it uses without it. */
const ACCOUNT: Record<BackupAgent['agent'], { env: string; home: string }> = {
  claude: { env: 'CLAUDE_CONFIG_DIR', home: '.claude' },
  codex: { env: 'CODEX_HOME', home: '.codex' },
  opencode: { env: 'XDG_DATA_HOME', home: '.local/share' },
}

const handled = new Set<string>()
const waits = new Map<string, { until: string | null }>()
const timers = new Map<string, NodeJS.Timeout>()
const runs = new Map<string, Promise<void>>()
/** The account of each pane this app started. Any other pane runs its agent's default. */
const started = new Map<string, string>()

function folder(agent: string, account: string): string {
  const a = ACCOUNT[agent as BackupAgent['agent']]
  const dir = account || (a ? path.join('~', a.home) : '')
  return dir && path.resolve(dir.replace(/^~(?=$|\/)/, os.homedir()))
}

function accountOf(agent: string, account = ''): string {
  return `${agent}:${folder(agent, account)}`
}

/** Did this account folder run the session? Claude Code keeps projects/<dir>/<session>.jsonl,
 *  and Codex keeps sessions/<y>/<m>/<d>/rollout-<time>-<session>.jsonl. */
function ran(agent: string, dir: string, session: string): boolean {
  try {
    if (agent === 'claude')
      return readdirSync(path.join(dir, 'projects')).some((d) => existsSync(path.join(dir, 'projects', d, `${session}.jsonl`)))
    if (agent === 'codex')
      return readdirSync(path.join(dir, 'sessions'), { recursive: true }).some((f) => String(f).endsWith(`-${session}.jsonl`))
  } catch {
    /* no such folder: this account never ran it */
  }
  return false
}

/** The limits that still hold: no reset time yet, or a reset in the future. The CLI removes
 *  a file when its session asks for work again. */
function limits(root: string): { session: string; until: string | null }[] {
  const dir = path.join(root, '.factory', 'state', 'limited')
  let files: string[] = []
  try {
    files = readdirSync(dir)
  } catch {
    return []
  }
  return files.flatMap((f) => {
    try {
      const l = JSON.parse(readFileSync(path.join(dir, f), 'utf8'))
      return !l.until || Date.parse(l.until) > Date.now() ? [{ session: String(l.session), until: l.until ?? null }] : []
    } catch {
      return []
    }
  })
}

/** A limited file appeared or changed. Each limit is acted on once. */
export function limitSeen(id: string, root: string, file: string): void {
  try {
    const l = JSON.parse(readFileSync(file, 'utf8'))
    const key = `${root}:${l.session}:${l.at}`
    if (handled.has(key)) return
    handled.add(key)
  } catch {
    return
  }
  void onLimit(id, root)
}

/** One run at a time per project, so two events cannot start two agents for one ticket. */
export function onLimit(id: string, root: string): Promise<void> {
  const run = (runs.get(id) ?? Promise.resolve()).then(() => handOff(id, root)).catch(() => {})
  runs.set(id, run)
  return run
}

async function handOff(id: string, root: string): Promise<void> {
  clearTimeout(timers.get(id))
  timers.delete(id)
  const waited = waits.delete(id)
  if (!(await readTickets(root)).some((t) => t.limited)) {
    if (waited) host().send('project:changed', id)
    return
  }
  const list = await registry.backups(id)
  const held = limits(root)
  const candidates = [{ agent: 'claude', account: '' }, { agent: 'codex', account: '' }, ...list]
  const limited = new Set(candidates.filter((c) => held.some((l) => ran(c.agent, folder(c.agent, c.account), l.session)))
    .map((c) => accountOf(c.agent, c.account)))

  const panes = await herdr.panesFor(root).catch(() => [])
  const idle = panes.find((p) => p.agent && p.state === 'idle' && !limited.has(started.get(p.id) ?? accountOf(p.agent)))
  if (idle) return herdr.sendKeys(idle.id, 'continue')

  const next = list.find((b) => !limited.has(accountOf(b.agent, b.account)))
  if (next) {
    const env = next.account ? { [ACCOUNT[next.agent].env]: folder(next.agent, next.account) } : {}
    const pane = await herdr.newPane(root, path.basename(root), env)
    started.set(pane, accountOf(next.agent, next.account))
    await herdr.startAgent(pane, next.agent)
    return herdr.sendKeys(pane, 'continue')
  }

  // Nothing can take the work before a reset: show the earliest one and try again then.
  const until = held.map((l) => l.until).filter((u): u is string => !!u).sort()[0] ?? null
  waits.set(id, { until })
  if (until) timers.set(id, setTimeout(() => void onLimit(id, root), Date.parse(until) - Date.now() + 1000))
  host().send('project:changed', id)
}

/** What the board shows on a freed ticket while every agent is at its limit. */
export function limitWait(id: string): { until: string | null } | null {
  return waits.get(id) ?? null
}

/** Forget every limit, wait and timer. For tests. */
export function reset(): void {
  for (const t of timers.values()) clearTimeout(t)
  timers.clear()
  waits.clear()
  handled.clear()
  runs.clear()
  started.clear()
}
