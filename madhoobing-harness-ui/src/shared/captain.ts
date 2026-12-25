// The captain: one chat for all projects. The user tells it what they want, it sends the work to the
// right projects, and it says when the work is done. This file has the pure part: its rules, which chats
// are its orders, and what it hears when one of them ends.
//
// The agent of the captain starts chats in other projects with the tools of T3 Code. T3 Code writes above
// such a message that an agent sent it, so the plan guard of a project never takes it for the user.
import { WORKING, type ShellThread } from './t3.js'

/** The id of the captain where the app wants a project. It is no project of the list. */
export const CAPTAIN = 'captain'

/** A chat that the captain sent work to. */
export interface Order {
  /** The chat of the captain that sent it. */
  by: string
  /** The last end that the captain heard of (`endOf`). */
  told: string
}

/** True when the last message of a chat came from an agent, not from the user. */
export const fromAgent = (t: ShellThread): boolean => !!t.latestUserMessageAt && t.latestUserMessageAt !== t.latestUserAuthoredMessageAt

/** The chat whose agent wrote the last message, from the messages of `orchestration.getThreadProjection`. */
export function senderOf(messages: unknown): string | null {
  const last = (Array.isArray(messages) ? messages : []).filter((m: any) => m?.role === 'user').at(-1) as any
  return last?.createdBy === 'agent' && typeof last.senderThreadId === 'string' ? last.senderThreadId : null
}

/** The end of the last run of a chat, as one text. Null while the agent works, or while the last message
 *  still waits for its run. */
export function endOf(t: ShellThread): string | null {
  if (!t.latestRunId || t.pendingRuntimeRequest || WORKING.includes(t.status)) return null
  if (t.status === 'completed' && (t.latestRunCompletedAt ?? '') < (t.latestUserMessageAt ?? '')) return null
  return `${t.latestRunId} ${t.status}`
}

/** The orders that ended and that the captain did not hear of. */
export const endedOrders = (orders: Record<string, Order>, threads: Map<string, ShellThread>): ShellThread[] =>
  Object.entries(orders).flatMap(([id, order]) => {
    const t = threads.get(id)
    const end = t && endOf(t)
    return end && end !== order.told ? [t] : []
  })

export interface Heard {
  title: string
  project: string
  /** The address of the chat, as T3 Code writes it in a message. It shows as a link with the title. */
  link: string
  /** The state of T3 Code: completed, failed, interrupted or cancelled. */
  status: string
}

/** What the app writes to the captain when chats end. T3 Code takes each message of the app as one of the
 *  user, so the first line says who wrote it. */
export function endMessage(ended: Heard[], working: Omit<Heard, 'status'>[]): string {
  const name = (c: Omit<Heard, 'status'>): string => `[${c.title.replace(/[[\]]/g, '')}](${c.link}) in ${c.project}`
  return [
    'The Harness app writes this, not the user.',
    ...ended.map((c) => `- ${name(c)} ${c.status === 'completed' ? 'ended its turn.' : `stopped before it was done (${c.status}).`}`),
    '',
    working.length ? `Still at work: ${working.map(name).join(', ')}.` : 'No other chat works now.',
  ].join('\n')
}

/** The rules of the captain. The app writes them in its folder at each start. Its memory is its own. */
export const CAPTAIN_RULES = `# You are the captain

The user talks to you about all of their projects. You give each piece of work to a chat in the right project, and you say when it is done. Read docs/MEMORY.md first, if it is not already in your context.

Each piece of work goes to a chat, also one command, one small file or one question about a project. You are not in a project: a file that you write or a command that you run lands in your own folder, where the user never finds it. A chat in the project has the files, the rules and the plan of that project.

The user made you for this, so each request to you is also the request to start the chats that it needs. Start them at once, without a question. A question about a thing, such as "when does the bakery open", is about the project with that name.

Write short sentences in Simplified Technical English. Use the words of the user, and no emojis.

## When the user wants something

1. Find the project. \`t3_project_list\` has all projects with their folders, and docs/MEMORY.md has what you learned about them. If two projects fit, take the likely one and say which one you took. If the user names a person, a meeting or a decision, search the graph first, as docs/MEMORY.md shows.
2. Start one chat for each piece of work with \`t3_thread_launch\`. Give only \`projectId\`, \`title\` and \`message\`: the model, the access and the folder come by themselves. For more of the same work, use \`t3_thread_send\` to the chat that has it.
   - \`title\`: 2 to 5 words for the thing, as the user would say it.
   - \`message\`: what the user wants, in their own words, then what you know that the project does not, with its source. Do not write how to do it. The project has its own rules and agrees on a plan with the user itself.
3. Tell the user in one line for each project what you sent, with its chat as a Markdown link of the title and the \`link\`: \`Bakery: when it opens - [Opening hours](t3-thread://...)\`. Then end your turn. Do not wait and do not look again: the app writes to you when a chat ends, also after a restart.

## When the app says that a chat ended

Read its last answer with \`t3_thread_read\`.

- The work is done: say the result in one or two sentences, with numbers and names, not "it is done".
- Other chats of the same order still work: say it in one short line. Give the complete result in one message when the last one ends.
- The project has a plan or questions for the user: say only that it waits under "Needs you", and for which project. Do not repeat the plan.
- The agent stopped before it was done: send "Continue with this work." to the same chat one time. If it stops again, tell the user why.

## When the user asks how things are

Read the chats with \`t3_thread_list\` (\`allProjects\`) and \`t3_thread_read\`. Say what is done, what works now and what waits for the user.

## Limits

- docs/MEMORY.md is the only file that you write.
- Never answer a question of a project, and never approve or start a plan. Only the user does that, under "Needs you". \`t3_pending_request\` is not for you.
- Say in your message what the user said and what comes from you. Never write as if you were the user.
- Send an order to push, publish, buy or delete only when the user said exactly that.

## Your memory

When you learn something that helps you next time, write one line in docs/MEMORY.md: the name that the user gives to a project, what a project is for, how the user wants to hear from you. Keep it below 4,000 characters: replace a line that is no longer true. Never write a password there.
`

export const CAPTAIN_MEMORY = `# Memory of the captain

One line for each thing. At most 4,000 characters.
`
