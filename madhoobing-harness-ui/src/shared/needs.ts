// What waits on the user across all projects, for the Needs you list of the new workspace.
// Pure: it reads what the app already has. The chats come from the chat store, and the rest
// from the project states (an open review page, the questions of the slices, the panes of herdr).
import { agentName, type ChatView } from './chat.js'
import type { Project, ProjectState } from './types.js'
import type { T3Thread, T3Wait } from './t3.js'
import { kindOf, wantsText } from './ask.js'

export type NeedKind = 'agent-question' | 'agent-permission' | 'plan' | 'questions' | 'single' | 'terminal'

export interface Need {
  id: string
  projectId: string
  /** The project name. */
  project: string
  kind: NeedKind
  /** The kind in words when it names the agent, as "Codex asks". Else NEED_LABEL says it. */
  label?: string
  /** The topic, in one line: the question or the plan. */
  head: string
  /** Why it needs the user, and what the answer changes, in one line. */
  why: string
  /** The choices of an agent question or a permission request. Empty for the other kinds. */
  choices: string[]
  /** The chat that asks. */
  chat?: string
  /** The text of the button that opens it, when the kind does not say it. */
  open?: string
  /** F175: the wait of a T3 Code thread. Its choices can go from Needs you as they are. */
  t3?: T3Wait
  /** The pane that asks, and the choices that can go from Needs you. */
  pane?: { id: string; question: string; send: string[] }
}

/** The kind in words, for the item. */
export const NEED_LABEL: Record<NeedKind, string> = {
  'agent-question': 'Claude asks',
  'agent-permission': 'Claude asks for permission',
  plan: 'Plan review',
  questions: 'Question page',
  single: 'One question, no plan yet',
  terminal: 'Agent in the terminal',
}

