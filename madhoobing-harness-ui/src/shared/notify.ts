// Which waits get a notification, and what the notification says. Pure: the host shows it.
import { attentionOf } from './attention.js'
import type { Attention, Project, ProjectState, WaitNote, WaitTarget } from './types.js'

/** One line, with no line break, cut at `max` characters. */
function line(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

/** What the agents of a project work on, in one line. A ticket that the wait names comes
 *  first; without one, the tickets in progress say it. */
export function workLine(state: ProjectState, ticket: string | null): string {
  const named = ticket ? state.tickets.find((t) => t.id === ticket) : undefined
  if (named) return line(`${named.id} ${named.title}`, 90)
  const inProgress = state.tickets.filter((t) => t.status === 'in-progress')
  if (inProgress.length === 1) return line(`${inProgress[0].id} ${inProgress[0].title}`, 90)
  if (inProgress.length > 1) return `${inProgress.length} tickets in progress`
  if (state.next?.item && state.next.title) return line(`Next: ${state.next.item} ${state.next.title}`, 90)
  return 'No ticket in progress'
}

type Row = Attention | (WaitTarget & { kind: 'finished'; pane: string })

/** Each thing of one project that can get a notification: the rows of the attention list,
 *  and each agent that finished. */
function rows(project: Project, state: ProjectState): Row[] {
  const finished = state.panes
    .filter((p) => p.state === 'done')
    .map((p) => ({ id: `${project.id}:finished:${p.id}`, projectId: project.id, kind: 'finished' as const, pane: p.title }))
  return [...attentionOf([project], { [project.id]: state }), ...finished]
}

/** The 3 parts of the notification for one row: the project, the work, the question. */
export function noteOf(project: Project, state: ProjectState, row: Row): WaitNote {
  const target = { id: row.id, projectId: project.id, kind: row.kind, ...('plan' in row && row.plan ? { plan: row.plan } : {}) }
  if (row.kind === 'finished')
    return { ...target, project: project.name, work: workLine(state, null), question: line(`${row.pane || 'An agent'} finished. Nothing waits on you.`, 200) }
  const question = row.kind === 'review' ? 'In review: it waits for your look.' : row.title
  return { ...target, project: project.name, work: workLine(state, row.ticket), question: line(question, 200) }
}

export interface Decision {
  /** The notifications to show now. */
  notes: WaitNote[]
  /** The ids that need no notification from now on: what `seen` must be at the next call. */
  seen: Set<string>
}

/** Decide the notifications for one project after its state changed.
 *
 *  - `seen` is null at the first look at a project: what waits then is not new, so it shows
 *    nothing.
 *  - A row that was seen shows nothing. A row that went away leaves `seen`, so the same
 *    wait at a later time is a new wait.
 *  - `viewing` is the project that the user looks at with the window in front. Its rows
 *    show nothing, now or later: the user is there.
 *  - A ready feature and a finished agent show nothing unless `finished` is on. */
export function decide(input: {
  project: Project
  state: ProjectState
  seen: ReadonlySet<string> | null
  viewing: string | null
  finished: boolean
}): Decision {
  const { project, state, seen, viewing, finished } = input
  const all = rows(project, state)
  const next = new Set(all.map((r) => r.id))
  if (!seen || viewing === project.id) return { notes: [], seen: next }
  const notes = all
    .filter((r) => !seen.has(r.id))
    .filter((r) => finished || (r.kind !== 'ready' && r.kind !== 'finished'))
    .map((r) => noteOf(project, state, r))
  return { notes, seen: next }
}

/** The age of a wait in words: "waiting 2 min". Empty when the start time is not known. */
export function ageText(since: string | undefined, now: number): string {
  const start = since ? Date.parse(since) : NaN
  if (!Number.isFinite(start)) return ''
  const minutes = Math.floor(Math.max(0, now - start) / 60_000)
  if (minutes < 1) return 'waiting less than 1 min'
  if (minutes < 60) return `waiting ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `waiting ${hours} h`
  const days = Math.floor(hours / 24)
  return `waiting ${days} ${days === 1 ? 'day' : 'days'}`
}
