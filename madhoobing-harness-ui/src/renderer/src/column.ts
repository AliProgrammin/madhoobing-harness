// The projects column: which group each project goes in, the words of its row, and the
// rules for the width and the fold. Pure, so the tests need no window.
import type { AnswerStats, Attention, Behind, Pane, Project, ProjectState, WaitTarget } from '@shared/types'

export type Group = 'need' | 'review' | 'work' | 'idle'

export const GROUPS: [Group, string][] = [
  ['need', 'Need you'],
  ['review', 'Ready for your review'],
  ['work', 'Agents work'],
  ['idle', 'Idle'],
]

export interface Row {
  project: Project
  group: Group
  /** The number of the Cmd key that opens the project, 1 to 9, from the order of the list.
   *  It does not change when the groups change. */
  key: number | null
  /** The strong first words of the reason, for example "Claude Code asks:". */
  lead: string
  /** The rest of the reason. */
  text: string
  /** When the oldest wait of the project started. */
  since?: string
  /** What a click opens for a project that needs the user: the oldest wait. */
  wait: WaitTarget | null
  /** The plan that waits for a review, for the button that opens it. */
  plan: string | null
  /** A feature that is ready to try, with its page. */
  ready: Attention | null
  working: number
  behind: Behind | null
}

/** The name of the tool that runs an agent, as herdr reports it. */
export function hostName(agent: string | null | undefined): string {
  const a = (agent ?? '').toLowerCase()
  const known: Record<string, string> = {
    claude: 'Claude Code',
    codex: 'Codex',
    opencode: 'OpenCode',
    pi: 'pi',
    gemini: 'Gemini',
    'cursor-agent': 'Cursor',
    copilot: 'Copilot',
    droid: 'Droid',
    amp: 'Amp',
  }
  if (known[a]) return known[a]
  return a ? a[0].toUpperCase() + a.slice(1) : 'An agent'
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** A terminal title starts with a spinner or a mark. The words after it are the message. */
function clean(text: string | null | undefined): string {
  return (text ?? '').replace(/^[^\p{L}\p{N}]+/u, '').trim()
}

const NEED = new Set(['blocked', 'question', 'plan'])

function byAge(a: { since?: string }, b: { since?: string }): number {
  const ta = a.since ? Date.parse(a.since) : NaN
  const tb = b.since ? Date.parse(b.since) : NaN
  if (Number.isFinite(ta) && Number.isFinite(tb)) return ta - tb
  // A wait with a known start comes before a wait with no start time.
  return Number.isFinite(ta) ? -1 : Number.isFinite(tb) ? 1 : 0
}

/** The reason of one wait in words: the lead and the rest. */
export function reasonOf(wait: Attention, state: ProjectState | undefined): { lead: string; text: string } {
  if (wait.kind === 'blocked') {
    const pane: Pane | undefined = state?.panes.find((p) => p.state === 'blocked')
    return { lead: `${hostName(pane?.agent)} asks:`, text: clean(pane?.message) || 'the question is in its terminal' }
  }
  if (wait.kind === 'plan') return { lead: 'A plan waits for your review:', text: state?.review?.title ?? wait.title }
  return { lead: 'An agent asks:', text: wait.title }
}

/** One row for each project, in the order of the list. `ready` holds the ready features that
 *  the user did not mark as seen. */
export function rowsOf(input: {
  projects: Project[]
  states: Record<string, ProjectState>
  attention: Attention[]
  behind: Record<string, Behind>
}): Row[] {
  const { projects, states, attention, behind } = input
  return projects.map((project, i): Row => {
    const state = states[project.id]
    const mine = attention.filter((a) => a.projectId === project.id)
    const needs = mine.filter((a) => NEED.has(a.kind)).sort(byAge)
    const reviews = mine.filter((a) => a.kind === 'review')
    const ready = mine.find((a) => a.kind === 'ready') ?? null
    const working = (state?.panes ?? []).filter((p) => p.state === 'working')
    const base = {
      project,
      key: i < 9 ? i + 1 : null,
      working: working.length,
      behind: behind[project.id] ?? null,
      wait: null,
      plan: null,
      ready: null,
    }
    if (needs.length) {
      const top = needs[0]
      const { lead, text } = reasonOf(top, state)
      const more = needs.length - 1
      return {
        ...base,
        group: 'need' as const,
        lead,
        text: more ? `${text} (and ${plural(more, 'other wait', 'other waits')})` : text,
        since: top.since,
        wait: { id: top.id, projectId: project.id, kind: top.kind, ...(top.plan ? { plan: top.plan } : {}) },
        plan: needs.find((a) => a.kind === 'plan')?.plan ?? null,
      }
    }
    if (reviews.length)
      return { ...base, group: 'review' as const, lead: '', text: `${plural(reviews.length, 'ticket waits', 'tickets wait')} for your review` }
    if (ready) return { ...base, group: 'review' as const, lead: '', text: ready.title, ready }
    if (working.length) {
      const hosts = [...new Set(working.map((p) => hostName(p.agent)))]
      const who = hosts.length === 1 ? ` - ${hosts[0]}` : ''
      return { ...base, group: 'work' as const, lead: '', text: `${plural(working.length, 'agent works', 'agents work')}${who}` }
    }
    return { ...base, group: 'idle' as const, lead: '', text: state?.error ? 'The board cannot be read' : '' }
  })
}

/** The groups in the order of the column. Only a group with a project shows. The projects
 *  that need the user come oldest wait first; the other groups keep the order of the list. */
export function groupsOf(rows: Row[]): { group: Group; label: string; rows: Row[] }[] {
  return GROUPS.map(([group, label]) => {
    const list = rows.filter((r) => r.group === group)
    if (group === 'need') list.sort(byAge)
    return { group, label, rows: list }
  }).filter((g) => g.rows.length > 0)
}

/** The projects that need the user, oldest wait first. */
export function needing(rows: Row[]): Row[] {
  return rows.filter((r) => r.group === 'need').sort(byAge)
}

/** The project that "Next that needs you" opens: the one after the open project in the
 *  order of the waits, and the oldest when the open project does not need the user. */
export function nextNeed(rows: Row[], openId: string | null): Row | null {
  const list = needing(rows)
  if (!list.length) return null
  const at = list.findIndex((r) => r.project.id === openId)
  return list[(at + 1) % list.length]
}

/** The project the app opens at the start: the last one, else the oldest that needs the
 *  user, else the first. */
export function startProject(rows: Row[], last: string | null): string | null {
  if (last && rows.some((r) => r.project.id === last)) return last
  return needing(rows)[0]?.project.id ?? rows[0]?.project.id ?? null
}

/** The one-line summary at the top of the column: the strong part, the rest, and the line
 *  under it. */
export function summaryOf(rows: Row[]): { count: number; strong: string; rest: string; sub: string } {
  const count = needing(rows).length
  const agents = rows.reduce((n, r) => n + r.working, 0)
  const work = plural(agents, 'agent works', 'agents work')
  if (count)
    return { count, strong: plural(count, 'project', 'projects'), rest: count === 1 ? 'needs you' : 'need you', sub: `${work} in ${plural(rows.length, 'project', 'projects')}` }
  return { count, strong: '', rest: 'Nothing needs you', sub: agents ? `${work}. No agent waits for you.` : 'No agent works now.' }
}

/** The age of a wait, short: "now", "9 min", "3 h", "2 days". Empty when the start is not
 *  known. */
export function shortAge(since: string | undefined, now: number): string {
  const start = since ? Date.parse(since) : NaN
  if (!Number.isFinite(start)) return ''
  const minutes = Math.floor(Math.max(0, now - start) / 60_000)
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

/** The 2 letters of a project in the folded rail. */
export function initials(name: string): string {
  const parts = name.split(/[-_.\s]+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return (parts[0] ?? '?').slice(0, 2).toUpperCase()
}

export const WIDTH = { min: 200, max: 420, default: 240 }
/** The width of the folded rail. */
export const RAIL = 56
/** Under this window width the column starts folded, unless the user opened it. */
export const WIDE = 1360
/** Under this window width the page is the phone layout: the column is always the rail. */
const PHONE = 720

export function clampWidth(width: number | null | undefined): number {
  if (typeof width !== 'number' || !Number.isFinite(width)) return WIDTH.default
  return Math.round(Math.min(WIDTH.max, Math.max(WIDTH.min, width)))
}

/** Whether the column shows as the rail. `folded` is the choice of the user, null before
 *  the user made one. */
export function isFolded(folded: boolean | null, windowWidth: number): boolean {
  if (windowWidth < PHONE) return true
  if (folded !== null) return folded
  return windowWidth < WIDE
}

/** The 3 numbers of the answers, for all projects that have them. Null when no project has
 *  the data (a harness older than version 74). The median of each project is its own, so
 *  for more than one project the line shows the range of the medians. */
export function answersOf(states: ProjectState[]): {
  days: number
  blockedMinutes: number
  questions: number
  median: string | null
} | null {
  const all = states.map((s) => s.answers).filter((a): a is AnswerStats => !!a)
  if (!all.length) return null
  const medians = all.filter((a) => a.answered > 0 && typeof a.medianAnswerMinutes === 'number').map((a) => a.medianAnswerMinutes as number)
  const lo = Math.min(...medians)
  const hi = Math.max(...medians)
  return {
    days: Math.max(...all.map((a) => a.days)),
    blockedMinutes: all.reduce((n, a) => n + a.blockedMinutes, 0),
    questions: all.reduce((n, a) => n + a.questions, 0),
    median: medians.length ? (lo === hi ? `${lo} min` : `${lo}-${hi} min`) : null,
  }
}

// ─────────────────────────────────────────── keys

export type Shortcut = { kind: 'project'; key: number } | { kind: 'next' } | { kind: 'fold' }

interface Keys {
  key: string
  code?: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** The app's keys. Each has Cmd (Ctrl on other systems), so a plain key always goes to the
 *  terminal. Cmd+B and Cmd+\ belong to the Files tab, so the fold key is the system key for a
 *  sidebar: Ctrl+Cmd+S. */
export function shortcutOf(e: Keys, mac: boolean): Shortcut | null {
  const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  const k = e.key.toLowerCase()
  if (mod && !e.altKey && !e.shiftKey) {
    const digit = /^[1-9]$/.test(e.key) ? Number(e.key) : /^Digit[1-9]$/.test(e.code ?? '') ? Number(e.code!.slice(5)) : 0
    if (digit) return { kind: 'project', key: digit }
  }
  if (mod && e.shiftKey && !e.altKey && k === 'n') return { kind: 'next' }
  const fold = mac ? e.metaKey && e.ctrlKey && !e.altKey : e.ctrlKey && e.altKey && !e.metaKey
  if (fold && !e.shiftKey && k === 's') return { kind: 'fold' }
  return null
}

/** How each key shows in a hint. */
export function keyLabels(mac: boolean): { project: string; next: string; fold: string; palette: string } {
  return mac
    ? { project: '⌘1-9', next: '⇧⌘N', fold: '⌃⌘S', palette: '⌘K' }
    : { project: 'Ctrl 1-9', next: 'Ctrl Shift N', fold: 'Ctrl Alt S', palette: 'Ctrl K' }
}
