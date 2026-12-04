// Waking an agent session that waits at its prompt.
//
// Two things type into a terminal session of a project here:
// - `.factory/state/answered.json` changed: the user sent a plan or the question page. When
//   the one agent session of the project waits at its prompt, the app types one line, one
//   time for each `at` value. Else the project shows a chip, and a click types the line.
// - A click on "Continue" of a session that stopped by an error types `continue`.
//
// herdr says what each pane does (`agent_status`), but it gives no session id. So the app
// cannot tell which pane runs the session that `answered.json` names. It types by itself
// only when the project has exactly one agent pane, and that pane waits at its prompt. It
// never types into a pane that works or that waits on a question of its own, and never into
// a pane of another project: the panes come from the folder of the project.
import { promises as fs } from 'node:fs'
import * as herdr from './herdr.js'
import { host } from './host.js'
import type { AnsweredWait, Pane } from '../shared/types.js'

/** The agent can wake by itself: the review command ends as a background job of its host.
 *  So the app waits this long, then looks again. */
export const GRACE_MS = 15_000
/** An answer older than this is old news: a checkout or a copy wrote the file again. */
const STALE_MS = 30 * 60_000

/** A pane waits at the prompt of its agent. `done` is herdr's word for a turn that ended. */
const atPrompt = (p: Pane): boolean => p.state === 'idle' || p.state === 'done'

/** The agent panes of a project. With `agent` (the host of a session, for example `claude`),
 *  only the panes of that agent, when one has it. */
function agentPanes(panes: Pane[], agent = ''): Pane[] {
  const all = panes.filter((p) => p.agent)
  const name = agent.toLowerCase()
  const same = name ? all.filter((p) => p.agent!.toLowerCase().includes(name) || name.includes(p.agent!.toLowerCase())) : []
  return same.length ? same : all
}

/** What the app does by itself when the user sent a page: type into the one agent pane that
 *  waits at its prompt, do nothing when that agent works (it continued by itself), or ask
 *  the user with a chip in each other case. */
export function decideAnswered(panes: Pane[]): { type: string } | { busy: true } | { ask: true } {
  const agents = agentPanes(panes)
  if (agents.length !== 1) return { ask: true }
  const [only] = agents
  if (atPrompt(only)) return { type: only.id }
  if (only.state === 'working') return { busy: true }
  return { ask: true }
}

/** The pane that a click types into: the one agent pane that waits at its prompt. A click is
 *  the user's own word, so other agent panes that work do not stop it. */
export function pickForClick(panes: Pane[], agent = ''): string {
  const agents = agentPanes(panes, agent)
  if (!agents.length) throw new Error('No agent session of this project is open in the app terminal.')
  const waiting = agents.filter(atPrompt)
  if (waiting.length === 1) return waiting[0].id
  if (!waiting.length) throw new Error('No agent of this project waits at its prompt now.')
  throw new Error('More than one agent of this project waits at its prompt. Open the terminal and tell the agent there.')
}

/** The one line that the app types. No line break: a line break sends the text early. */
export function answeredLine(title: string): string {
  const clean = title.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/"/g, "'").replace(/\s+/g, ' ').trim().slice(0, 120)
  return `The user sent the page "${clean || 'the page'}". Read the answers and continue.`
}

interface Answered extends AnsweredWait {
  file: string
  session: string
}

function parse(raw: string): Answered | null {
  try {
    const a = JSON.parse(raw)
    if (typeof a?.at !== 'string' || !Number.isFinite(Date.parse(a.at))) return null
    return {
      at: a.at,
      kind: a.kind === 'questions' ? 'questions' : 'plan',
      title: typeof a.title === 'string' ? a.title : '',
      file: typeof a.file === 'string' ? a.file : '',
      session: typeof a.session === 'string' ? a.session : '',
    }
  } catch {
    return null
  }
}

/** The last `at` that the app acted on, for each project. */
const handled = new Map<string, string>()
/** The answer that waits for a click, for each project. */
const waits = new Map<string, AnsweredWait>()

/** `.factory/state/answered.json` was written. Act one time for each `at` value. */
export async function answeredSeen(id: string, root: string, file: string, graceMs = GRACE_MS): Promise<void> {
  let answered: Answered | null = null
  try {
    answered = parse(await fs.readFile(file, 'utf8'))
  } catch {
    return
  }
  if (!answered || handled.get(id) === answered.at) return
  // Marked before any wait, so a second event for the same write does nothing.
  handled.set(id, answered.at)
  waits.delete(id)
  if (Date.now() - Date.parse(answered.at) > STALE_MS) return
  if (graceMs > 0) await new Promise((r) => setTimeout(r, graceMs))
  if (handled.get(id) !== answered.at) return
  const panes = await herdr.panesFor(root).catch(() => [] as Pane[])
  const choice = decideAnswered(panes)
  if ('busy' in choice) return
  if ('type' in choice) {
    try {
      await herdr.sendKeys(choice.type, answeredLine(answered.title))
      return
    } catch {
      /* the pane went away: ask the user */
    }
  }
  waits.set(id, { at: answered.at, kind: answered.kind, title: answered.title })
  host().send('project:changed', id)
}

/** The answer that waits for a click, or null. */
export function answeredWait(id: string): AnsweredWait | null {
  const w = waits.get(id)
  if (w && Date.now() - Date.parse(w.at) > STALE_MS) waits.delete(id)
  return waits.get(id) ?? null
}

/** "Tell the agent": type the line into the agent pane that waits at its prompt. */
export async function tellAgent(id: string, root: string): Promise<void> {
  const w = waits.get(id)
  if (!w) throw new Error('No answer waits for the agent now.')
  const pane = pickForClick(await herdr.panesFor(root))
  await herdr.sendKeys(pane, answeredLine(w.title))
  waits.delete(id)
}

/** "Continue" on a session that stopped by an error: type `continue` into its agent pane. */
export async function continueAgent(root: string, agent = ''): Promise<void> {
  await herdr.sendKeys(pickForClick(await herdr.panesFor(root), agent), 'continue')
}

/** A project left the app, or a test starts clean. */
export function forget(id?: string): void {
  if (id === undefined) {
    handled.clear()
    waits.clear()
    return
  }
  handled.delete(id)
  waits.delete(id)
}
