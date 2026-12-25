// What the home page says about a project, in the words of the Work panel. Pure functions.
import { agentName, type ChatView } from '@shared/chat'
import { AGENT } from '@shared/needs'
import type { T3Thread } from '@shared/t3'
import type { ProjectState } from '@shared/types'
import { workGroups, type WorkItem } from '@shared/work'
import { busy } from './workspace/chats'
import { chatState } from './workspace/rail'

export interface AgentNow {
  agent: string
  /** The chat of the agent, or the pane of its terminal. */
  chat?: string
  pane?: string
  /** The name of its chat or terminal. */
  title: string
  /** 'new': its answer is there, and the user did not open it. */
  state: 'working' | 'waiting' | 'failed' | 'new'
}

/** The agents of a project that do something now, or that need a look: the T3 Code threads, the
 *  Harness chats and the terminals of the app. An agent in another app does not show. */
export function agentsNow(projectId: string, state: ProjectState | undefined, chats: ChatView[], threads: T3Thread[], news: string[] = []): AgentNow[] {
  const own = threads.filter((t) => t.projectId === projectId)
  const out: AgentNow[] = own.flatMap((t, i): AgentNow[] => {
    const { dot } = chatState(t, {}, news)
    // An old thread that failed is history. The newest one that failed is where the work stopped.
    if (dot === 'waiting' || dot === 'working' || dot === 'new' || (dot === 'failed' && i === 0)) return [{ agent: t.agent, chat: `t3:${t.id}`, title: t.title, state: dot }]
    return []
  })
  for (const c of chats) {
    if (c.projectId !== projectId || !(c.ask || busy(c))) continue
    out.push({ agent: agentName(c), chat: c.key, title: c.title, state: c.ask ? 'waiting' : 'working' })
  }
  for (const p of state?.panes ?? []) {
    if (p.state !== 'working' && p.state !== 'blocked') continue
    out.push({ agent: AGENT[p.agent ?? ''] ?? 'An agent', pane: p.id, title: p.title, state: p.state === 'blocked' ? 'waiting' : 'working' })
  }
  const order = { waiting: 0, new: 1, failed: 2, working: 3 }
  return out.sort((a, b) => order[a.state] - order[b.state])
}

export const GROUPS = ['Waits for you', 'In progress', 'To do', 'Later', 'Done'] as const
export type Group = (typeof GROUPS)[number]

/** The slices of a project in the five groups. A group with no slice is an empty list. */
export function groupsOf(state: ProjectState | undefined): Record<Group, WorkItem[]> {
  const found = workGroups(state?.work ?? [])
  return Object.fromEntries(GROUPS.map((g) => [g, found.find((f) => f.label === g)?.items ?? []])) as Record<Group, WorkItem[]>
}

/** The slice that counts now, and what it is: the one in progress, else the next one. */
export function workNow(state: ProjectState | undefined): { word: string; title: string } {
  const g = groupsOf(state)
  const doing = g['In progress'][0]
  if (doing) return { word: 'In progress', title: doing.title }
  const next = g['To do'][0]
  if (next) return { word: 'Next', title: next.title }
  if (g['Waits for you'].length) return { word: 'Waits for you', title: g['Waits for you'][0].title }
  if (g.Later.length) return { word: 'Nothing to do now', title: '' }
  return { word: g.Done.length ? 'All work is done' : 'No slices yet', title: '' }
}

/** The place of a project in the list: work that moves or waits, then work to do, then the rest.
 *  Inside a group the order of the user stays, so a row moves only when its work changes. */
export function rank(state: ProjectState | undefined, agents: AgentNow[]): number {
  const g = groupsOf(state)
  if (agents.length || g['Waits for you'].length || g['In progress'].length) return 0
  return g['To do'].length ? 1 : 2
}

/** The one line of numbers. */
export function summary(waits: number, agents: number, doing: number, todo: number, news = 0): string[] {
  return [
    waits === 0 ? 'Nothing waits for you' : waits === 1 ? '1 thing waits for you' : `${waits} things wait for you`,
    ...(news ? [news === 1 ? '1 new answer' : `${news} new answers`] : []),
    agents === 0 ? 'no agent works here now' : agents === 1 ? '1 agent works' : `${agents} agents work`,
    `${doing} in progress`,
    `${todo} ${todo === 1 ? 'slice' : 'slices'} to do`,
  ]
}
