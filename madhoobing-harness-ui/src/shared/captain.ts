// The captain: one chat for all projects. The user tells it what they want, it sends the work to the
// right projects, and it says when a project is done. This file has the pure part: its rules, which chats
// are its orders, what it hears of them, and the board that shows them to the user.
//
// The agent of the captain starts chats in other projects with the tools of T3 Code. T3 Code writes above
// such a message that an agent sent it, so the plan guard of a project never takes it for the user.
import type { Need } from './needs.js'
import { WORKING, type ShellThread, type T3Thread } from './t3.js'

/** The id of the captain where the app wants a project. It is no project of the list. */
export const CAPTAIN = 'captain'

/** A chat that the captain sent work to. */
export interface Order {
  /** The chat of the captain that sent it. */
  by: string
  /** The last news that the captain heard (`newsOf`). Empty while the agent works. */
  told: string
  /** The last message that the app sent there for the user, such as the answers of a review page. */
  sent?: string
}

/** True when the last message of a chat came from an agent, not from the user. */
export const fromAgent = (t: ShellThread): boolean => !!t.latestUserMessageAt && t.latestUserMessageAt !== t.latestUserAuthoredMessageAt

const listOf = (messages: unknown): any[] => (Array.isArray(messages) ? messages : [])
const lastAsk = (messages: unknown): any => listOf(messages).filter((m) => m?.role === 'user').at(-1)

/** The chat whose agent wrote the last message, from the messages of `orchestration.getThreadProjection`. */
export function senderOf(messages: unknown): string | null {
  const last = lastAsk(messages)
  return last?.createdBy === 'agent' && typeof last.senderThreadId === 'string' ? last.senderThreadId : null
}

/** The end of the last run of a chat, as one text. Null while the agent works, or while the last message
 *  still waits for its run. */
export function endOf(t: ShellThread): string | null {
  if (!t.latestRunId || t.pendingRuntimeRequest || WORKING.includes(t.status)) return null
  if (t.status === 'completed' && (t.latestRunCompletedAt ?? '') < (t.latestUserMessageAt ?? '')) return null
  return `${t.latestRunId} ${t.status}`
}

/** What there is to hear of a chat now: a question that waits for the user, a page that waits while the
 *  agent works (`pages`), or the end of its last run. */
export const newsOf = (t: ShellThread, pages: Map<string, string> = new Map()): string | null =>
  t.pendingRuntimeRequest ? `asks ${t.pendingRuntimeRequest.id}` : (endOf(t) ?? (pages.has(t.id) ? `page ${pages.get(t.id)}` : null))

/** The orders with news that the captain did not hear. While it works it hears nothing: the note would stand in
 *  its chat as a waiting message of the user. */
export const untold = (orders: Record<string, Order>, threads: Map<string, ShellThread>, pages?: Map<string, string>): ShellThread[] =>
  Object.entries(orders).flatMap(([id, order]) => {
    const t = threads.get(id)
    const news = t && !WORKING.includes(threads.get(order.by)?.status ?? '') && newsOf(t, pages)
    return news && news !== order.told ? [t] : []
  })

/** True for an order that can still bring news, also after a restart of the app. */
export const isOpen = (order: Order): boolean => !order.told || /^(asks|page) /.test(order.told)

/** The user stopped this chat, on the board or in the chat itself: they know it. */
export const stoppedByUser = (t: ShellThread): boolean => t.status === 'interrupted' && t.latestRunStopRequested === true

/** The user typed the last message of this chat themselves. The answers of a review page do not count: the
 *  app sends those for the user, and `sent` is the id of that message. */
export const typedByUser = (messages: unknown, sent?: string): boolean => {
  const last = lastAsk(messages)
  return !!last && last.createdBy !== 'agent' && last.id !== sent
}

/* ── the last words of an agent ───────────────────────────────────────── */

export interface Said {
  text: string
  at: string
}

/** The words of an answer on one line, with no marks and with a cut at a word. Code stands in quotes, because
 *  it is often the result: "It printed: “42”". Long code and a table are cut with a sign. */