/** The sentences of a plan, with no drawing and no heading: on one line they are only noise. */
function sentences(plan: string): string {
  return plan.replace(/^```[\s\S]*?^```[ \t]*$/gm, '').replace(/^#+ .*$/gm, '').replace(/[*_`]/g, '')
}

/** One line, with no line break, cut at `max` characters. */
function line(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

/** The agent questions and permission requests of the chats. */
function chatNeeds(projects: Project[], chats: ChatView[]): Need[] {
  const ordered = projects.flatMap((p) => chats.filter((c) => c.projectId === p.id))
  return ordered.flatMap((c): Need[] => {
    const p = projects.find((x) => x.id === c.projectId)
    if (!p || !c.ask) return []
    const base = { id: `${c.key}:${c.ask.id}`, projectId: p.id, project: p.name, chat: c.key }
    const name = agentName(c)
    if (c.ask.kind === 'permission')
      return [{ ...base, kind: 'agent-permission', label: `${name} asks for permission`, head: line(c.ask.card.title), why: `${name} waits in ${c.title} until you allow or refuse it.`, choices: c.ask.card.options.map((o) => o.name) }]
    const card = c.ask.card
    const first = card.questions[0]
    return [{
      ...base,
      kind: 'agent-question',
      label: `${name} asks`,
      head: line(card.message || first?.text || first?.header || `${name} asks a question.`),
      why: `${name} waits in ${c.title} until you answer. Your answer goes back to the same session.`,
      choices: card.questions.flatMap((q) => q.options.map((o) => o.label)),
    }]
  })
}

/** F175: the questions and permission requests of the T3 Code threads. */
function t3Needs(projects: Project[], threads: T3Thread[]): Need[] {
  return projects.flatMap((p) =>
    threads.flatMap((t): Need[] => {
      if (t.projectId !== p.id || !t.wait) return []
      const w = t.wait
      const base = { id: `t3:${t.id}:${w.requestId}`, projectId: p.id, project: p.name, chat: `t3:${t.id}`, head: w.head, t3: w }
      const choices = w.choices.length ? w.choices.map((c) => c.label) : w.shown
      if (w.kind === 'permission')
        return [{ ...base, kind: 'agent-permission', label: `${t.agent} asks for permission`, why: `${t.agent} waits in ${t.title} until you allow or refuse it.`, choices }]
      return [{ ...base, kind: 'agent-question', label: `${t.agent} asks`, why: `${t.agent} waits in ${t.title} until you answer.`, choices }]
    }),
  )
}

/** The waits of one project that its files hold: an open review page, and its questions. The questions
 *  are one item, in the words of the first one. The page has them all. */
function projectNeeds(p: Project, state: ProjectState): Need[] {
  const out: Need[] = []
  const base = { projectId: p.id, project: p.name, choices: [] as string[] }
  if (state.review)
    out.push({ ...base, id: `${p.id}:plan`, kind: 'plan', head: line(state.review.title), why: 'The agent waits for your approval or your notes before it builds this plan.' })
  const all = state.questions.asks
  const [first, ...more] = all
  const kind = kindOf(all)
  const planned = all.find((a) => a.plan)
  if (kind === 'plan' && planned) {
    const n = all.filter((a) => !a.whole).length
    out.push({
      ...base,
      id: `${p.id}:questions`,
      kind: 'questions',
      label: n ? `Plan with ${n} ${n === 1 ? 'decision' : 'decisions'}` : 'Plan',
      head: line(planned.topic || planned.title, 240),
      why: line(sentences(planned.plan), 200),
      open: 'Review',
    })
  } else if (first)
    out.push({
      ...base,
      id: `${p.id}:questions`,
      kind: kind === 'single' ? 'single' : 'questions',
      ...(more.length ? { label: `${all.length} questions` } : {}),
      head: line(first.head, 240),
      why: more.length ? line(`Then: ${more.map((a) => a.head).join(' ')}`, 200) : first.fallback ? `With no answer: ${line(first.fallback, 140)}` : line(first.title),
    })
  return out
}

/** The agents that wait in the terminals of a project, each with the question on its screen. */
function terminalNeeds(p: Project, state: ProjectState): Need[] {
  return state.panes.filter((x) => x.state === 'blocked').map((x): Need => {
    const name = AGENT[x.agent ?? ''] ?? (x.title || 'An agent')
    const base = { id: `${p.id}:pane:${x.id}`, projectId: p.id, project: p.name, kind: 'terminal' as const, label: `${name} asks in the terminal` }
    if (!x.ask) return { ...base, head: line(x.message || 'An agent waits for an answer'), why: `${name} waits in its terminal until you answer.`, choices: [], pane: { id: x.id, question: '', send: [] } }
    return {
      ...base,
      head: line(x.ask.question, 240),
      why: line(x.ask.detail.replace(/\n/g, ' · '), 200) || `${name} waits in its terminal until you answer.`,
      choices: x.ask.choices,
      pane: { id: x.id, question: x.ask.question, send: x.ask.sendable ? x.ask.choices.filter((c) => !wantsText(c)) : [] },
    }
  })
}

export const AGENT: Record<string, string> = { claude: 'Claude', codex: 'Codex', opencode: 'OpenCode', cursor: 'Cursor' }

/** Everything that waits on the user, across all projects. The agent questions come first,
 *  because each one holds a running session. The rest follows the order of the projects. */
export function needsYou(projects: Project[], states: Record<string, ProjectState>, chats: ChatView[], t3: T3Thread[] = []): Need[] {
  const each = (read: (p: Project, state: ProjectState) => Need[]): Need[] => projects.flatMap((p) => (states[p.id] ? read(p, states[p.id]) : []))
  const all = [...chatNeeds(projects, chats), ...t3Needs(projects, t3), ...each(terminalNeeds), ...each(projectNeeds)]
  // One question alone is the least worth a stop, so it comes last.
  return [...all.filter((n) => n.kind !== 'single'), ...all.filter((n) => n.kind === 'single')]
}
