// Which waits get a notification, and what the notification says. Pure: the host shows it.
import { attentionOf } from './attention.js'
import type { Attention, Project, ProjectState, WaitNote, WaitTarget } from './types.js'

/** One line, with no line break, cut at `max` characters. */
function line(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

/** The topic of a wait in plain words: the title of the ticket that the wait names, with no
 *  ticket id. Empty when the wait names no ticket: a count of tickets tells the user nothing. */
export function workLine(state: ProjectState, ticket: string | null): string {
  const named = ticket ? state.tickets.find((t) => t.id === ticket) : undefined
  return named ? line(named.title, 70) : ''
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

/** What the project needs from the user, for the bold first line. */
const NEED: Record<Row['kind'], string> = {
  question: 'needs your answer',
  blocked: 'an agent stopped and waits for you',
  plan: 'a plan is ready for your review',
  review: 'work is ready for your look',
  ready: 'a feature is ready to try',
  finished: 'an agent finished',
  stalled: 'an agent stopped by an error',
}

type Row =
  | Attention
  | (WaitTarget & { kind: 'finished'; pane: string })
  | (WaitTarget & { kind: 'stalled'; minutes: number; ticket: string | null })

/** The most topics that the banner of a question page lists. */
const TOPICS = 4

/** The body of the banner of a question page: one line for each topic, cut to 60
 *  characters, at most 4 lines, then "and N more". */
export function topicLines(topics: string[]): string {
  const shown = topics.slice(0, TOPICS).map((t) => `- ${line(t, 60)}`)
  return [...shown, ...(topics.length > TOPICS ? [`and ${topics.length - TOPICS} more`] : [])].join('\n')
}

/** Each thing of one project that can get a notification: the rows of the attention list
 *  apart from the questions, each agent that finished, each session that stopped by an
 *  error, and the question page when it becomes ready. A single recorded question gets no
 *  notification. The ready time is in the id, so the same ready state gives one
 *  notification, and a later ready state gives a new one. The same is true of the last sign
 *  of life of a stopped session. */
function rows(project: Project, state: ProjectState): Row[] {
  const finished = state.panes
    .filter((p) => p.state === 'done')
    .map((p) => ({ id: `${project.id}:finished:${p.id}`, projectId: project.id, kind: 'finished' as const, pane: p.title }))
  const stalled = (state.stalled ?? []).map((s) => ({
    id: `${project.id}:stalled:${s.session}:${s.since}`, projectId: project.id, kind: 'stalled' as const,
    minutes: s.minutes, ticket: s.tickets[0] ?? null,
  }))
  const all = attentionOf([project], { [project.id]: state })
  const questions = all.find((r) => r.kind === 'question')
  const page = state.questions?.ready && questions && !questions.old
    ? [{ ...questions, id: `${project.id}:questions:ready:${state.questions.readyAt ?? ''}` }]
    : []
  return [...all.filter((r) => r.kind !== 'question'), ...page, ...stalled, ...finished]
}

/** The 3 parts of the notification for one row: the project with what it needs, the topic,
 *  and the question with what occurs with no answer. */
export function noteOf(project: Project, state: ProjectState, row: Row): WaitNote {
  const target = { id: row.id, projectId: project.id, kind: row.kind, ...('plan' in row && row.plan ? { plan: row.plan } : {}) }
  const head = `${project.name}: ${NEED[row.kind]}`
  if (row.kind === 'finished')
    return { ...target, project: head, work: '', question: line(`${row.pane || 'An agent'} finished. Nothing waits on you.`, 200) }
  if (row.kind === 'stalled')
    return { ...target, project: head, work: workLine(state, row.ticket),
      question: `It stopped ${row.minutes} min ago with work left. Press Continue on the project card.` }
  if (row.kind === 'question') {
    const n = row.count ?? 0
    return { ...target, project: `${project.name}: ${n} question${n === 1 ? ' waits' : 's wait'} for you`, work: '',
      question: topicLines(state.questions?.topics ?? []) || 'Open the question page.' }
  }
  const work = workLine(state, row.ticket)
  if (row.kind === 'review') return { ...target, project: head, work, question: 'Open it, look at the result, and accept it or send it back.' }
  if (row.kind === 'plan') return { ...target, project: head, work: '', question: line(row.title.replace(/^Plan ready for review: /, ''), 200) }
  return { ...target, project: head, work, question: askOf(row.title, 200) }
}

/** More than one new wait of one project at the same time becomes one notification: a list
 *  of the topics. A click opens the first one. The banner of the question page already lists
 *  its topics, so it stays apart. */
export function bundle(project: Project, notes: WaitNote[]): WaitNote[] {
  const page = notes.filter((n) => n.kind === 'question')
  const rest = notes.filter((n) => n.kind !== 'question')
  if (rest.length < 2) return [...rest, ...page]
  const topics = rest.map((n) => `- ${line(n.work || n.question.split('\n')[0], 60)}`)
  const { id, projectId, kind, plan } = rest[0]
  return [{ id, projectId, kind, ...(plan ? { plan } : {}), project: `${project.name}: ${rest.length} things wait for you`, work: '', question: topics.join('\n') }, ...page]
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