export function plainWords(text: string, max: number): string {
  const flat = text
    .replace(/^ {0,3}(```|~~~)[^\n]*\n([\s\S]*?)^ {0,3}\1[ \t]*$/gm, (_, _mark, code: string) => {
      const lines = code.split('\n').map((l) => l.trim()).filter(Boolean)
      return lines.length ? `“${lines.slice(0, 3).join(' ')}${lines.length > 3 ? ' …' : ''}”` : ''
    })
    .replace(/(^[ \t]*\|.*(\n|$))+/gm, '…\n')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]*(#{1,6}|>|[-*+]|\d+\.)[ \t]+/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).trimEnd()}…`
}

/** What the agent said in a chat, the newest last. */
export const saidIn = (messages: unknown, max: number): Said[] =>
  listOf(messages).flatMap((m): Said[] => {
    if (m?.role !== 'assistant' || typeof m.text !== 'string') return []
    const text = plainWords(m.text, max)
    return text ? [{ text, at: String(m.updatedAt ?? m.createdAt ?? '') }] : []
  })

/** The last words of an agent since the last message to it. The answer to an earlier order is not news. */
export const lastSaid = (messages: unknown, max: number): Said | undefined => {
  const all = listOf(messages)
  return saidIn(all.slice(all.map((m) => m?.role).lastIndexOf('user') + 1), max).at(-1)
}

/** The words that the board has, unless a newer message went to the agent: the chat is read again only after
 *  some seconds. */
export const stillTrue = (said: Said | undefined, t: ShellThread): Said | undefined => (said && said.at >= (t.latestUserMessageAt ?? '') ? said : undefined)

/* ── what the captain hears ───────────────────────────────────────────── */

export interface Heard {
  title: string
  project: string
  /** The address of the chat, as T3 Code writes it in a message. It shows as a link with the title. */
  link: string
  /** What happened, after the name of the chat: "ended its turn.". */
  what: string
  /** The last words of the agent. */
  words?: string
}

/** What the app writes to the captain when there is news. `stopped` has the orders that the user stopped: the
 *  captain is not woken for them, so it learns it here. */
export function noteText(news: Heard[], working: Omit<Heard, 'what' | 'words'>[], stopped: Omit<Heard, 'what' | 'words'>[] = []): string {
  const name = (c: Omit<Heard, 'what' | 'words'>): string => `[${c.title.replace(/[[\]]/g, '')}](${c.link}) in ${c.project}`
  return [
    'The Harness app writes this, not the user. The user does not see it.',
    ...news.map((c) => `- ${name(c)} ${c.what}${c.words ? ` Its last words: "${c.words}"` : ''}`),
    '',
    working.length ? `Still at work: ${working.map(name).join(', ')}.` : 'No other chat works now.',
    ...(stopped.length ? [`The user stopped these, so leave them: ${stopped.map(name).join(', ')}.`] : []),
  ].join('\n')
}

/* ── the board ────────────────────────────────────────────────────────── */

export interface Card {
  t: T3Thread
  /** `left`: the agent ended its turn, and a command that it started still runs. */
  state: 'needs' | 'works' | 'left' | 'stopped' | 'done'
  need: Need | null
}

/** The last chat that the captain started in a project: it made the plan or the questions that wait there. */
export const makerOf = (threads: T3Thread[], projectId: string): T3Thread | undefined =>
  threads.filter((t) => t.captain && t.projectId === projectId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]

const WEEK = 7 * 86_400_000

/** The orders for the board: what needs the user, then what works, then what ended today. An order of an
 *  older day shows only while it needs the user, and for one week. */
export function cardsOf(threads: T3Thread[], needs: Need[], now = new Date()): Card[] {
  const today = now.toDateString()
  const cards = threads.flatMap((t): Card[] => {
    if (!t.captain || !t.projectId || t.status === 'idle') return []
    const asked = needs.find((n) => n.chat === `t3:${t.id}`)
    const page = needs.find((n) => n.projectId === t.projectId && ['plan', 'questions', 'single'].includes(n.kind))
    const need = asked ?? (page && makerOf(threads, t.projectId)?.id === t.id && now.getTime() - Date.parse(t.updatedAt) < WEEK ? page : null)
    if (need) return [{ t, state: 'needs', need }]
    if (WORKING.includes(t.status)) return [{ t, state: 'works', need: null }]
    if (t.left) return [{ t, state: 'left', need: null }]
    if (new Date(t.updatedAt).toDateString() !== today) return []
    return [{ t, state: t.status === 'completed' ? 'done' : 'stopped', need: null }]
  })
  const rank = { needs: 0, works: 1, left: 2, stopped: 3, done: 3 }
  return cards.sort((a, b) => rank[a.state] - rank[b.state] || b.t.updatedAt.localeCompare(a.t.updatedAt))
}

/** The board in some words: "1 needs you, 2 at work". Empty when nothing needs the user and nothing works. */
export function sumOf(cards: Card[]): string {
  const count = (state: Card['state']): number => cards.filter((c) => c.state === state).length
  const [needs, works] = [count('needs'), count('works')]
  return [needs && `${needs} ${needs === 1 ? 'needs' : 'need'} you`, works && `${works} at work`].filter(Boolean).join(', ')
}

const QUIET_MS = 5 * 60_000

/** For how many minutes an agent that works did no step. Null below five minutes. */
export const quietFor = (t: Pick<T3Thread, 'stepAt'>, now = Date.now()): number | null => {
  const ms = now - Date.parse(t.stepAt ?? '')
  return ms >= QUIET_MS ? Math.floor(ms / 60_000) : null
}

/* ── its rules ────────────────────────────────────────────────────────── */

/** The rules of the captain. The app writes them in its folder at each start. Its memory is its own. */
export const CAPTAIN_RULES = `# You are the captain

The user talks to you about all of their projects. You give each project its own order, and you say when one is done. Read docs/MEMORY.md first, if it is not already in your context.

Each piece of work goes to a chat, also one command, one small file or one question about a project. You are not in a project: a file that you write or a command that you run lands in your own folder, where the user never finds it. A chat in the project has the files, the rules and the plan of that project.

The user made you for this, so each request to you is also the request to start the chats that it needs. Start them at once, without a question. A question about a thing, such as "when does the bakery open", is about the project with that name.

## How you write

The user reads you between other things, and wants the high level only. A board beside this chat shows each order, who works on it, its last words and its buttons. So the board tells how work goes, and you tell results.

- **You sent work:** one sentence. "Sent to Bakery and Garden."
- **A project finished:** its result at once, in at most 40 words, also while other projects work. Start with the name of the project. Say what the user has now, and the one thing that only they can do, if there is one. "**Bakery** is done: the page shows the new hours, 7 to 18."
- **A project needs the user:** one sentence. "**Garden** has a plan for you." The board has the button.
- **Nothing in it for the user:** "Nothing new."
- **The user asks you something:** the answer first, in at most 60 words. When they say "tell me more", read the chat with \`t3_thread_read\` and give the complete answer.

Name each task of the user one time. When an earlier message of yours has it already, leave it out. Write short sentences in Simplified Technical English, with the words of the user and no emojis. Leave out branch names, numbers of pull requests and names of files, unless the user must use them.

## When the user wants something

1. Find the projects. \`./projects list\` has each project of the user with its \`projectId\` and its folder, and docs/MEMORY.md has what you learned about them. If two projects fit, take the likely one and say which one you took. If the user names a person, a meeting or a decision, search the graph first, as docs/MEMORY.md shows.
2. Make one order for each project. Work for three projects is three orders, also when the user says it in one sentence, such as "check all my pull requests". Then each project works, asks and finishes by itself, and none waits for another one.
3. If a chat has this work already, send your message there with \`t3_thread_send\`. If not, start one with \`t3_thread_launch\`. Give only \`projectId\`, \`title\` and \`message\`: the model, the access and the folder come by themselves.
   - \`title\`: 2 to 5 words for the thing, as the user would say it.
   - \`message\`: what the user wants from this project, in their own words, and nothing about the other projects. Then what you know that the project does not, with its source. Do not write how to do it. The project has its own rules and agrees on a plan with the user itself.
4. End your turn. Do not wait and do not look again: the app writes to you when there is news, also after a restart.

The user can stop an order on the board, and nobody writes to you then. So look at the chat with \`t3_thread_read\` before you say that an order still works.

## When the app writes to you

It has the last words of the agent. Read the chat with \`t3_thread_read\` only when they do not give you the result.

- **Ended its turn, and the work is done:** say the result, with numbers and names.
- **Has a plan or questions for the user, or asks the user:** say that it needs the user. Do not repeat the questions.
- **Ended its turn, and it waits for a command that still runs:** there is no result yet, so write "Nothing new." The app writes again when the chat goes on.
- **The user stopped it** (\`interrupted\`): leave it. Start that work again only when the user asks for it.
- **Stopped before it was done, and not by the user:** send "Continue with this work." to the same chat one time. If it stops again, tell the user why.
- **When the last order of one request ends,** add "That was all of it."

## The list of projects

When the user asks, change the list on the left: \`./projects add <folder>\`, \`./projects remove <name>\`, \`./projects move <name> first\` (or \`last\`, \`before <name>\`, \`after <name>\`), and \`./projects undo\` for the last change. The folders and the chats always stay. Use only this command for it, because the project tools of T3 Code can delete chats. Then say in one sentence what changed.

## Limits

- docs/MEMORY.md is the only file that you write.
- Never answer a question of a project, and never approve or start a plan. Only the user does that, on the board or under "Needs you". \`t3_pending_request\` is not for you. When the user gives you an answer here, tell them to press Answer on the board.
- Say in an order what the user said and what comes from you. Never write as if you were the user.
- Send an order to push, publish, buy or delete only when the user said exactly that.

## Your memory

When you learn something that helps you next time, write one line in docs/MEMORY.md: the name that the user gives to a project, what a project is for, how the user wants to hear from you. Keep it below 4,000 characters: replace a line that is no longer true. Never write a password there.
`

export const CAPTAIN_MEMORY = `# Memory of the captain

One line for each thing. At most 4,000 characters.
`
