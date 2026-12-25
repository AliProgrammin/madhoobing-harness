// Which waits get a notification, and what the notification says. Pure: the host shows it.
import type { Project, ProjectState, WaitNote } from './types.js'

/** One line, with no line break, cut at `max` characters. */
function line(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

/** The part of a long text that asks: from the first sentence that ends with "?" on. A short
 *  text, and a text with no question, stay whole. */
export function askOf(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const sentences = flat.match(/[^.?!]+[.?!]+(?=\s|$)|[^.?!]+$/g) ?? [flat]
  const at = sentences.findIndex((s) => s.trim().endsWith('?'))
  return line(at < 0 ? flat : sentences.slice(at).join(' '), max)
}

/** The most topics that the banner of a question page lists. */
const TOPICS = 4

/** The body of the banner of a question page: one line for each topic, at most 4 lines, then
 *  "and N more". */
export function topicLines(topics: string[]): string {
  const shown = topics.slice(0, TOPICS).map((t) => `- ${line(t, 60)}`)
  return [...shown, ...(topics.length > TOPICS ? [`and ${topics.length - TOPICS} more`] : [])].join('\n')
}

/** Each thing of one project that can get a notification, as its notification: an agent that waits
 *  in a terminal, a review page, the question page when the agents have no more work, and each agent
 *  that finished. The start time is in the id, so one wait gives one notification, and the same page
 *  at a later time gives a new one. */
export function notesOf(project: Project, state: ProjectState): WaitNote[] {
  const note = (id: string, kind: WaitNote['kind'], need: string, question: string): WaitNote => ({ id: `${project.id}:${id}`, projectId: project.id, kind, project: `${project.name}: ${need}`, question })
  const { asks, readyAt } = state.questions
  const pane = state.panes.find((p) => p.state === 'blocked')
  return [
    ...(pane ? [note('blocked', 'blocked', 'an agent stopped and waits for you', askOf(pane.ask?.question || pane.message || 'An agent is waiting on an answer', 200))] : []),
    ...(state.review ? [note(`plan:${state.review.startedAt ?? ''}`, 'plan', 'a plan is ready for your review', line(state.review.title, 200))] : []),
    ...(readyAt !== null ? [note(`questions:${readyAt}`, 'question', `${asks.length} ${asks.length === 1 ? 'question waits' : 'questions wait'} for you`, topicLines(asks.map((a) => a.head)))] : []),
    ...state.panes.filter((p) => p.state === 'done').map((p) => note(`finished:${p.id}`, 'finished', 'an agent finished', `${line(p.title, 160) || 'An agent'} finished. Nothing waits on you.`)),
  ]
}

/** More than one new wait of one project at the same time becomes one notification: a list
 *  of the topics. A click opens the first one. The banner of the question page already lists
 *  its topics, so it stays apart. */
export function bundle(project: Project, notes: WaitNote[]): WaitNote[] {
  const page = notes.filter((n) => n.kind === 'question')
  const rest = notes.filter((n) => n.kind !== 'question')
  if (rest.length < 2) return [...rest, ...page]
  const topics = rest.map((n) => `- ${line(n.question.split('\n')[0], 60)}`)
  return [{ ...rest[0], project: `${project.name}: ${rest.length} things wait for you`, question: topics.join('\n') }, ...page]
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
 *  - A wait that was seen shows nothing. A wait that went away leaves `seen`, so the same
 *    wait at a later time is a new wait.
 *  - `viewing` is the project that the user looks at with the window in front. Its waits
 *    show nothing, now or later: the user is there.
 *  - A finished agent shows nothing unless `finished` is on. */
export function decide(input: {
  project: Project
  state: ProjectState
  seen: ReadonlySet<string> | null
  viewing: string | null
  finished: boolean
}): Decision {
  const { project, state, seen, viewing, finished } = input
  const all = notesOf(project, state)
  const next = new Set(all.map((n) => n.id))
  if (!seen || viewing === project.id) return { notes: [], seen: next }
  return { notes: all.filter((n) => !seen.has(n.id) && (finished || n.kind !== 'finished')), seen: next }
}
